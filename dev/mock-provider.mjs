// Local-only fixture for exercising generation without third-party credentials.
// It never receives production keys and must not be deployed.
import { createServer } from "node:http";
import { createHash } from "node:crypto";

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 400_000) {
        reject(new Error("body too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function messagePayload(messages) {
  const user = Array.isArray(messages) ? messages.find((message) => message.role === "user") : null;
  const content = typeof user?.content === "string" ? user.content : "";
  const start = content.indexOf("{");
  if (start < 0) return { dream: "", options: {} };
  try {
    const parsed = JSON.parse(content.slice(start));
    return {
      dream: typeof parsed.dream === "string" ? parsed.dream : "",
      mood: typeof parsed.mood === "string" ? parsed.mood : "",
      requestedChoices: Array.isArray(parsed.requestedChoices)
        ? parsed.requestedChoices.filter((item) => typeof item === "string" && item.trim()).slice(0, 6)
        : [],
      options: parsed.options && typeof parsed.options === "object" ? parsed.options : {},
    };
  } catch {
    return { dream: "", options: {} };
  }
}

function titleFromDream(dream) {
  const rules = [
    [/邮局/, "海上邮局"],
    [/操场/, "白昼的操场"],
    [/木房|木屋|木偶/, "木偶屋"],
    [/温室|玻璃房/, "玻璃温室"],
    [/车站|站台/, "末班站台"],
    [/雪/, "雪停之前"],
    [/海/, "潮水到岸"],
  ];
  for (const [pattern, title] of rules) {
    if (pattern.test(dream)) return title;
  }
  const clean = dream.replace(/[，。！？、；：\s]/g, "").slice(0, 7);
  return clean || "未命名的梦";
}

function choiceConsequence(action, index) {
  if (/邮票|种子/.test(action)) {
    return "邮票背面粘着一点湿土，种子在你掌心轻轻发热。柜台下面传来第二声潮响。";
  }
  if (/投递口|信|明天/.test(action)) {
    return "信封滑进去，没有落地声。投递口深处传来一阵很远的雨。";
  }
  if (/广播|名字|听/.test(action)) {
    return "广播把名字念到一半，停在了电流声里。你听见自己的呼吸慢了半拍。";
  }
  return [
    "你照做了，房间里的光线偏了一寸，脚下的木板轻轻响了一声。",
    "你做完这个动作，窗外原本均匀的潮声忽然停了一拍。",
    "你的手停在半空，最靠近你的那件东西先动了一下。",
  ][index % 3];
}

function suggestChoiceList(dream, mood) {
  if (/邮局|海/.test(dream)) {
    return [
      "揭开柜台上的旧邮票",
      "把信投进写着「明天」的投递口",
      "靠近旧广播听下去",
    ];
  }
  if (/木|镜|房/.test(dream)) {
    return ["伸手碰一碰镜面", "把门留一条缝", "叫一声屋里的人"];
  }
  return [
    `走向${mood ? "光最亮的地方" : "房间深处"}`,
    "碰一碰最眼熟的东西",
    "停下来听身后的声音",
  ];
}

function suggestMood(dream) {
  if (/操场|白昼|白天|阳光|太阳|开阔/.test(dream)) {
    return "明亮、开阔，阳光有点刺眼，影子很短";
  }
  if (/邮局|海|潮|信|邮票/.test(dream)) {
    return "潮湿微咸，退潮后的光线变软，木地板轻轻摇晃";
  }
  if (/雪|车站|站台|冬|雾|冷/.test(dream)) {
    return "冷清、朦胧，雪把声音压低";
  }
  if (/木房|木屋|木偶|阴森|镜|烛|暗/.test(dream)) {
    return "阴冷，木头受潮，烛光摇晃";
  }
  if (/暖|橙|黄|灯|家|晚饭/.test(dream)) {
    return "温暖、柔软，像隔着一层旧玻璃";
  }
  return "安静、微暗，光线跟着梦走";
}

function mockFloor(dream, options, requestedMood, requestedChoices = []) {
  const excerpt = dream.replace(/\s+/g, " ").trim().slice(0, 110);
  const mood = (requestedMood || "").trim() || suggestMood(dream);
  const fact = excerpt || "一段用于本地联调的梦。";
  const seaside = /邮局|海|潮|信|邮票/.test(dream);
  const stock = seaside
    ? ["揭开柜台上的旧邮票", "把信投进写着「明天」的投递口", "靠近旧广播听下半个名字"]
    : ["走向房间最深的地方", "碰一碰最眼熟的东西", "停下来听身后的声音"];
  const actions = (requestedChoices.length > 0 ? requestedChoices : stock).slice(0, 6);
  while (actions.length < 2) actions.push(stock[actions.length] ?? "继续往前走");

  const sceneFor = (index) => {
    if (seaside) {
      return [
        ["柜台：邮票背后", "柜台后面的信堆比刚才更高。最上面那枚邮票的齿孔里卡着一点湿土，像刚被谁揭开过。"],
        ["投递口：明天", "木墙上有九个投递口，只有一个写着「明天」。里面没有风，却有纸页翻动的声音。"],
        ["广播：半个名字", "旧广播挂在门梁上，电线已经断了。它仍在念一个名字，每次都在同一个字上停住。"],
        ["窗边：潮水线", "窗玻璃上有一条退潮留下的白线，比你记忆里的位置高了一截。"],
        ["柜台下：湿脚印", "柜台下面有一串很小的湿脚印，走向后门，又在门口突然消失。"],
        ["屋顶：雨声", "屋顶的雨声比窗外密。你抬头时，一片瓦自己挪开了一指宽。"],
      ][index % 6];
    }
    return [
      ["近处：它在等你", "你靠近之后才发现，那件东西一直在等你先动。你停下，它也停下，只是慢了半拍。"],
      ["门边：少了一件东西", "你重新数了一遍屋里的物件。东西都还在，但摆位变了，像有人在你背后收拾过。"],
      ["窗边：外面的光", "窗外比屋里亮，却没有影子。你把手贴上去，玻璃是温的。"],
      ["角落：身后的声音", "角落里传来一声很轻的回响，节奏和你的脚步一模一样。"],
      ["门后：另一条路", "门后不是墙，而是一段更窄的走廊。尽头有一盏没有接电的灯。"],
      ["地面：一条细缝", "地板中间裂开一条细缝，里面透着和房间不相称的暖光。"],
    ][index % 6];
  };

  const scenes = [
    {
      id: "s1",
      title: seaside ? "入口：退潮的台阶" : "入口：门还开着",
      text: `你走进这段梦：${excerpt}。门在你身后停住，没有关，也没有完全打开。空气里有${mood}。最靠近你的东西正在等你先动。`,
      imageKey: "door",
      adapted: false,
      sourceFacts: [fact],
      choices: actions.map((action, index) => ({
        id: `c${index + 1}`,
        label: action,
        consequence: choiceConsequence(action, index),
        next: `s${index + 2}`,
        adapted: true,
      })),
    },
  ];

  const followUps = seaside
    ? [
        [
          ["沿着湿脚印往后门走", "后门的门闩自己滑开，外面不是街道，而是一段正在退潮的石阶。"],
          ["回到柜台等潮声停下", "潮声没有停，柜台下面却多了一封写着你名字的信。"],
        ],
        [
          ["把窗推开一条缝", "窗缝里挤进来一股咸味，柜台上的信同时翻了一页。"],
          ["把手伸进最深的投递口", "你的指尖碰到另一只手，对方也停在原地，没有缩回去。"],
        ],
        [
          ["把耳朵贴在广播上", "广播里那半个名字忽然接上了，是你小时候叫过的一个称呼。"],
          ["顺着电线去找另一半名字", "电线穿过墙缝，另一头埋在退潮的沙里，还在轻轻震动。"],
        ],
        [
          ["掀开柜台的木板", "木板下面压着一叠没寄出的信，收件人全写着同一个名字。"],
          ["把退潮线描在窗上", "线刚画完，窗外的海就往回涨了一寸，正好停在你的笔尖。"],
        ],
        [
          ["跟着湿脚印走进后门", "脚印在门外的石阶上变干，最后一级台阶通往一间更小的邮局。"],
          ["数清投递口里的信", "九个格子只有八个是空的，最深的那个始终响着纸页声。"],
        ],
        [
          ["伸手接住瓦缝的光", "光落在掌心变成一枚温热的邮票，图案正是这间邮局。"],
          ["退回门口再看一眼", "你退到门口，屋里所有东西都归位了，只少了一盏亮着的灯。"],
        ],
      ]
    : [
        [
          ["退回到门口", "门口的空气比屋里冷，你身后的声音停了半拍才跟上。"],
          ["继续往里走", "里面比你想的更空，脚步声却多出一个人的份量。"],
        ],
        [
          ["伸手碰一碰它", "它没有躲，温度却和你手掌一样，像刚从你身上分出去。"],
          ["先看它旁边的地面", "地面上有一道新划痕，方向和你刚才的脚步一致。"],
        ],
        [
          ["把窗关严", "窗合上的瞬间，屋里的光暗了一层，影子却更清楚了。"],
          ["听清那个回响", "回响里混进一句很短的话，像是有人替你回答了。"],
        ],
        [
          ["走向那盏灯", "灯没有亮，走近之后你才发现发光的是灯后面的墙。"],
          ["摸一摸走廊的墙", "墙面是湿的，指腹上留下一层和梦里天气不符的水汽。"],
        ],
        [
          ["俯身看那道缝", "缝里的暖光在动，像有另一间屋子在下面缓慢呼吸。"],
          ["用脚试探地板", "地板比看起来软，踩下去的地方回弹得慢了半拍。"],
        ],
        [
          ["留在原地看着它变化", "它开始重复你刚才的动作，幅度越来越小，最后停在同一个姿势。"],
          ["转身离开这一间", "你转身时，身后的物件同时松了一口气，像终于不用再演。"],
        ],
      ];

  actions.forEach((action, index) => {
    const [title, sceneText] = sceneFor(index);
    const firstEnding = index % 2 === 0 ? "e1" : "e2";
    const secondEnding = index % 2 === 0 ? "e2" : "e1";
    const [first, second] = followUps[index % followUps.length];
    scenes.push({
      id: `s${index + 2}`,
      title,
      text: `${sceneText} 你刚刚${action}，所以这里的光线和声音都跟着变了。潮气贴在小腿上，远处的海声忽远忽近。`,
      imageKey: "inside",
      adapted: true,
      sourceFacts: [fact],
      choices: [
        { id: "a", label: first[0], consequence: first[1], next: firstEnding, adapted: true },
        { id: "b", label: second[0], consequence: second[1], next: secondEnding, adapted: true },
      ],
    });
  });

  scenes.push(
    {
      id: "e1",
      title: seaside ? "出口：潮水退去" : "出口：门外",
      text: "你从那个空间里退了出来。身后的潮声还在，但已经隔了一层门。你低头时发现，自己记得进去时的样子，却说不清现在走出来的是不是同一个人。",
      imageKey: "after",
      adapted: true,
      sourceFacts: [fact],
      choices: [],
    },
    {
      id: "e2",
      title: seaside ? "屋内：名字的另一半" : "屋内：最后一个动作",
      text: "你留在了里面。广播终于把那个名字念完，声音却像从你喉咙里出来。窗外有人经过，没有往这边看。这一层就停在这里。",
      imageKey: "after",
      adapted: true,
      sourceFacts: [fact],
      choices: [],
    },
  );

  return {
    title: titleFromDream(dream),
    subtitle: "主楼 · 新的一层",
    mood,
    facts: [fact, `这一层的氛围是「${mood}」。`, `生成选项：${options.length ?? "medium"} / ${options.density ?? "few"}。`],
    adaptationNotes: [
      "本地 mock 只验证结构与分支，不替代真实模型的文字质量。",
      "所有分支与结尾均为测试补写，不解释原梦。",
    ],
    visualBible: seaside
      ? `手绘电影插画，海边邮局的木柜台、九个投递口和一扇朝海的窗保持同一位置；光线与色调服从氛围「${mood}」。`
      : `手绘电影插画，同一空间保持门窗与主要物件的位置；光线与色调服从氛围「${mood}」。`,
    images: {
      door: { alt: seaside ? "海边邮局入口与退潮台阶" : "梦境入口", prompt: `入口，氛围：${mood}。${excerpt}` },
      inside: { alt: seaside ? "邮局柜台、投递口与旧广播" : "梦的核心空间", prompt: `核心空间，氛围：${mood}。${excerpt}` },
      after: { alt: seaside ? "潮水退去后的邮局出口" : "离开梦境后的瞬间", prompt: `离开后的瞬间，氛围：${mood}。${excerpt}` },
    },
    scenes,
  };
}

function mockImage(prompt) {
  const hash = createHash("sha1").update(prompt).digest("hex");
  const drift = (parseInt(hash.slice(0, 2), 16) % 12) - 6;
  const warm = /暖|黄|橙|夕阳|晚霞|灯/.test(prompt);
  const cold = /雪|冷|雾|蓝|夜/.test(prompt);
  const hue = warm ? 32 : cold ? 205 : 188;
  const skyTop = warm ? "hsl(28 58% 46%)" : cold ? "hsl(210 26% 24%)" : "hsl(196 30% 34%)";
  const skyLow = warm ? "hsl(42 68% 66%)" : cold ? "hsl(204 22% 42%)" : "hsl(188 26% 52%)";
  const seaTop = warm ? "hsl(26 40% 34%)" : cold ? "hsl(210 28% 20%)" : "hsl(196 38% 26%)";
  const seaLow = warm ? "hsl(18 44% 20%)" : cold ? "hsl(212 30% 12%)" : "hsl(194 40% 14%)";
  const wood = warm ? "hsl(26 38% 26%)" : "hsl(22 26% 20%)";
  const woodLight = warm ? "hsl(34 44% 40%)" : "hsl(28 22% 32%)";
  const accent = `hsl(${hue} 62% 62%)`;
  const stage = /入口/.test(prompt) ? "door" : /核心/.test(prompt) ? "inside" : "after";
  const stageShape =
    stage === "door"
      ? `<path d="M96 300 L96 470 M96 300 Q 96 268 128 268 L 220 268 Q 252 268 252 300 L252 470" fill="none" stroke="${woodLight}" stroke-width="12" opacity=".55"/>
    <path d="M96 470 L 268 470 M128 492 L 300 492" stroke="${accent}" stroke-opacity=".25" stroke-width="3"/>`
      : stage === "inside"
        ? `<rect x="150" y="214" width="120" height="34" fill="${woodLight}" opacity=".5"/>
    <rect x="166" y="248" width="18" height="18" fill="${accent}" opacity=".35"/>
    <rect x="196" y="248" width="18" height="18" fill="${accent}" opacity=".28"/>
    <rect x="226" y="248" width="18" height="18" fill="${accent}" opacity=".33"/>`
        : `<path d="M240 512 L330 300 L438 300 L528 512 Z" fill="hsl(42 70% 78%)" opacity=".14"/>
    <path d="M330 300 L438 300 M356 512 L396 366" stroke="${accent}" stroke-opacity=".3" stroke-width="2"/>
    <circle cx="384" cy="330" r="9" fill="${accent}" opacity=".6"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="512" viewBox="0 0 768 512">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${skyTop}"/>
        <stop offset="1" stop-color="${skyLow}"/>
      </linearGradient>
      <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${seaTop}"/>
        <stop offset="1" stop-color="${seaLow}"/>
      </linearGradient>
      <radialGradient id="sun" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="hsl(42 92% 82%)" stop-opacity=".95"/>
        <stop offset="1" stop-color="hsl(42 92% 82%)" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="768" height="512" fill="url(#sky)"/>
    <circle cx="${560 + drift}" cy="126" r="120" fill="url(#sun)"/>
    <rect y="248" width="768" height="150" fill="url(#sea)"/>
    <path d="M0 300 Q 120 ${292 + drift} 240 302 T 500 300 T 768 296 L768 330 Q 600 322 430 334 T 0 330 Z" fill="hsl(${hue} 34% 70%)" opacity=".18"/>
    <path d="M0 352 Q 160 342 330 354 T 768 348" fill="none" stroke="hsl(${hue} 40% 76%)" stroke-opacity=".32" stroke-width="2"/>
    <rect y="390" width="768" height="122" fill="${wood}"/>
    <path d="M0 414 L768 404 M0 446 L768 438 M0 478 L768 470" stroke="${woodLight}" stroke-opacity=".35" stroke-width="2"/>
    <rect x="0" y="140" width="768" height="22" fill="${wood}" opacity=".8"/>
    <rect x="58" y="132" width="10" height="268" fill="${woodLight}" opacity=".7"/>
    <rect x="700" y="132" width="10" height="268" fill="${woodLight}" opacity=".7"/>
    <rect x="78" y="300" width="330" height="18" fill="${woodLight}"/>
    <rect x="96" y="318" width="294" height="76" fill="hsl(24 24% 15%)"/>
    <rect x="120" y="334" width="74" height="44" fill="hsl(34 22% 30%)"/>
    <rect x="208" y="334" width="74" height="44" fill="hsl(34 20% 27%)"/>
    <rect x="296" y="334" width="74" height="44" fill="hsl(34 22% 31%)"/>
    <rect x="444" y="286" width="238" height="16" fill="${woodLight}"/>
    <rect x="470" y="302" width="186" height="96" fill="hsl(24 20% 14%)"/>
    <rect x="494" y="322" width="46" height="32" fill="${accent}" opacity=".28"/>
    <rect x="556" y="322" width="46" height="32" fill="${accent}" opacity=".2"/>
    <rect x="618" y="322" width="46" height="32" fill="${accent}" opacity=".24"/>
    <circle cx="362" cy="242" r="20" fill="${accent}" opacity=".8"/>
    <path d="M362 200 v-28" stroke="${woodLight}" stroke-width="4"/>
    <ellipse cx="362" cy="260" rx="58" ry="16" fill="hsl(42 50% 70%)" opacity=".16"/>
    <rect x="600" y="120" width="68" height="86" rx="6" fill="hsl(28 24% 16%)" stroke="${accent}" stroke-opacity=".35"/>
    <circle cx="634" cy="160" r="18" fill="${accent}" opacity=".22"/>
    <path d="M634 178 q -6 26 2 46" fill="none" stroke="${accent}" stroke-opacity=".3" stroke-width="2"/>
    ${stageShape}
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const dashscopeTasks = new Map();

const server = createServer(async (request, response) => {
  if (request.method === "GET" && (request.url === "/models" || request.url === "/compatible-mode/v1/models")) {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ data: [{ id: "mock", object: "model" }] }));
    return;
  }
  if (request.method === "GET" && request.url?.startsWith("/api/v1/tasks/")) {
    const taskId = decodeURIComponent(request.url.slice("/api/v1/tasks/".length));
    const task = dashscopeTasks.get(taskId);
    if (!task) {
      response.writeHead(404, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ code: "TaskNotFound", message: "任务不存在" }));
      return;
    }
    const done = Date.now() >= task.readyAt;
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        output: done
          ? { task_id: taskId, task_status: "SUCCEEDED", results: [{ url: task.url }] }
          : { task_id: taskId, task_status: "RUNNING" },
      }),
    );
    return;
  }
  if (request.method !== "POST") {
    response.writeHead(405).end();
    return;
  }
  try {
    if (request.url === "/api/v1/services/aigc/text2image/image-synthesis") {
      const body = await readJson(request);
      const prompt = String(body.input?.prompt ?? "");
      const taskId = `mock-task-${dashscopeTasks.size + 1}`;
      dashscopeTasks.set(taskId, { url: mockImage(prompt), readyAt: Date.now() + 2000 });
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ output: { task_id: taskId, task_status: "PENDING" } }));
      return;
    }
    if (request.url === "/chat/completions") {
      const body = await readJson(request);
      const system = Array.isArray(body.messages)
        ? String(body.messages.find((message) => message.role === "system")?.content ?? "")
        : "";
      const parsed = messagePayload(body.messages);
      const content = system.includes("选择设计助手")
        ? JSON.stringify({ choices: suggestChoiceList(parsed.dream, parsed.mood) })
        : JSON.stringify(mockFloor(parsed.dream, parsed.options, parsed.mood, parsed.requestedChoices));
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }));
      return;
    }
    if (request.url === "/images/generations") {
      if (process.env.MOCK_FAIL_IMAGE_ONCE === "1" && !server.failedImageOnce) {
        server.failedImageOnce = true;
        response.writeHead(500, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: { message: "mock image failure (once)" } }));
        return;
      }
      const body = await readJson(request);
      const src = mockImage(String(body.prompt ?? ""));
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ data: [{ url: src }] }));
      return;
    }
    response.writeHead(404).end();
  } catch (error) {
    response.writeHead(500, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "mock_failed" }));
  }
});

server.listen(8100, "127.0.0.1", () => {
  console.log("mock provider listening on http://127.0.0.1:8100");
});
