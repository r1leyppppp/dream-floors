import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type {
  AchievementUnlockRecord,
  BuildingRecord,
  EndingRecord,
  FloorContent,
  FloorRecord,
  FloorStatus,
  KeyBundle,
  KeyKind,
  Linkage,
  SessionRecord,
  Store,
  UsageKind,
  UserRecord,
} from "./contract.ts";
import { createSeedFloor } from "./seed.ts";
import { hashPassword } from "./auth.ts";

interface LocalData {
  buildings: BuildingRecord[];
  floors: FloorRecord[];
  progress: Array<{ floorId: string; playerId: string; records: unknown[]; updatedAt: string }>;
  users: UserRecord[];
  sessions: SessionRecord[];
  keys?: Array<{ ownerId: string; kind: KeyKind; provider: string; cipher: string; updatedAt: string }>;
  usage?: Array<{ ownerId: string; day: string; kind: UsageKind; used: number }>;
  endings?: Array<EndingRecord & { playerId: string; buildingId: string }>;
  achievements?: Array<AchievementUnlockRecord & { playerId: string }>;
}

function communityContent(id: string): FloorContent {
  return {
    id,
    title: "末班车的第七节车厢",
    subtitle: "社区 · 灰线",
    sourceDream:
      "我梦见自己坐上末班地铁，车厢里只有我和一个提旧行李的人。广播报的站名我都没听过。到第七节车厢时，那个人先下车了，我却发现窗外的站台一直停着不动。",
    mood: "深夜，冷白灯，站台停住不动",
    facts: [
      "梦见末班地铁，车厢里只有我和一个提旧行李的人。",
      "广播报出的站名我一个都没听过。",
      "那个人在第七节车厢先下车。",
      "窗外的站台一直停着不动。",
    ],
    adaptationNotes: [
      "车厢里的走动、对话和到站顺序，是游戏补写的交互。",
      "结尾保留原梦停下的位置：站台不动，也没有解释这是哪里。",
    ],
    visualBible:
      "深夜地铁车厢，冷白灯管、深绿座椅与灰蓝车窗；同一节车厢在两张图中保持座椅、扶手与车门的相对位置；窗外的站台始终静止。暗调手绘电影插画，纸面颗粒。",
    images: {
      door: {
        key: "door",
        alt: "末班地铁车厢门口，提着旧行李的人站在门边",
        prompt: "深夜末班地铁，车厢门口，一个提旧行李的人背对镜头站着，冷白灯管，窗外站台模糊。",
        label: "placeholder",
      },
      inside: {
        key: "inside",
        alt: "第七节车厢内部，窗外站台停着不动",
        prompt: "深夜地铁第七节车厢内部，深绿座椅、金属扶手，车窗外的站台静止，冷白灯光。",
        label: "placeholder",
      },
      after: {
        key: "after",
        alt: "车门打开后，站台上的灯仍然亮着",
        prompt: "末班地铁车门打开，站台灯亮着，没有人上车也没有人下车，远处广播灯闪烁。",
        label: "placeholder",
      },
    },
    scenes: [
      {
        id: "boarding",
        title: "末班车",
        text: "你赶上最后一班地铁。车厢里几乎没有人，只有一个提旧行李的人坐在斜对面。广播报出下一站，那名字你从没听过。列车没有减速。",
        imageKey: "door",
        adapted: false,
        sourceFacts: ["梦见末班地铁，车厢里只有我和一个提旧行李的人。", "广播报出的站名我一个都没听过。"],
        choices: [
          {
            id: "follow",
            label: "跟着那个人去第七节车厢",
            consequence: "你跟着他穿过一节节车厢。每过一道门，灯就暗一点。他在第七节车厢门口停下。",
            next: "seventh",
            adapted: true,
          },
          {
            id: "stay",
            label: "留在座位上看窗外",
            consequence: "你留在原地。窗外掠过一段没有灯的隧道，再亮起来时，站台出现了，却没有往后退。",
            next: "window",
            adapted: true,
          },
        ],
      },
      {
        id: "seventh",
        title: "第七节",
        text: "第七节车厢的灯比其他车厢更旧。那个人把行李放在门边，回头看你，像是等你决定要不要一起下车。车没有停，门却已经开了。",
        imageKey: "inside",
        adapted: true,
        sourceFacts: ["那个人在第七节车厢先下车。"],
        choices: [
          {
            id: "off",
            label: "跟他一起下车",
            consequence: "你跨出门。站台上没有风。他提着行李往前走，没有回头。",
            next: "platform",
            adapted: true,
          },
          {
            id: "watch",
            label: "留在车里，看他下车",
            consequence: "他独自下车，门在你面前合上。列车还是没动，站台上的灯一盏一盏亮过去。",
            next: "closed-door",
            adapted: true,
          },
        ],
      },
      {
        id: "window",
        title: "停住的站台",
        text: "你贴着车窗看。站台的瓷砖、长椅和广告灯箱一直停在同一格画面里，只有灯箱在闪。你数了三遍，它一次也没有离开。",
        imageKey: "inside",
        adapted: true,
        sourceFacts: ["窗外的站台一直停着不动。"],
        choices: [
          {
            id: "walk",
            label: "沿车厢往前走，找列车员",
            consequence: "你往前走。车厢编号从三跳到七，中间的一节不见了。第七节门口站着那个提行李的人。",
            next: "seventh",
            adapted: true,
          },
          {
            id: "press",
            label: "按下车门的紧急按钮",
            consequence: "按钮亮了一下，门开了。站台还是那格画面，只是离你更近了。",
            next: "platform",
            adapted: true,
          },
        ],
      },
      {
        id: "closed-door",
        title: "灯箱里的影子",
        text: "门合上后，窗外的灯箱映出车厢里的样子。你看见自己的座位空着，而那个提行李的人还在站台上，正隔着玻璃看你。",
        imageKey: "inside",
        adapted: true,
        sourceFacts: ["那个人在第七节车厢先下车。", "窗外的站台一直停着不动。"],
        choices: [
          {
            id: "again",
            label: "再去按一次开门键",
            consequence: "门开了。站台和刚才一样，连灯箱上的字都没变。你决定下去。",
            next: "platform",
            adapted: true,
          },
          {
            id: "sit",
            label: "坐回空着的座位",
            consequence: "你坐回去。座位还是温的。广播又报了一次那个陌生的站名。",
            next: "still-moving",
            adapted: true,
          },
        ],
      },
      {
        id: "platform",
        title: "站台上",
        text: "你站在站台上。列车保持着开门的样子，没有走，也没有等。提行李的人已经不见了。你抬头看站名，字是亮着的，却怎么也读不完整。你确实下了车，但不知道这里是不是你要到的那一站。",
        imageKey: "after",
        adapted: true,
        sourceFacts: ["窗外的站台一直停着不动。"],
        choices: [],
      },
      {
        id: "still-moving",
        title: "末班之后",
        text: "车厢里只剩你一个人。广播第三次报出那个陌生的站名，列车终于轻轻动了一下。窗外的站台跟着后退，可你记得自己一直坐在原位。你不知道自己是在走，还是整个站台在离开你。",
        imageKey: "after",
        adapted: true,
        sourceFacts: ["窗外的站台一直停着不动。"],
        choices: [],
      },
    ],
    createdAt: new Date().toISOString(),
    sample: false,
  };
}

function previewContent(id: string): FloorContent {
  return {
    id,
    title: "白昼的操场",
    subtitle: "社区 · 氛围样例",
    sourceDream:
      "我梦见回到小学的操场，白天的太阳很亮，跑道上一个人也没有。广播在响，却听不清在说什么。我沿着跑道一直走，走到看台下面，发现那里坐着一排穿校服的人，脸都朝着操场。后来我也坐下，太阳一直没有落。",
    mood: "明亮、开阔，阳光有点刺眼，放学后没有人来接",
    facts: [
      "梦见小学的操场，白天的太阳很亮。",
      "跑道上一个人也没有，广播在响却听不清。",
      "看台下面坐着一排穿校服的人，脸都朝着操场。",
      "我坐下后，太阳一直没有落。",
    ],
    adaptationNotes: [
      "走向看台、问话和广播杆前的动作，是游戏补写的交互。",
      "结尾保留原梦停下的位置：太阳没有落，也没有解释这是什么地方。",
    ],
    visualBible:
      "白昼的小学操场，红色跑道环绕灰绿色草地，左侧一排水泥看台，右侧立着旧广播杆，天空亮得发白。手绘电影插画，暖白日光、浅灰蓝阴影与褪色红跑道；三张图保持看台、跑道和广播杆的位置。",
    images: {
      door: {
        key: "door",
        alt: "白昼的小学操场入口，跑道空无一人，广播杆立在右侧",
        prompt:
          "白昼的小学操场，红色跑道与灰绿色草地，左侧水泥看台，右侧旧广播杆，天空亮得发白，跑道空无一人，阳光落在褪色的白线上。",
        src: "/images/playground-door.png",
        label: "sample",
      },
      inside: {
        key: "inside",
        alt: "水泥看台下面，一排穿校服的人背对镜头坐着",
        prompt:
          "白昼操场的水泥看台下面，一排穿旧校服的人背对镜头坐着，脸都朝着跑道，阳光从看台边缘切下来，空气里有细小的灰尘。",
        src: "/images/playground-inside.png",
        label: "sample",
      },
      after: {
        key: "after",
        alt: "傍晚以前的操场，太阳停在原来的高度",
        prompt:
          "白昼操场，太阳停在原来的高度，跑道和看台被拉出很短的影子，广播杆上有一盏小红灯亮着，画面安静而开阔。",
        src: "/images/playground-after.png",
        label: "sample",
      },
    },
    scenes: [
      {
        id: "track",
        title: "跑道：太阳很亮",
        text: "你站在小学操场的跑道上。白天的太阳很亮，影子缩在脚边。跑道上一个人也没有，广播在响，声音被风吹散，你只听清「请各班……」几个字。看台在跑道左侧，广播杆立在右侧。",
        imageKey: "door",
        adapted: false,
        sourceFacts: ["梦见小学的操场，白天的太阳很亮。", "跑道上一个人也没有，广播在响却听不清。"],
        choices: [
          {
            id: "bleachers",
            label: "走向看台下面",
            consequence: "你跨过跑道，走到看台下面。阴影里比外面凉，一排穿校服的人坐在第一排，脸都朝着操场。",
            next: "under",
            adapted: true,
          },
          {
            id: "continue",
            label: "沿着跑道继续走",
            consequence: "你顺着跑道往前走。经过广播杆时，声音突然清楚了一下，又立刻散掉。跑道尽头还是跑道。",
            next: "speaker",
            adapted: true,
          },
        ],
      },
      {
        id: "under",
        title: "看台下：一排背影",
        text: "看台下面坐着一排穿校服的人。他们背对着你，脸都朝着操场，像在等一场一直没有开始的比赛。最边上的位置空着。你走近时，广播又响了一次，还是听不清。",
        imageKey: "inside",
        adapted: true,
        sourceFacts: ["看台下面坐着一排穿校服的人，脸都朝着操场。"],
        choices: [
          {
            id: "sit",
            label: "在最边上的位置坐下",
            consequence: "你坐下来。木板比想象中暖。身边的人没有转头，只是把膝盖往前挪了挪，给你让出一点位置。",
            next: "end-sit",
            adapted: true,
          },
          {
            id: "ask",
            label: "问离你最近的人",
            consequence: "你问他在等什么。他没有转头，只说：「等太阳落。」声音和你刚才在广播里听见的一样。",
            next: "end-ask",
            adapted: true,
          },
        ],
      },
      {
        id: "speaker",
        title: "广播杆：听不清的通知",
        text: "广播杆立在跑道右侧，杆身上有一圈旧胶带。你靠近时，声音忽远忽近，像隔着一层水。你听见自己的名字被念到一半，又变成了下课铃。",
        imageKey: "inside",
        adapted: true,
        sourceFacts: ["广播在响，却听不清在说什么。"],
        choices: [
          {
            id: "back",
            label: "回头走向看台",
            consequence: "你离开广播杆，走回看台。那排人还坐在原处，最边上的位置仍然空着，像一直给你留着。",
            next: "under",
            adapted: true,
          },
          {
            id: "listen",
            label: "把耳朵贴近广播",
            consequence: "你把耳朵贴近铁杆。里面没有广播，只有很多人的呼吸声，整齐得像在上课。",
            next: "end-listen",
            adapted: true,
          },
        ],
      },
      {
        id: "end-sit",
        title: "看台上：太阳没有落",
        text: "你坐在那排人中间。操场的白光没有变，太阳停在原来的高度，影子还是那么短。广播又响了一次。你发现自己也没有转头，只是一直看着跑道，像在等一个不会到来的下课铃。",
        imageKey: "after",
        adapted: true,
        sourceFacts: ["我坐下后，太阳一直没有落。"],
        choices: [],
      },
      {
        id: "end-ask",
        title: "看台下：一起转头",
        text: "你问完那句话，整排人同时转过头来。他们的脸都很普通，没有一个是认识的。广播停了。太阳还停在原来的高度。你站起来，他们又一起把脸转回操场，像什么都没发生。",
        imageKey: "after",
        adapted: true,
        sourceFacts: ["看台下面坐着一排穿校服的人，脸都朝着操场。"],
        choices: [],
      },
      {
        id: "end-listen",
        title: "广播杆：下课铃",
        text: "你贴着广播杆听。呼吸声忽然停了，接着是一段很短的下课铃。铃声响完，操场还是白的，跑道还是空的。你退后一步，发现自己的影子比刚才长了一点，但太阳没有动。",
        imageKey: "after",
        adapted: true,
        sourceFacts: ["广播在响，却听不清在说什么。", "我坐下后，太阳一直没有落。"],
        choices: [],
      },
    ],
    createdAt: new Date().toISOString(),
    sample: false,
  };
}

function loadData(path: string): LocalData {
  if (!existsSync(path)) return { buildings: [], floors: [], progress: [], users: [], sessions: [], keys: [], usage: [], endings: [], achievements: [] };
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<LocalData>;
    return {
      buildings: Array.isArray(parsed.buildings) ? parsed.buildings : [],
      floors: Array.isArray(parsed.floors) ? parsed.floors : [],
      progress: Array.isArray(parsed.progress) ? parsed.progress : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      keys: Array.isArray(parsed.keys) ? parsed.keys : [],
      usage: Array.isArray(parsed.usage) ? parsed.usage : [],
      endings: Array.isArray(parsed.endings) ? parsed.endings : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
    };
  } catch {
    return { buildings: [], floors: [], progress: [], users: [], sessions: [], keys: [], usage: [], endings: [], achievements: [] };
  }
}

export function localStorePath(env: (name: string) => string | undefined): string {
  return resolve(env("MENG_LOCAL_STORE") || ".data/meng-store.json");
}

export function createLocalStore(env: (name: string) => string | undefined): Store {
  const path = localStorePath(env);
  mkdirSync(dirname(path), { recursive: true });
  const data = loadData(path);

  function save() {
    const temp = `${path}.tmp`;
    writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
    renameSync(temp, path);
  }

  function migrateMood() {
    let changed = false;
    for (const floor of data.floors) {
      const content = floor.content as FloorContent & { mood?: string };
      if (typeof content.mood === "string" && content.mood.trim()) continue;
      if (content.sample || content.title === "木偶屋") {
        content.mood = "阴冷，木头受潮，烛光摇晃";
        changed = true;
      } else if (content.title === "末班车的第七节车厢") {
        content.mood = "深夜，冷白灯，站台停住不动";
        changed = true;
      }
    }
    if (changed) save();
  }

  function migrateLinkages() {
    let changed = false;
    for (const building of data.buildings) {
      if (!Array.isArray(building.linkages)) {
        building.linkages = [];
        changed = true;
      }
    }
    if (changed) save();
  }

  function migratePublished() {
    let changed = false;
    for (const building of data.buildings) {
      if (building.publishedAt !== undefined && building.publishedAt !== null) continue;
      const approved = data.floors
        .filter((floor) => floor.buildingId === building.id && floor.status === "approved")
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
      building.publishedAt = approved ? approved.submittedAt ?? approved.updatedAt : null;
      changed = true;
    }
    if (changed) save();
  }

  function ensurePreviewFloor() {
    const ownerId = "sample-preview";
    if (data.floors.some((floor) => floor.ownerId === ownerId)) return;
    const now = new Date().toISOString();
    let building = data.buildings.find((item) => item.ownerId === ownerId);
    if (!building) {
      building = { id: crypto.randomUUID(), ownerId, displayName: "样例楼", createdAt: now, linkages: [], publishedAt: now };
      data.buildings.push(building);
    }
    insertFloorSync({
      ownerId,
      buildingId: building.id,
      slot: 1,
      authorName: "样例梦者",
      status: "approved",
      content: previewContent(""),
      cover: "/images/playground-door.png",
      reviewNote: null,
      submittedAt: now,
    });
  }

  function insertFloorSync(
    record: Omit<FloorRecord, "id" | "createdAt" | "updatedAt">,
    status?: FloorStatus,
  ): FloorRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const floor: FloorRecord = {
      ...record,
      id,
      status: status ?? record.status,
      content: { ...record.content, id },
      createdAt: now,
      updatedAt: now,
    };
    data.floors.push(floor);
    save();
    return floor;
  }

  function ensureSeed() {
    if (data.buildings.length > 0) return;
    const now = new Date().toISOString();
    const buildingId = crypto.randomUUID();
    data.buildings.push({
      id: buildingId,
      ownerId: "local-b",
      displayName: "西楼梦者",
      createdAt: now,
      linkages: [],
      publishedAt: now,
    });
    insertFloorSync({
      ownerId: "local-b",
      buildingId,
      slot: 1,
      authorName: "西楼梦者",
      status: "open",
      content: createSeedFloor(""),
      cover: "/images/door.jpg",
      reviewNote: null,
      submittedAt: null,
    });
    insertFloorSync({
      ownerId: "local-b",
      buildingId,
      slot: 2,
      authorName: "西楼梦者",
      status: "approved",
      content: communityContent(""),
      cover: "/images/door.jpg",
      reviewNote: "社区样层，供本地联调。",
      submittedAt: now,
    });
  }

  ensureSeed();
  migrateMood();
  migrateLinkages();
  migratePublished();
  ensurePreviewFloor();

  return {
    async getOrCreateBuilding(ownerId, displayName) {
      let building = data.buildings.find((item) => item.ownerId === ownerId);
      if (!building) {
        building = {
          id: crypto.randomUUID(),
          ownerId,
          displayName,
          createdAt: new Date().toISOString(),
          linkages: [],
          publishedAt: null,
        };
        data.buildings.push(building);
        save();
      }
      return building;
    },

    async listFloors(ownerId) {
      return data.floors.filter((floor) => floor.ownerId === ownerId).sort((a, b) => a.slot - b.slot);
    },

    async getFloor(floorId) {
      return data.floors.find((floor) => floor.id === floorId) ?? null;
    },

    async getBuilding(buildingId) {
      return data.buildings.find((building) => building.id === buildingId) ?? null;
    },

    async listBuildings(limit) {
      return data.buildings
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .slice(0, limit);
    },

    async listBuildingFloors(buildingId) {
      return data.floors.filter((floor) => floor.buildingId === buildingId).sort((a, b) => a.slot - b.slot);
    },

    async setBuildingLinkages(buildingId, ownerId, linkages: Linkage[]) {
      const building = data.buildings.find((item) => item.id === buildingId && item.ownerId === ownerId);
      if (!building) return null;
      building.linkages = linkages;
      save();
      return building;
    },

    async setBuildingPublished(buildingId, publishedAt) {
      const building = data.buildings.find((item) => item.id === buildingId);
      if (!building) return;
      building.publishedAt = publishedAt;
      save();
    },

    async setBuildingName(buildingId, ownerId, displayName) {
      const building = data.buildings.find((item) => item.id === buildingId && item.ownerId === ownerId);
      if (!building) return null;
      building.displayName = displayName;
      save();
      return building;
    },

    async findUserByUsername(username) {
      return data.users.find((user) => user.username === username) ?? null;
    },

    async findUserById(userId) {
      return data.users.find((user) => user.id === userId) ?? null;
    },

    async insertUser(record) {
      const user: UserRecord = { ...record, createdAt: new Date().toISOString() };
      data.users.push(user);
      save();
      return user;
    },

    async insertSession(record) {
      data.sessions = data.sessions.filter((session) => session.expiresAt > new Date().toISOString());
      data.sessions.push(record);
      save();
    },

    async findSession(tokenHash) {
      return data.sessions.find((session) => session.tokenHash === tokenHash) ?? null;
    },

    async expireSession(tokenHash) {
      const session = data.sessions.find((item) => item.tokenHash === tokenHash);
      if (!session) return;
      session.expiresAt = new Date(0).toISOString();
      save();
    },

    async insertFloor(record) {
      return insertFloorSync(record);
    },

    async updateFloor(floorId, ownerId, patch) {
      const floor = data.floors.find((item) => item.id === floorId && item.ownerId === ownerId);
      if (!floor) return null;
      if (patch.status !== undefined) floor.status = patch.status;
      if (patch.content !== undefined) floor.content = { ...patch.content, id: floor.id };
      if (patch.cover !== undefined) floor.cover = patch.cover;
      if (patch.reviewNote !== undefined) floor.reviewNote = patch.reviewNote;
      if (patch.submittedAt !== undefined) floor.submittedAt = patch.submittedAt;
      if (patch.authorName !== undefined) floor.authorName = patch.authorName;
      floor.updatedAt = patch.updatedAt ?? new Date().toISOString();
      save();
      return floor;
    },

    async deleteFloor(floorId, ownerId) {
      const index = data.floors.findIndex((item) => item.id === floorId && item.ownerId === ownerId);
      if (index < 0) return false;
      data.floors.splice(index, 1);
      save();
      return true;
    },

    async deleteFloorProgress(floorId) {
      data.progress = data.progress.filter((item) => item.floorId !== floorId);
      save();
    },

    async deleteFloorEndings(floorId) {
      data.endings = (data.endings ?? []).filter((item) => item.floorId !== floorId);
      save();
    },

    async listCommunity(limit) {
      return data.floors
        .filter((floor) => floor.status === "approved")
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
        .slice(0, limit);
    },

    async listPending(limit) {
      return data.floors
        .filter((floor) => floor.status === "submitted")
        .sort((a, b) => ((a.submittedAt ?? "") < (b.submittedAt ?? "") ? -1 : 1))
        .slice(0, limit);
    },

    async getProgress(floorId, playerId) {
      const row = data.progress.find((item) => item.floorId === floorId && item.playerId === playerId);
      return row ? JSON.parse(JSON.stringify(row.records)) : [];
    },

    async setProgress(floorId, playerId, records) {
      const row = data.progress.find((item) => item.floorId === floorId && item.playerId === playerId);
      if (row) {
        row.records = records;
        row.updatedAt = new Date().toISOString();
      } else {
        data.progress.push({ floorId, playerId, records, updatedAt: new Date().toISOString() });
      }
      save();
    },

    async clearProgress(floorId, playerId) {
      const row = data.progress.find((item) => item.floorId === floorId && item.playerId === playerId);
      if (row) {
        row.records = [];
        row.updatedAt = new Date().toISOString();
        save();
      }
    },

    async recordEnding(floorId, buildingId, playerId, sceneId) {
      data.endings = data.endings ?? [];
      const exists = data.endings.some(
        (item) => item.playerId === playerId && item.floorId === floorId && item.sceneId === sceneId,
      );
      if (exists) return;
      data.endings.push({ playerId, buildingId, floorId, sceneId, reachedAt: new Date().toISOString() });
      save();
    },

    async listEndings(playerId, buildingId) {
      return (data.endings ?? [])
        .filter((item) => item.playerId === playerId && item.buildingId === buildingId)
        .map((item) => ({ floorId: item.floorId, sceneId: item.sceneId, reachedAt: item.reachedAt }));
    },

    async unlockAchievement(playerId, record) {
      data.achievements = data.achievements ?? [];
      const exists = data.achievements.some(
        (item) =>
          item.playerId === playerId &&
          item.buildingId === record.buildingId &&
          item.achievementId === record.achievementId,
      );
      if (exists) return false;
      data.achievements.push({ playerId, ...record, unlockedAt: new Date().toISOString() });
      save();
      return true;
    },

    async listAchievements(playerId, buildingId) {
      return (data.achievements ?? [])
        .filter((item) => item.playerId === playerId && (!buildingId || item.buildingId === buildingId))
        .map(({ playerId: _playerId, ...item }) => item);
    },

    async getKeys(ownerId): Promise<KeyBundle> {
      const bundle: KeyBundle = {};
      for (const entry of data.keys ?? []) {
        if (entry.ownerId !== ownerId) continue;
        if (entry.kind === "text") {
          bundle.text = { kind: "text", provider: entry.provider, cipher: entry.cipher, updatedAt: entry.updatedAt };
        } else if (entry.kind === "image") {
          bundle.image = { kind: "image", provider: entry.provider, cipher: entry.cipher, updatedAt: entry.updatedAt };
        }
      }
      return bundle;
    },

    async saveKey(ownerId, key) {
      data.keys = data.keys ?? [];
      const index = data.keys.findIndex((entry) => entry.ownerId === ownerId && entry.kind === key.kind);
      const record = { ownerId, kind: key.kind, provider: key.provider, cipher: key.cipher, updatedAt: key.updatedAt };
      if (index >= 0) data.keys[index] = record;
      else data.keys.push(record);
      save();
    },

    async deleteKey(ownerId, kind) {
      data.keys = (data.keys ?? []).filter((entry) => !(entry.ownerId === ownerId && entry.kind === kind));
      save();
    },

    async getUsage(ownerId, day, kind) {
      const row = (data.usage ?? []).find(
        (entry) => entry.ownerId === ownerId && entry.day === day && entry.kind === kind,
      );
      return row?.used ?? 0;
    },

    async addUsage(ownerId, day, kind, delta) {
      data.usage = data.usage ?? [];
      const row = data.usage.find(
        (entry) => entry.ownerId === ownerId && entry.day === day && entry.kind === kind,
      );
      if (row) {
        row.used = Math.max(0, row.used + delta);
        save();
        return row.used;
      }
      data.usage.push({ ownerId, day, kind, used: Math.max(0, delta) });
      save();
      return Math.max(0, delta);
    },

    async getUsageTotal(day, kind) {
      return (data.usage ?? [])
        .filter((entry) => entry.day === day && entry.kind === kind)
        .reduce((sum, entry) => sum + entry.used, 0);
    },
  };
}

export async function seedLocalAccounts(
  store: Store,
  env: (name: string) => string | undefined,
): Promise<void> {
  const password = env("MENG_LOCAL_PASSWORD") || "dream1234";
  const accounts = [
    { id: "local-a", username: "lindream", displayName: "林梦", isAdmin: false },
    { id: "local-b", username: "westdream", displayName: "西楼梦者", isAdmin: false },
    { id: "local-admin", username: "reviewer", displayName: "审核员", isAdmin: true },
  ];
  for (const account of accounts) {
    if (await store.findUserByUsername(account.username)) continue;
    await store.insertUser({
      ...account,
      passwordHash: await hashPassword(password),
    });
  }
}
