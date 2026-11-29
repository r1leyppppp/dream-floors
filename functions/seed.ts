import type { FloorContent } from "./contract.ts";

export const SAMPLE_DREAM = `我梦到一间很阴森的木房，像古代的房子。里面有一张床和一张书桌，书桌上有一面镜子。进去的人看镜子时，会看见一个和自己一样的木偶，可以跟那个木偶交互。我看见两个不同的人先后进去，但出来的都是木偶。后来我自己也进去了，并且逃了出来，但我不知道自己是不是木偶。`;

export function createBlankFloor(id: string): FloorContent {
  return {
    id,
    title: "未命名的梦",
    subtitle: "主楼 · 新的一层",
    sourceDream: "",
    mood: "",
    facts: [],
    adaptationNotes: [],
    visualBible: "手绘电影插画，同一空间在各幕保持相同的布局、光线与物件位置。",
    images: {
      door: {
        key: "door",
        alt: "梦的入口",
        prompt: "手绘电影插画：梦的入口。",
        label: "placeholder",
      },
      inside: {
        key: "inside",
        alt: "梦里的第二幕",
        prompt: "手绘电影插画：梦的核心空间。",
        label: "placeholder",
      },
      after: {
        key: "after",
        alt: "梦醒的瞬间",
        prompt: "手绘电影插画：梦醒的瞬间。",
        label: "placeholder",
      },
    },
    scenes: [
      {
        id: "start",
        title: "第一幕",
        text: "把第一幕写在这里：玩家走进来，看见什么，听见什么。",
        imageKey: "door",
        adapted: false,
        sourceFacts: [],
        choices: [
          {
            id: "left",
            label: "选择一",
            consequence: "写下这个选择改变了什么。",
            next: "middle",
            adapted: false,
          },
          {
            id: "right",
            label: "选择二",
            consequence: "写下另一条路会发生什么。",
            next: "end-b",
            adapted: false,
          },
        ],
      },
      {
        id: "middle",
        title: "第二幕",
        text: "把第二幕写在这里：走到这里的人会看见什么。",
        imageKey: "inside",
        adapted: false,
        sourceFacts: [],
        choices: [
          {
            id: "stay",
            label: "选择三",
            consequence: "写下这个选择带来的变化。",
            next: "end-a",
            adapted: false,
          },
          {
            id: "leave",
            label: "选择四",
            consequence: "写下离开会发生什么。",
            next: "end-b",
            adapted: false,
          },
        ],
      },
      {
        id: "end-a",
        title: "梦醒 A",
        text: "把这一条路的结局写在这里：玩家最后看见什么，带走什么。",
        imageKey: "after",
        adapted: false,
        sourceFacts: [],
        choices: [],
      },
      {
        id: "end-b",
        title: "梦醒 B",
        text: "把另一条路的结局写在这里：它和上一条路哪里不同。",
        imageKey: "after",
        adapted: false,
        sourceFacts: [],
        choices: [],
      },
    ],
    createdAt: new Date().toISOString(),
    sample: false,
  };
}

export function createSeedFloor(id: string): FloorContent {
  return {
    id,
    title: "木偶屋",
    subtitle: "主楼 · 01 层",
    sourceDream: SAMPLE_DREAM,
    mood: "阴冷，木头受潮，烛光摇晃",
    facts: [
      "一间很阴森的木房，像古代的房子。",
      "房里有一张床和一张书桌，书桌上有一面镜子。",
      "进去的人看镜子时，会看见一个和自己一样的木偶，可以跟木偶交互。",
      "两个不同的人先后进去，出来的都是木偶。",
      "我后来也进去了，并且逃了出来，但我不知道自己是不是木偶。",
    ],
    adaptationNotes: [
      "镜前触碰与问话的具体过程，是游戏补写的交互，原梦里只说了「可以交互」。",
      "两个木偶出门后的脚步、逃跑时的细节与手腕接缝，属于游戏改编，不改变原梦的结局。",
      "结尾不解释真假，只保留「逃出来了，但无法确定自己是不是木偶」。",
    ],
    visualBible:
      "阴森的古代木房，昏暗的棕黑木墙，左侧一张低矮木床和灰旧被褥，右侧一张旧书桌和椭圆木框镜，门口在左后方，冷蓝月光与微弱烛光同时存在。画面为暗调手绘电影插画，棕黑、灰蓝与烛光暖色，纸面颗粒。",
    images: {
      door: {
        key: "door",
        alt: "夜色中的古式木房门口，两个木偶正从亮着烛光的门里走出来",
        prompt: "夜色里的阴森古式木房外景，门半开，屋内左侧木床、右侧书桌和镜子可见，两个穿旧衣的木偶从门口走出。",
        src: "/images/door.jpg",
        label: "sample",
      },
      mirror: {
        key: "mirror",
        alt: "古式木房内，镜子里映出与进入者姿势相同的木偶",
        prompt: "古式木房内部，左侧木床，右侧书桌与椭圆镜，镜中映出和进入者一样的木偶，烛光微弱。",
        src: "/images/mirror.jpg",
        label: "sample",
      },
      after: {
        key: "after",
        alt: "逃出木房后，月光下的双手和地上的镜片，身份无法确认",
        prompt: "逃出木房后站在门外，月光下的双手看似人类但腕部有一道细缝，地上镜片映出模糊的木偶脸。",
        src: "/images/after.jpg",
        label: "sample",
      },
    },
    scenes: [
      {
        id: "arrival",
        title: "门口：两个木偶",
        text: "你在夜里走到一座阴森的古式木房前。门半开着，里面看得见一张床和一张书桌，桌上立着一面镜子。你刚看见两个不同的人先后走进去。现在，两道木制关节声一前一后，两个和那两个人一样的木偶正从门里出来。",
        imageKey: "door",
        adapted: false,
        sourceFacts: [
          "一间很阴森的木房，像古代的房子。",
          "房里有一张床和一张书桌，书桌上有一面镜子。",
          "两个不同的人先后进去，出来的都是木偶。",
        ],
        choices: [
          {
            id: "follow",
            label: "跟着第二个木偶，跨回门里",
            consequence:
              "你侧身让过第一个木偶，跟在第二个身后进门。它没有回头。你踩上它刚踩过的地板，声音却和它一模一样。",
            next: "mirror",
            adapted: true,
          },
          {
            id: "wait",
            label: "等它们走远，再独自进门",
            consequence:
              "两个木偶沿着小路走进林子。你数到脚步声完全消失才进门，屋里比外面更冷。镜前已经站着一个人影，和你一样高。",
            next: "mirror",
            adapted: true,
          },
        ],
      },
      {
        id: "mirror",
        title: "镜前：它和你一样",
        text: "镜子里站着一个和你一样的木偶：同样的身高，同样的衣服轮廓，连你抬手时它也跟着抬手。它只是慢了半拍。书桌上的烛火没有风也在晃。你确信自己看见了它的木制指节，也确信它正在等你先动。",
        imageKey: "mirror",
        adapted: true,
        sourceFacts: ["进去的人看镜子时，会看见一个和自己一样的木偶，可以跟木偶交互。"],
        choices: [
          {
            id: "touch",
            label: "伸手，碰一碰它的手",
            consequence:
              "你把手按上镜面。它也抬手，掌心对掌心，隔着一层冷玻璃。它的手指比你慢半拍，却在你收回手之前先垂了下去。",
            next: "end-touch",
            adapted: true,
          },
          {
            id: "ask",
            label: "问它：你是原来的我吗？",
            consequence:
              "你问它：你是原来的我吗？它没有立刻回答。烛火晃了一下，它才用你的声音说：我也记得自己是走进来的。",
            next: "end-ask",
            adapted: true,
          },
        ],
      },
      {
        id: "end-touch",
        title: "门外：一道接缝",
        text: "你转身跑过床尾，推开门。月光落在手腕上，那里多了一道很细的接缝，像木头拼合的地方。你逃出来了。可你不敢再低头看第二次。你只知道，自己确实从那个房间出来了；至于走出来的是不是你，没有人能替你确认。",
        imageKey: "after",
        adapted: true,
        sourceFacts: ["我后来也进去了，并且逃了出来，但我不知道自己是不是木偶。"],
        choices: [],
      },
      {
        id: "end-ask",
        title: "门外：第三个同伴",
        text: "你后退，撞到床沿，然后跑出门。那两只先出来的木偶停在小路上，一齐转头看你，像在看第三个同伴。你逃出来了。但你不知道它们是在看你，还是在看它们自己。",
        imageKey: "after",
        adapted: true,
        sourceFacts: ["我后来也进去了，并且逃了出来，但我不知道自己是不是木偶。"],
        choices: [],
      },
    ],
    createdAt: new Date().toISOString(),
    sample: true,
  };
}
