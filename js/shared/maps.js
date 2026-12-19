// 灯し鬼：地図（サーバーは当たり判定・見通し・道さがし、画面は建物づくりに使う）
//
// 作り方: 部屋を長方形（m）で並べる → 1m のマス目に塗る → となり合う部屋がちがうところが壁になる → 扉の分だけ壁をあける
//   ・家具は部屋の種類ごとに、決まった種（seed）から並べる。サーバーと画面で必ず同じ並びになる（Math.random は使わない）
//   ・扉の前と明かりの前には家具を置かない。全部の明かり・出口へ歩いて行けるかは test/maps.test.mjs で確かめる
import { BODY_R } from "./rules.js?v=3f14a01";

export const WALL_T = 0.24;
export const DOOR_H = 2.15;
const PORCH = "porch";

// 部屋: [名前, 種類, x0, z0, x1, z1]（あとに書いたものが上）
// 扉: ["h", 壁の z, まんなかの x, 幅] か ["v", 壁の x, まんなかの z, 幅]（5つ目が 1 なら壊れた壁の穴）
// 明かり: [x, z, 向き]（壁についた配電箱の場所。向きは箱が向いているほう N=-z S=+z E=+x W=-x）
// 出口: ["h"|"v", 壁, まんなか, 幅, 外の向き]
// 防火扉（half）: [x, z, 向き] 廊下の半分をふさぐ壁。長い廊下のまっすぐな見通しを切る（向き 1=東西の廊下・0=南北の廊下）
const DEFS = {
  school: {
    name: "廃校",
    W: 86,
    H: 50,
    wallH: 3,
    seed: 11,
    rooms: [
      ["廊下", "hall", 0, 9, 80, 12],
      ["廊下", "hall", 10, 12, 13, 32],
      ["廊下", "hall", 31, 12, 34, 32],
      ["廊下", "hall", 64, 12, 67, 32],
      ["廊下", "hall", 0, 32, 80, 35],
      ["1年1組", "class", 0, 0, 10, 9],
      ["1年2組", "class", 10, 0, 20, 9],
      ["1年3組", "class", 20, 0, 30, 9],
      ["トイレ", "toilet", 30, 0, 36, 9],
      ["理科室", "lab", 36, 0, 49, 9],
      ["音楽室", "music", 49, 0, 64, 9],
      ["視聴覚室", "av", 64, 0, 80, 9],
      ["図書室", "library", 0, 12, 10, 27],
      ["倉庫", "storage", 0, 27, 10, 32],
      ["中庭", "yard", 13, 12, 31, 24],
      ["職員室", "staff", 13, 24, 31, 32],
      ["美術室", "art", 34, 12, 45, 21],
      ["家庭科室", "cook", 34, 21, 45, 32],
      ["体育館", "gym", 45, 12, 64, 32],
      ["プール", "pool", 67, 12, 80, 24],
      ["技術室", "workshop", 67, 24, 80, 32],
      ["保健室", "nurse", 0, 35, 11, 44],
      ["校長室", "office", 11, 35, 20, 44],
      ["昇降口", "entrance", 20, 35, 34, 44],
      ["2年1組", "class", 34, 35, 48, 44],
      ["2年2組", "class", 48, 35, 64, 44],
      ["給食室", "kitchen", 64, 35, 80, 44],
      ["外", PORCH, 22, 44, 32, 49],
      ["外", PORCH, 80, 5, 85, 16],
    ],
    doors: [
      ["h", 9, 1.8, 1.5], ["h", 9, 8.2, 1.5],
      ["h", 9, 11.8, 1.5], ["h", 9, 18.2, 1.5],
      ["h", 9, 21.8, 1.5], ["h", 9, 28.2, 1.5],
      ["h", 9, 33, 1.3],
      ["h", 9, 38, 1.5], ["h", 9, 47, 1.5],
      ["h", 9, 51, 1.5], ["h", 9, 62, 1.5],
      ["h", 9, 66.4, 1.6], ["h", 9, 77.6, 1.6], ["v", 64, 6.4, 1.3],
      ["v", 10, 2.6, 1.5, 1], ["v", 49, 6.6, 1.2],
      ["v", 10, 14, 1.5], ["v", 10, 25, 1.5],
      ["v", 10, 29.5, 1.5], ["h", 32, 3, 1.5], ["h", 27, 2.4, 1.4, 1],
      ["h", 12, 22, 2.2], ["v", 13, 18, 2.2], ["v", 31, 18.5, 2.2], ["h", 24, 25.5, 1.6],
      ["v", 13, 28, 1.5], ["v", 31, 28, 1.5], ["h", 32, 16, 1.5], ["h", 32, 28, 1.5],
      ["v", 34, 14, 1.5], ["v", 34, 19.2, 1.5], ["v", 45, 16.5, 1.6],
      ["v", 34, 23.4, 1.5], ["v", 34, 30, 1.5], ["h", 32, 42.6, 1.5], ["v", 45, 27, 1.6],
      ["h", 12, 54, 2.6], ["h", 32, 56, 2.6], ["v", 64, 22, 2.2],
      ["v", 67, 13.8, 1.6], ["v", 67, 22.2, 1.6], ["h", 12, 77, 1.8],
      ["v", 67, 26.4, 1.6], ["h", 32, 77, 1.6], ["h", 24, 78, 1.4, 1],
      ["h", 35, 2, 1.5], ["h", 35, 9, 1.5],
      ["h", 35, 15.5, 1.5], ["v", 20, 41, 1.4, 1],
      ["h", 35, 27, 8], ["v", 34, 41.5, 1.5],
      ["h", 35, 36, 1.5], ["h", 35, 46, 1.5],
      ["h", 35, 50, 1.5], ["h", 35, 62, 1.5], ["v", 48, 41.6, 1.5, 1],
      ["h", 35, 66, 1.6], ["h", 35, 77.6, 1.6], ["v", 64, 41.6, 1.5, 1],
    ],
    half: [
      [15, 9.9, 1], [42.5, 11.1, 1], [71.5, 9.9, 1],
      [21, 32.9, 1], [40.8, 34.1, 1], [70.5, 32.9, 1],
      [10.9, 20.6, 0], [33.1, 26.7, 0], [64.9, 17.4, 0],
    ],
    lamps: [
      [5, 0, "S"], [25, 0, "S"], [42.5, 0, "S"], [57, 0, "S"], [72, 0, "S"],
      [0, 19.5, "E"], [18, 24, "S"], [31, 14.2, "W"], [40, 12, "S"],
      [37.8, 32, "N"], [60.5, 12, "S"], [48.5, 32, "N"], [80, 18, "W"], [72.6, 32, "N"],
      [5.5, 44, "N"], [41, 44, "N"], [56, 44, "N"], [71.5, 44, "N"], [20, 37.2, "E"], [0, 10.5, "E"],
    ],
    exits: [["h", 44, 27, 3, 1], ["v", 80, 10.5, 2.6, 1]],
  },

  hospital: {
    name: "廃病院",
    W: 86,
    H: 50,
    wallH: 2.8,
    seed: 23,
    rooms: [
      ["廊下", "hall", 0, 8, 80, 11],
      ["廊下", "hall", 11, 11, 14, 33],
      ["廊下", "hall", 28, 11, 31, 33],
      ["廊下", "hall", 44, 11, 47, 33],
      ["廊下", "hall", 62, 11, 65, 33],
      ["廊下", "hall", 0, 33, 80, 36],
      ["101号室", "ward", 0, 0, 9, 8],
      ["102号室", "ward", 9, 0, 18, 8],
      ["103号室", "ward", 18, 0, 27, 8],
      ["浴室", "bath", 27, 0, 33, 8],
      ["104号室", "ward", 33, 0, 42, 8],
      ["105号室", "ward", 42, 0, 51, 8],
      ["隔離病室", "isolate", 51, 0, 62, 8],
      ["106号室", "ward", 62, 0, 71, 8],
      ["107号室", "ward", 71, 0, 80, 8],
      ["食堂", "dining", 0, 11, 11, 23],
      ["院長室", "office", 0, 23, 11, 33],
      ["ナースステーション", "station", 14, 11, 28, 19],
      ["検査室", "exam", 14, 19, 28, 27],
      ["薬局", "pharmacy", 14, 27, 28, 33],
      ["手術室", "surgery", 31, 11, 44, 22],
      ["レントゲン室", "xray", 31, 22, 44, 33],
      ["霊安室", "morgue", 47, 11, 62, 21],
      ["救急処置室", "er", 47, 21, 62, 33],
      ["リハビリ室", "rehab", 65, 11, 80, 22],
      ["ボイラー室", "boiler", 65, 22, 80, 33],
      ["第1診察室", "clinic", 0, 36, 9, 44],
      ["第2診察室", "clinic", 9, 36, 18, 44],
      ["受付ロビー", "lobby", 18, 36, 40, 44],
      ["第3診察室", "clinic", 40, 36, 49, 44],
      ["カルテ庫", "records", 49, 36, 62, 44],
      ["礼拝室", "chapel", 62, 36, 80, 44],
      ["外", PORCH, 24, 44, 34, 49],
      ["外", PORCH, 80, 4, 85, 15],
    ],
    doors: [
      ["h", 8, 6.8, 1.6], ["h", 8, 11.4, 1.6], ["v", 9, 2.2, 1.5, 1],
      ["h", 8, 20, 1.6], ["h", 8, 25.2, 1.6], ["v", 18, 5.6, 1.5, 1],
      ["h", 8, 30, 1.4],
      ["h", 8, 35, 1.6], ["h", 8, 49, 1.6], ["v", 42, 2.4, 1.5, 1],
      ["h", 8, 53.4, 1.6], ["h", 8, 60.2, 1.6],
      ["h", 8, 68.6, 1.6], ["h", 8, 73.6, 1.6], ["v", 71, 2.4, 1.5, 1],
      ["v", 11, 13, 1.8], ["v", 11, 21, 1.8], ["v", 11, 26, 1.6], ["h", 33, 3, 1.6], ["h", 23, 3, 1.5, 1],
      ["h", 11, 16.6, 1.8], ["h", 11, 25.4, 1.8], ["v", 14, 15, 1.8], ["h", 19, 21.5, 1.6],
      ["v", 14, 23, 1.6], ["v", 28, 21.5, 1.6],
      ["v", 14, 30, 1.6], ["v", 28, 30.4, 1.6], ["h", 33, 21, 1.6],
      ["v", 31, 13.6, 1.8], ["v", 44, 13.6, 1.8], ["v", 31, 20, 1.6],
      ["v", 31, 25, 1.6], ["v", 44, 30.2, 1.6], ["h", 33, 36.6, 1.6],
      ["v", 47, 13, 1.8], ["v", 47, 19.4, 1.6], ["v", 62, 18.8, 1.6], ["v", 47, 23.6, 1.8], ["v", 47, 31, 1.8], ["h", 33, 57, 2.4], ["v", 62, 27, 1.8],
      ["v", 65, 13.4, 1.8], ["v", 65, 20, 1.6], ["h", 22, 78, 1.4, 1],
      ["v", 65, 24.4, 1.6], ["v", 65, 31, 1.6], ["h", 33, 77, 1.6],
      ["h", 36, 2.5, 1.6], ["v", 9, 41.8, 1.5, 1], ["h", 36, 15.6, 1.6],
      ["h", 36, 29, 13], ["v", 18, 40, 1.6], ["v", 40, 40, 1.6],
      ["h", 36, 42.4, 1.6], ["h", 36, 51.6, 1.6], ["h", 36, 60, 1.6], ["v", 49, 41.8, 1.5, 1],
      ["h", 36, 64.4, 1.6], ["h", 36, 77.6, 1.6], ["v", 62, 41.8, 1.5, 1],
    ],
    half: [
      [15.2, 8.9, 1], [40, 10.1, 1], [56.8, 8.9, 1], [70.6, 10.1, 1],
      [8.4, 33.9, 1], [38.8, 35.1, 1], [55.8, 35.1, 1], [70, 33.9, 1],
      [11.9, 17, 0], [28.9, 16.8, 0], [44.9, 22, 0], [62.9, 23, 0],
    ],
    lamps: [
      [4.5, 0, "S"], [22.5, 0, "S"], [30, 0, "S"], [46.5, 0, "S"], [62, 4, "W"], [75.5, 0, "S"],
      [0, 17, "E"], [0, 28.4, "E"], [17.4, 19, "N"], [24.6, 27, "N"], [18, 27, "S"],
      [37.5, 11, "S"], [40.6, 22, "S"], [58.4, 21, "N"], [51.4, 33, "N"], [80, 16.5, "W"], [72, 33, "N"],
      [13.6, 44, "N"], [37, 44, "N"], [55.6, 44, "N"], [44.6, 44, "N"], [71, 44, "N"],
    ],
    exits: [["h", 44, 29, 3, 1], ["v", 80, 9.5, 2.6, 1]],
  },
};

// 家具: w（横）・d（奥行き）・h（高さ）・see（見通しをさえぎる）・solid（ぶつかる）
export const PROPS = {
  desk: { w: 0.66, d: 1.0, h: 0.76, solid: 1 },
  chairfall: { w: 0.5, d: 0.5, h: 0.4 },
  tdesk: { w: 1.5, d: 0.75, h: 0.8, solid: 1 },
  locker: { w: 1.2, d: 0.45, h: 1.8, solid: 1, see: 1 },
  shoerack: { w: 2.4, d: 0.42, h: 1.65, solid: 1, see: 1 },
  shelf: { w: 2.0, d: 0.45, h: 2.05, solid: 1, see: 1 },
  labtable: { w: 2.4, d: 1.1, h: 0.86, solid: 1 },
  stool: { w: 0.36, d: 0.36, h: 0.5 },
  piano: { w: 1.6, d: 1.9, h: 1.05, solid: 1 },
  easel: { w: 0.7, d: 0.6, h: 1.5, solid: 1 },
  bust: { w: 0.45, d: 0.45, h: 1.5, solid: 1 },
  vault: { w: 1.3, d: 0.8, h: 1.15, solid: 1 },
  mats: { w: 2.0, d: 1.3, h: 0.55, solid: 1 },
  balls: { w: 1.1, d: 0.8, h: 1.05, solid: 1 },
  stage: { w: 12, d: 2.6, h: 1.0, solid: 1 },
  hoop: { w: 1.8, d: 0.5, h: 3.4 },
  tree: { w: 0.5, d: 0.5, h: 5, solid: 1 },
  bush: { w: 1.6, d: 0.8, h: 0.9, solid: 1 },
  well: { w: 1.4, d: 1.4, h: 0.9, solid: 1 },
  bench: { w: 1.8, d: 0.5, h: 0.46, solid: 1 },
  bed: { w: 1.0, d: 2.05, h: 0.75, solid: 1 },
  curtain: { w: 0.08, d: 2.1, h: 1.9, solid: 1, see: 1 },
  stretcher: { w: 0.75, d: 1.95, h: 0.9, solid: 1 },
  wheelchair: { w: 0.7, d: 0.95, h: 0.95, solid: 1 },
  iv: { w: 0.4, d: 0.4, h: 1.8 },
  counter: { w: 4.0, d: 0.65, h: 1.1, solid: 1 },
  optable: { w: 0.8, d: 2.1, h: 0.95, solid: 1 },
  oplamp: { w: 1, d: 1, h: 2.3 },
  cart: { w: 0.8, d: 0.5, h: 0.9, solid: 1 },
  xray: { w: 1.3, d: 2.3, h: 1.9, solid: 1 },
  morgue: { w: 2.8, d: 0.95, h: 2.1, solid: 1, see: 1 },
  altar: { w: 1.8, d: 0.6, h: 1.2, solid: 1 },
  cabinet: { w: 1.0, d: 0.48, h: 1.9, solid: 1, see: 1 },
  sofa: { w: 1.9, d: 0.8, h: 0.8, solid: 1 },
  plant: { w: 0.5, d: 0.5, h: 1.2, solid: 1 },
  carton: { w: 0.65, d: 0.55, h: 0.5, solid: 1 },
  stalls: { w: 3.3, d: 1.5, h: 2.0, solid: 1, see: 1 },
  sinks: { w: 2.2, d: 0.55, h: 0.88, solid: 1 },
  tub: { w: 1.1, d: 2.0, h: 0.65, solid: 1 },
  table: { w: 2.0, d: 0.9, h: 0.74, solid: 1 },
  board: { w: 4.2, d: 0.08, h: 2.2 },
  poster: { w: 0.6, d: 0.03, h: 1.8 },
  papers: { w: 1.2, d: 1.2, h: 0.02 },
  debris: { w: 1.1, d: 0.9, h: 0.3 },
  halfwall: { w: 1.55, d: 0.14, h: 3, solid: 1, see: 1 },
  pool: { w: 8.4, d: 7.2, h: 0.45, solid: 1 },
  boiler: { w: 1.9, d: 1.9, h: 2.5, solid: 1, see: 1 },
  pipes: { w: 3.2, d: 0.6, h: 1.3, solid: 1 },
  bars: { w: 3.0, d: 0.9, h: 0.95, solid: 1 },
  pew: { w: 2.6, d: 0.55, h: 0.9, solid: 1 },
  kettle: { w: 1.1, d: 1.1, h: 1.0, solid: 1 },
};

/** 種から決まる乱数（mulberry32） */
export function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const cache = new Map();

export function getMap(id) {
  if (!DEFS[id]) id = "school";
  if (!cache.has(id)) cache.set(id, build(id, DEFS[id]));
  return cache.get(id);
}

function build(id, def) {
  const { W, H } = def;
  const regions = [{ i: 0, name: "", kind: "void", rect: [0, 0, 0, 0], h: 0 }];
  const reg = new Uint8Array(W * H);
  let hall = 0;
  for (const [name, kind, x0, z0, x1, z1] of def.rooms) {
    // 廊下は全部つながった1つの部屋として扱う（あいだに壁を作らない）
    let i;
    if (kind === "hall" && hall) {
      i = hall;
      regions[i].rects.push([x0, z0, x1, z1]);
    } else {
      i = regions.length;
      const h = kind === "gym" ? 6.2 : kind === "yard" || kind === PORCH ? 0 : def.wallH;
      regions.push({ i, name, kind, rect: [x0, z0, x1, z1], rects: [[x0, z0, x1, z1]], h, open: kind === "yard" || kind === PORCH });
      if (kind === "hall") hall = i;
    }
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) reg[z * W + x] = i;
  }
  const at = (x, z) => (x < 0 || z < 0 || x >= W || z >= H ? 0 : reg[z * W + x]);
  const regionAt = (x, z) => regions[at(Math.floor(x), Math.floor(z))];
  const isOut = i => i === 0 || regions[i].kind === PORCH;

  const doors = def.doors.map(([axis, line, c, w, hole]) => ({ axis, line, c, w, hole: !!hole, h: hole ? 2.0 : DOOR_H }));
  const exits = def.exits.map(([axis, line, c, w, out], i) => ({
    i, axis, line, c, w, out, h: 2.4,
    x: axis === "h" ? c : line, z: axis === "h" ? line : c,
    // 中から見て手前の立ち位置と、通りぬけたことになる線
    ix: axis === "h" ? c : line - out * 1.4, iz: axis === "h" ? line - out * 1.4 : c,
    ox: axis === "h" ? c : line + out * 2.2, oz: axis === "h" ? line + out * 2.2 : c,
  }));

  // ── 壁 ──
  const walls = []; // { axis, line, s, e, a, b, h } a=マイナス側の部屋 b=プラス側の部屋
  const scan = axis => {
    const L = axis === "v" ? W : H;
    const N = axis === "v" ? H : W;
    for (let line = 0; line <= L; line++) {
      let cur = null;
      const push = () => {
        if (cur) walls.push(cur);
        cur = null;
      };
      for (let n = 0; n < N; n++) {
        const a = axis === "v" ? at(line - 1, n) : at(n, line - 1);
        const b = axis === "v" ? at(line, n) : at(n, line);
        if (a === b || (isOut(a) && isOut(b))) {
          push();
          continue;
        }
        if (cur && cur.a === a && cur.b === b) cur.e = n + 1;
        else {
          push();
          cur = { axis, line, s: n, e: n + 1, a, b, h: Math.max(regions[a].h, regions[b].h, def.wallH + 0.2) };
        }
      }
      push();
    }
  };
  scan("v");
  scan("h");

  // 扉・出口の分だけあける。segs は「ぶつかる壁」、lintels は扉の上の壁
  const segs = [];
  const lintels = [];
  for (const w of walls) {
    const cuts = [
      ...doors.filter(d => d.axis === w.axis && d.line === w.line && d.c > w.s && d.c < w.e),
      ...exits.filter(d => d.axis === w.axis && d.line === w.line && d.c > w.s && d.c < w.e),
    ].sort((p, q) => p.c - q.c);
    let s = w.s - WALL_T / 2;
    for (const d of cuts) {
      segs.push({ ...w, s, e: d.c - d.w / 2 });
      lintels.push({ ...w, s: d.c - d.w / 2, e: d.c + d.w / 2, y0: d.h, hole: !!d.hole });
      s = d.c + d.w / 2;
    }
    segs.push({ ...w, s, e: w.e + WALL_T / 2 });
  }

  // ── ぶつかるもの（長方形）を 2m の箱に分けて持つ ──
  const BW = Math.ceil(W / 2) + 1;
  const BH = Math.ceil(H / 2) + 1;
  const buckets = Array.from({ length: BW * BH }, () => []);
  const solids = [];
  const addSolid = s => {
    solids.push(s);
    const bx0 = Math.max(0, Math.floor((s.x0 - 0.6) / 2)), bx1 = Math.min(BW - 1, Math.floor((s.x1 + 0.6) / 2));
    const bz0 = Math.max(0, Math.floor((s.z0 - 0.6) / 2)), bz1 = Math.min(BH - 1, Math.floor((s.z1 + 0.6) / 2));
    for (let z = bz0; z <= bz1; z++) for (let x = bx0; x <= bx1; x++) buckets[z * BW + x].push(s);
    return s;
  };
  const wallRect = (axis, line, s, e) =>
    axis === "v" ? { x0: line - WALL_T / 2, x1: line + WALL_T / 2, z0: s, z1: e } : { x0: s, x1: e, z0: line - WALL_T / 2, z1: line + WALL_T / 2 };
  for (const g of segs) addSolid({ ...wallRect(g.axis, g.line, g.s, g.e), see: 1, wall: 1 });
  // 出口の扉（5つ直すまでしまっている）
  const gates = exits.map(x => addSolid({ ...wallRect(x.axis, x.line, x.c - x.w / 2, x.c + x.w / 2), see: 1, wall: 1, gate: x.i }));
  // 外の地面のはし（見えない壁）
  for (const r of regions) {
    if (r.kind !== PORCH) continue;
    const [x0, z0, x1, z1] = r.rect;
    const ex = exits.find(e => (e.axis === "h" ? e.c > x0 && e.c < x1 && e.line === z0 : e.c > z0 && e.c < z1 && e.line === x0));
    const t = 0.2;
    if (ex && ex.axis === "h") {
      addSolid({ x0: x0 - t, x1: x0, z0, z1 });
      addSolid({ x0: x1, x1: x1 + t, z0, z1 });
      addSolid({ x0, x1, z0: z1 - t, z1 });
    } else {
      addSolid({ x0, x1, z0: z0 - t, z1: z0 });
      addSolid({ x0, x1, z0: z1, z1: z1 + t });
      addSolid({ x0: x1 - t, x1, z0, z1 });
    }
  }

  // ── 明かり ──
  const lamps = def.lamps.map(([x, z, f], i) => {
    const [fx, fz] = DIRS[f];
    // 部屋の名前は、箱の少し前の場所で見る
    const r = regionAt(x + fx * 0.6, z + fz * 0.6);
    const off = WALL_T / 2;
    return {
      i, x: x + fx * off, z: z + fz * off, fx, fz, room: r.name, region: r.i,
      px: x + fx * 0.95, pz: z + fz * 0.95, // 立つ場所
      lx: x + fx * 1.7, lz: z + fz * 1.7, ly: r.kind === "gym" ? 4.2 : def.wallH - 0.28, // 光るところ
    };
  });

  // ── 家具 ──
  const props = [];
  const clear = []; // 家具を置かない場所
  for (const d of doors) clear.push(d.axis === "h" ? [d.c - d.w / 2 - 0.25, d.line - 1.25, d.c + d.w / 2 + 0.25, d.line + 1.25] : [d.line - 1.25, d.c - d.w / 2 - 0.25, d.line + 1.25, d.c + d.w / 2 + 0.25]);
  for (const d of exits) clear.push(d.axis === "h" ? [d.c - d.w / 2 - 0.4, d.line - 3, d.c + d.w / 2 + 0.4, d.line + 3] : [d.line - 3, d.c - d.w / 2 - 0.4, d.line + 3, d.c + d.w / 2 + 0.4]);
  for (const l of lamps) clear.push([Math.min(l.x - 0.9, l.x + l.fx * 2.1), Math.min(l.z - 0.9, l.z + l.fz * 2.1), Math.max(l.x + 0.9, l.x + l.fx * 2.1), Math.max(l.z + 0.9, l.z + l.fz * 2.1)]);
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const placed = [];

  // 防火扉（廊下の半分をふさぐ。光も見通しも止める）
  for (const [x, z, q] of def.half || []) {
    const p = PROPS.halfwall;
    const w = q ? p.d : p.w, d = q ? p.w : p.d;
    const box = [x - w / 2, z - d / 2, x + w / 2, z + d / 2];
    placed.push([box[0] - 0.9, box[1] - 0.9, box[2] + 0.9, box[3] + 0.9]); // 通れるすき間に家具を置かない
    addSolid({ x0: box[0], z0: box[1], x1: box[2], z1: box[3], see: 1, wall: 1 });
    props.push({ t: "halfwall", x, z, q, a: 0, v: 0.5, w: p.w, d: p.d, h: def.wallH, region: at(Math.floor(x), Math.floor(z)) });
  }

  function furnish(r, rng) {
    const [X0, Z0, X1, Z1] = r.rect;
    const x0 = X0 + WALL_T / 2 + 0.02, z0 = Z0 + WALL_T / 2 + 0.02, x1 = X1 - WALL_T / 2 - 0.02, z1 = Z1 - WALL_T / 2 - 0.02;
    /** まんなか (x,z)・回し q（0〜3 の90度）。置けなければ null。force はぶつかりを見ない飾り */
    const put = (t, x, z, q = 0, o = {}) => {
      const p = PROPS[t];
      const w = q % 2 ? p.d : p.w;
      const d = q % 2 ? p.w : p.d;
      const box = [x - w / 2, z - d / 2, x + w / 2, z + d / 2];
      if (!o.force) {
        if (box[0] < x0 - 0.01 || box[1] < z0 - 0.01 || box[2] > x1 + 0.01 || box[3] > z1 + 0.01) return null;
        if (p.solid) {
          if (clear.some(c => hit(box, c))) return null;
          if (placed.some(c => hit(box, c))) return null;
        }
      }
      if (p.solid) {
        placed.push(box);
        addSolid({ x0: box[0], z0: box[1], x1: box[2], z1: box[3], see: p.see ? 1 : 0, prop: 1 });
      }
      const it = { t, x, z, q, a: o.a || 0, v: rng(), w: p.w, d: p.d, h: p.h, region: r.i };
      props.push(it);
      return it;
    };
    /** 壁ぎわに並べる。side: n s e w */
    const along = (t, side, from, to, gap = 0.05, chance = 1) => {
      const p = PROPS[t];
      const q = { n: 0, e: 1, s: 2, w: 3 }[side];
      for (let s = from + p.w / 2; s + p.w / 2 <= to + 0.001; s += p.w + gap) {
        if (rng() > chance) continue;
        if (side === "n") put(t, s, z0 + p.d / 2, q);
        else if (side === "s") put(t, s, z1 - p.d / 2, q);
        else if (side === "w") put(t, x0 + p.d / 2, s, q);
        else put(t, x1 - p.d / 2, s, q);
      }
    };
    const jit = k => (rng() - 0.5) * k;
    const scatter = (t, n, o = {}) => {
      for (let i = 0; i < n; i++) put(t, x0 + 0.8 + rng() * (x1 - x0 - 1.6), z0 + 0.8 + rng() * (z1 - z0 - 1.6), Math.floor(rng() * 4), { a: jit(1.2), ...o });
    };
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;

    switch (r.kind) {
      case "class": {
        // 黒板は西の壁。机は東に向かって並べる
        put("board", x0 + 0.05, cz, 3, { force: 1 });
        put("tdesk", x0 + 1.75, cz + jit(0.6), 1);
        const cols = Math.floor((x1 - x0 - 4.2) / 1.7);
        for (let i = 0; i < cols; i++) for (let j = 0; j < 3; j++) if (rng() < 0.8) put("desk", x0 + 3.9 + i * 1.7 + jit(0.14), z0 + 2.15 + j * 1.95 + jit(0.14), 3, { a: jit(0.3) });
        along("locker", "e", z0 + 0.6, z1 - 0.6, 0.02, 0.75);
        scatter("chairfall", 2);
        scatter("papers", 2);
        break;
      }
      case "lab":
      case "cook": {
        put("board", x0 + 0.05, cz, 3, { force: 1 });
        const nx = Math.max(2, Math.floor((x1 - x0 - 2) / 3.4));
        const nz = Math.max(1, Math.floor((z1 - z0 - 2) / 2.9));
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const tx = x0 + 2.6 + i * 3.4, tz = z0 + 2.4 + j * 2.9;
          if (put("labtable", tx, tz, 0)) for (const s of [-0.7, 0.5]) put("stool", tx + s + jit(0.3), tz + 0.85 + jit(0.2), 0, { a: jit(1) });
        }
        along("cabinet", "e", z0 + 0.4, z1 - 0.4, 0.02, 0.8);
        along("cabinet", "n", x0 + 0.4, x1 - 0.6, 0.02, 0.45);
        scatter("papers", 2);
        break;
      }
      case "music": {
        put("piano", x0 + 2.6, z0 + 2.2, 0);
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if (rng() < 0.62) put("stool", x0 + 5.2 + i * 1.3 + jit(0.4), z0 + 2.6 + j * 1.4 + jit(0.4), 0, { a: jit(2) });
        along("shelf", "n", x0 + 5, x1 - 1, 0.05, 0.6);
        put("bust", x1 - 0.5, z0 + 0.5, 0);
        put("bust", x0 + 0.5, z0 + 0.5, 0);
        for (let i = 0; i < 4; i++) put("poster", x0 + 4 + i * 2, z1 - 0.02, 2, { force: 1 });
        put("tdesk", cx + 2, cz + 1.2, 0);
        scatter("papers", 3);
        break;
      }
      case "library": {
        along("shelf", "n", x0 + 0.1, x1 - 0.3, 0.02, 1);
        along("shelf", "s", x0 + 3.4, x1 - 0.3, 0.02, 1);
        // 本棚の列（ぐるっと回れる）
        for (let j = 0; j < 4; j++) {
          const z = z0 + 2.7 + j * 2.35;
          for (let i = 0; i < 2; i++) put("shelf", x0 + 3.5 + i * 2.02, z, j % 2 ? 2 : 0);
        }
        put("table", cx + 0.6, z1 - 2.1, 0);
        scatter("papers", 4);
        break;
      }
      case "storage": {
        along("shelf", "n", x0 + 3.6, x1 - 1.8, 0.02, 1);
        for (let i = 0; i < 7; i++) put("carton", x0 + 4.6 + rng() * 3.2, z0 + 1 + rng() * (z1 - z0 - 2), 0, { a: jit(0.6) });
        put("vault", x0 + 0.9, cz + 0.4, 1);
        break;
      }
      case "toilet": {
        put("stalls", x0 + 1.85, z0 + 0.9, 0);
        put("stalls", x0 + 1.85, z0 + 4.3, 2);
        put("sinks", x1 - 0.4, z0 + 3.4, 1);
        break;
      }
      case "yard": {
        for (const [x, z] of [[4, 3], [13.5, 8.4], [4.4, 9], [12.4, 3.2]]) put("tree", X0 + x, Z0 + z, 0, { a: rng() * 6 });
        put("well", X0 + 9, Z0 + 6.4, 0);
        put("bench", X0 + 6.2, Z0 + 10.6, 0);
        put("bench", X0 + 2.2, Z0 + 6.2, 1);
        for (let i = 0; i < 7; i++) put("bush", X0 + 1.5 + rng() * (X1 - X0 - 3), Z0 + 1.4 + rng() * (Z1 - Z0 - 2.8), Math.floor(rng() * 2));
        break;
      }
      case "staff": {
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
          const x = x0 + 3.4 + i * 5, z = z0 + 2.7 + j * 2.7;
          put("tdesk", x, z, 0);
          put("tdesk", x + 1.52, z, 0);
          put("stool", x + jit(1), z + 0.75, 0);
        }
        along("cabinet", "s", x0 + 4.4, x1 - 4.4, 0.02, 0.7);
        put("board", x0 + 0.05, z0 + 1.7, 3, { force: 1 });
        scatter("papers", 4);
        break;
      }
      case "art": {
        for (let i = 0; i < 7; i++) put("easel", x0 + 2.2 + rng() * (x1 - x0 - 4), z0 + 2 + rng() * (z1 - z0 - 3.6), Math.floor(rng() * 4), { a: jit(0.7) });
        put("bust", cx, cz, 0);
        put("bust", x1 - 0.6, z1 - 0.6, 0);
        along("shelf", "s", x0 + 1.2, x1 - 1.2, 0.02, 0.7);
        put("labtable", cx + 2.4, cz + 1.2, 1);
        scatter("papers", 3);
        break;
      }
      case "gym": {
        put("stage", x1 - 1.35, cz, 1, {}); // 東は出口があるので置けない → 下で南北に分ける
        put("hoop", cx, z0 + 0.3, 0, { force: 1 });
        put("hoop", cx, z1 - 0.3, 2, { force: 1 });
        put("vault", x0 + 5, z0 + 6, 0);
        put("vault", x0 + 12.5, z0 + 13, 1);
        put("mats", x0 + 9.4, z0 + 9.4, 0);
        put("mats", x0 + 3, z0 + 11.4, 1);
        put("mats", x0 + 14, z0 + 5.2, 1);
        put("balls", x0 + 6.4, z0 + 15.6, 0);
        put("balls", x1 - 1.2, z0 + 3.6, 1);
        put("vault", x0 + 15.6, z0 + 17, 0);
        for (let i = 0; i < 4; i++) put("locker", x0 + 8 + (i % 2) * 1.22, z0 + 4.2 + Math.floor(i / 2) * 11, 0);
        break;
      }
      case "nurse": {
        for (let i = 0; i < 3; i++) {
          const x = x1 - 1.1 - i * 2.3;
          put("bed", x, z1 - 1.2, 0);
          if (i < 2) put("curtain", x - 1.12, z1 - 1.2, 0);
        }
        put("tdesk", x0 + 2, z0 + 3.4, 1);
        along("cabinet", "w", z0 + 4.6, z1 - 2.4, 0.02, 1);
        put("sofa", cx + 1, z0 + 2.4, 0);
        scatter("papers", 2);
        break;
      }
      case "office": {
        put("tdesk", cx, cz + 1.6, 0);
        put("sofa", cx - 1.4, cz - 1, 1);
        put("sofa", cx + 1.6, cz - 1, 3);
        along("cabinet", "s", x0 + 0.4, x1 - 0.4, 0.02, 0.8);
        put("plant", x1 - 0.5, z0 + 0.5, 0);
        for (let i = 0; i < 4; i++) put("poster", x0 + 1.6 + i * 1.4, z0 + 0.02, 0, { force: 1 });
        scatter("papers", 2);
        break;
      }
      case "entrance": {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) put("shoerack", x0 + 2.5 + i * 2.95, z0 + 2.2 + j * 2.4, 0);
        put("plant", x1 - 0.5, z1 - 0.5, 0);
        scatter("papers", 2);
        break;
      }
      case "ward": {
        for (let i = 0; i < 2; i++) for (const s of [0, 1]) {
          const x = x0 + 1.3 + i * (x1 - x0 - 2.6);
          const z = s ? z1 - 2.6 : z0 + 1.2;
          if (put("bed", x, z, s ? 2 : 0, { a: jit(0.1) })) {
            put("iv", x + (i ? -0.8 : 0.8), z + jit(0.6), 0);
            put("curtain", x + (i ? -1.5 : 1.5), z, 0);
          }
        }
        put("cart", cx + jit(0.8), cz + jit(0.8), 0, { a: jit(0.6) });
        if (rng() < 0.6) put("wheelchair", cx + jit(1.6), z0 + 1.4, 0, { a: jit(1) });
        scatter("papers", 2);
        break;
      }
      case "isolate": {
        put("bed", x0 + 2.4, z0 + 2.2, 0);
        put("bed", cx, z0 + 2.2, 0);
        put("curtain", (x0 + 2.4 + cx) / 2, z0 + 2.2, 0);
        put("stretcher", x1 - 3.2, z0 + 3.4, 1, { a: 0.3 });
        put("wheelchair", cx + 1, z1 - 2.2, 0, { a: 0.8 });
        along("cabinet", "w", z0 + 4.2, z1 - 1.4, 0.02, 1);
        break;
      }
      case "bath": {
        put("tub", x0 + 0.75, z0 + 1.9, 0);
        put("tub", x0 + 0.75, z0 + 4.6, 0);
        put("sinks", x1 - 0.4, z0 + 3.6, 1);
        break;
      }
      case "dining": {
        for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
          const x = x0 + 3.6 + i * 3.8, z = z0 + 2.4 + j * 3.4;
          if (put("table", x, z, 0, { a: jit(0.16) })) for (const s of [-0.5, 0.5]) for (const k of [-0.7, 0.7]) if (rng() < 0.7) put("stool", x + s, z + k, 0, { a: jit(1) });
        }
        along("cabinet", "s", x0 + 4.6, x1 - 0.6, 0.02, 0.7);
        put("wheelchair", x1 - 1, cz, 0, { a: 2 });
        scatter("papers", 2);
        break;
      }
      case "station": {
        put("counter", x0 + 4.2, z0 + 2.2, 0);
        put("counter", x1 - 4.2, z0 + 2.2, 0);
        for (let i = 0; i < 3; i++) put("tdesk", x0 + 3.4 + i * 3.4, cz + 1.1, 0);
        along("cabinet", "e", z0 + 2.6, z1 - 0.6, 0.02, 0.8);
        scatter("papers", 4);
        break;
      }
      case "exam":
      case "er": {
        const n = Math.floor((x1 - x0 - 2) / 3.6);
        for (let i = 0; i < n; i++) {
          const x = x0 + 2.4 + i * 3.6;
          put("stretcher", x, cz - 0.6 + jit(0.6), 0, { a: jit(0.2) });
          if (i % 2 === 0) put("curtain", x + 1.4, cz - 0.6, 0);
          put("iv", x + 0.7, cz - 1.2, 0);
          put("cart", x + jit(0.6), cz + 2.1, 0, { a: jit(0.5) });
        }
        along("cabinet", "n", x0 + 0.4, x1 - 0.4, 0.02, 0.5);
        scatter("papers", 2);
        break;
      }
      case "pharmacy": {
        for (let i = 0; i < 3; i++) put("shelf", x0 + 2.6 + i * 4, cz + 0.7, 0);
        for (let i = 0; i < 2; i++) put("shelf", x0 + 6.4 + i * 4, cz - 1.1, 2);
        for (let i = 0; i < 4; i++) put("carton", x0 + 1.5 + rng() * 10, z0 + 1 + rng() * 3.6, 0, { a: jit(0.6) });
        scatter("papers", 2);
        break;
      }
      case "surgery": {
        put("optable", cx, cz, 1);
        put("oplamp", cx, cz, 0, { force: 1 });
        put("cart", cx + 1.9, cz + 0.8, 0, { a: 0.3 });
        put("cart", cx - 1.9, cz - 0.9, 1, { a: -0.2 });
        put("iv", cx - 1.4, cz + 0.6, 0);
        put("stretcher", x0 + 2.4, cz + 2.8, 1, { a: 0.1 });
        along("cabinet", "e", z0 + 4.4, z1 - 0.6, 0.02, 0.8);
        along("cabinet", "s", x0 + 3, x1 - 3, 0.02, 0.6);
        break;
      }
      case "xray": {
        put("xray", cx, cz + 0.4, 0);
        put("curtain", cx - 2.6, cz + 0.6, 0);
        put("curtain", cx - 2.6, cz - 1.6, 0);
        put("tdesk", x0 + 2, z1 - 2.6, 0);
        along("cabinet", "e", z0 + 1, z1 - 4, 0.02, 0.6);
        scatter("papers", 3);
        break;
      }
      case "morgue": {
        along("morgue", "n", x0 + 1.6, x1 - 1.2, 0.04, 1);
        put("stretcher", x0 + 4.6, cz + 0.8, 1, { a: 0.08 });
        put("stretcher", x0 + 8.2, cz + 1.4, 0, { a: -0.12 });
        put("stretcher", x0 + 10.6, cz - 0.4, 1, { a: 0.1 });
        put("altar", cx, z1 - 0.5, 2);
        break;
      }
      case "clinic": {
        put("tdesk", x0 + 2, cz + 0.6, 1);
        put("stool", x0 + 3, cz + 0.4, 0);
        put("bed", x1 - 1, cz + 0.4, 0);
        put("curtain", x1 - 2, cz + 0.4, 0);
        along("cabinet", "n", x0 + 3.6, x1 - 2.8, 0.02, 1);
        put("poster", cx - 1, z1 - 0.02, 2, { force: 1 });
        scatter("papers", 2);
        break;
      }
      case "lobby": {
        put("counter", x0 + 3.4, z0 + 3.4, 1);
        put("counter", x1 - 3.4, z0 + 3.6, 1);
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
          put("sofa", x0 + 7.2 + i * 7, z0 + 2.6 + j * 1.9, j ? 2 : 0);
          put("sofa", x0 + 9.2 + i * 7 - (i ? 4 : 0), z0 + 2.6 + j * 1.9, j ? 2 : 0);
        }
        put("plant", x0 + 0.5, z1 - 0.5, 0);
        put("plant", x1 - 0.5, z0 + 0.5, 0);
        put("wheelchair", cx + 3.4, z1 - 1.6, 0, { a: 1 });
        scatter("papers", 3);
        break;
      }
      case "records": {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) put("shelf", x0 + 2.9 + i * 2.7, z0 + 2.4 + j * 2.6, 1);
        scatter("papers", 5);
        break;
      }
      case "av": {
        put("board", x0 + 0.05, cz, 3, { force: 1 });
        put("tdesk", x0 + 1.9, cz + 1.4, 1);
        put("cart", x0 + 6.4, cz, 0);
        for (let i = 0; i < 5; i++) for (const k of [-2.5, 0.2, 2.7]) if (rng() < 0.85) put("bench", x0 + 4.4 + i * 1.95, cz + k, 1);
        along("cabinet", "e", z0 + 1, z1 - 2.4, 0.02, 0.7);
        scatter("papers", 3);
        break;
      }
      case "pool": {
        put("pool", x0 + 5.9, cz, 0);
        put("bench", x0 + 4.6, z1 - 0.4, 2);
        put("bench", x0 + 6.8, z1 - 0.4, 2);
        put("balls", x0 + 4.2, z0 + 0.6, 0);
        break;
      }
      case "workshop": {
        for (let i = 0; i < 3; i++) if (put("labtable", x0 + 2.8 + i * 3.4, z0 + 2.4, 0)) put("stool", x0 + 2.6 + i * 3.4, z0 + 3.4, 0, { a: jit(1) });
        put("labtable", x0 + 2.8, z1 - 2, 0);
        along("shelf", "n", x0 + 0.6, x1 - 3, 0.02, 0.7);
        for (let i = 0; i < 4; i++) put("carton", x1 - 1 - rng() * 2, z1 - 1.2 - rng() * 3, 0, { a: jit(0.6) });
        scatter("papers", 2);
        break;
      }
      case "kitchen": {
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) put("labtable", x0 + 3 + i * 3.8, z0 + 2.6 + j * 2.7, 0);
        for (let i = 0; i < 4; i++) put("kettle", x0 + 1.6 + i * 1.5, z1 - 0.7, 0);
        along("cabinet", "e", z0 + 2, z1 - 1, 0.02, 0.8);
        break;
      }
      case "rehab": {
        for (const k of [0, 1]) put("bars", x0 + 4 + k * 4.4, z0 + 2.6, 0);
        put("mats", x0 + 4, cz + 0.6, 0);
        put("mats", x0 + 7.4, cz + 0.8, 0);
        put("bed", x1 - 3, z1 - 1.4, 1);
        put("bed", x0 + 3.4, z1 - 1.3, 1);
        put("wheelchair", x0 + 6.6, z1 - 2, 0, { a: 0.7 });
        put("wheelchair", x0 + 10.6, z0 + 5.6, 0, { a: -0.9 });
        along("cabinet", "n", x0 + 9.6, x1 - 1, 0.02, 0.7);
        break;
      }
      case "boiler": {
        for (const [x, z] of [[3.6, 3.2], [8, 3.4], [11.8, 4.4], [4, 7.4]]) put("boiler", x0 + x, z0 + z, 0);
        put("pipes", x0 + 8.4, z0 + 6.6, 0);
        put("pipes", x0 + 12.4, z0 + 7.4, 1);
        for (let i = 0; i < 4; i++) put("carton", x0 + 1 + rng() * 11, z0 + 1 + rng() * 8, 0, { a: jit(0.6) });
        break;
      }
      case "chapel": {
        for (let i = 0; i < 5; i++) for (const k of [-1.75, 1.65]) put("pew", x0 + 5.4 + i * 1.75, cz + k + 0.2, 1);
        put("altar", x0 + 1.3, cz, 3);
        put("bust", x0 + 0.5, z0 + 0.5, 0);
        put("bust", x0 + 0.5, z1 - 0.5, 0);
        scatter("papers", 3);
        break;
      }
      case "hall": {
        // 廊下: 両がわのどちらかに寄せて置く（通れる幅を必ず残す）
        const list = id === "school" ? ["locker", "locker", "bench", "carton", "desk"] : ["stretcher", "wheelchair", "cart", "bench", "cabinet"];
        for (const [a, b, c, d] of r.rects) {
          const horiz = c - a > d - b;
          const len = horiz ? c - a : d - b;
          for (let s = 3.2; s < len - 3; s += 3.4 + rng() * 3.2) {
            const t = list[Math.floor(rng() * list.length)];
            const p = PROPS[t];
            const lengthy = p.d > p.w; // 長いほうを壁にそわせる
            const deep = Math.min(p.w, p.d);
            const near = rng() < 0.5;
            const q = horiz ? (lengthy ? 1 : near ? 0 : 2) : lengthy ? 0 : near ? 3 : 1;
            const off = WALL_T / 2 + 0.03 + deep / 2;
            const x = horiz ? a + s : near ? a + off : c - off;
            const z = horiz ? (near ? b + off : d - off) : b + s;
            // 廊下は部屋の四角が1つではないので、自分で範囲を見る
            const w = q % 2 ? p.d : p.w, dd = q % 2 ? p.w : p.d;
            const box = [x - w / 2, z - dd / 2, x + w / 2, z + dd / 2];
            if (clear.some(k => hit(box, k)) || placed.some(k => hit(box, k))) continue;
            // 交わるところ（ほかの廊下の口）をふさがない
            if (r.rects.some(o => o[0] !== a || o[1] !== b || o[2] !== c || o[3] !== d ? hit([box[0] - 0.4, box[1] - 0.4, box[2] + 0.4, box[3] + 0.4], o) : false)) continue;
            put(t, x, z, q, { force: 1, a: p.solid && t !== "locker" && t !== "cabinet" && t !== "bench" ? jit(0.12) : 0 });
          }
          for (let i = 0; i < len / 7; i++) {
            const s = 2 + rng() * (len - 4);
            put(rng() < 0.6 ? "papers" : "debris", horiz ? a + s : a + 0.8 + rng() * 1.4, horiz ? b + 0.8 + rng() * 1.4 : b + s, 0, { force: 1, a: rng() * 6 });
          }
        }
        break;
      }
      default:
    }
  }
  const rng = rngOf(def.seed * 7919);
  for (const r of regions) if (r.i && r.kind !== PORCH) furnish(r, rng);

  // ── 当たり判定・見通し ──
  const blocked = (x, z, rad = BODY_R, gateOpen = false) => {
    const bx = Math.floor(x / 2), bz = Math.floor(z / 2);
    if (bx < 0 || bz < 0 || bx >= BW || bz >= BH) return true;
    if (!at(Math.floor(x), Math.floor(z))) return true;
    for (const s of buckets[bz * BW + bx]) {
      if (s.gate !== undefined && gateOpen) continue;
      const dx = x - Math.max(s.x0, Math.min(x, s.x1));
      const dz = z - Math.max(s.z0, Math.min(z, s.z1));
      if (dx * dx + dz * dz < rad * rad) return true;
    }
    return false;
  };

  /** ぶつかりながら動く（壁にそってすべる）。行った先を返す */
  const slide = (x, z, dx, dz, rad = BODY_R, gateOpen = false) => {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let i = 0; i < n; i++) {
      x += dx / n;
      z += dz / n;
      for (let k = 0; k < 3; k++) {
        const bx = Math.floor(x / 2), bz = Math.floor(z / 2);
        if (bx < 0 || bz < 0 || bx >= BW || bz >= BH) break;
        let worst = null;
        let pen = 0;
        for (const s of buckets[bz * BW + bx]) {
          if (s.gate !== undefined && gateOpen) continue;
          const qx = Math.max(s.x0, Math.min(x, s.x1));
          const qz = Math.max(s.z0, Math.min(z, s.z1));
          const ex = x - qx, ez = z - qz;
          const d = Math.hypot(ex, ez);
          if (d >= rad) continue;
          if (rad - d > pen) {
            pen = rad - d;
            if (d > 1e-6) worst = [ex / d, ez / d];
            else {
              // 中に入ってしまった: いちばん近い辺へ出す
              const L = x - s.x0, R = s.x1 - x, U = z - s.z0, D = s.z1 - z;
              const m = Math.min(L, R, U, D);
              worst = m === L ? [-1, 0] : m === R ? [1, 0] : m === U ? [0, -1] : [0, 1];
              pen = m + rad;
            }
          }
        }
        if (!worst) break;
        x += worst[0] * pen;
        z += worst[1] * pen;
      }
    }
    return [x, z];
  };

  // 見通し: 0.2m の目で、見通しをさえぎるものを塗っておく
  const SR = 5; // 1m に5目
  const SW = W * SR, SH = H * SR;
  const seeBlock = new Uint8Array(SW * SH); // 1=壁・家具 2=出口の扉
  for (const s of solids) {
    if (!s.see) continue;
    const v = s.gate !== undefined ? 2 : 1;
    for (let z = Math.max(0, Math.floor(s.z0 * SR)); z < Math.min(SH, Math.ceil(s.z1 * SR)); z++)
      for (let x = Math.max(0, Math.floor(s.x0 * SR)); x < Math.min(SW, Math.ceil(s.x1 * SR)); x++) {
        const k = z * SW + x;
        if (seeBlock[k] !== 1) seeBlock[k] = v;
      }
  }
  const sees = (ax, az, bx, bz, gateOpen = false) => {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(d * SR * 1.4));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const v = seeBlock[Math.floor((az + (bz - az) * t) * SR) * SW + Math.floor((ax + (bx - ax) * t) * SR)];
      if (v === 1 || (v === 2 && !gateOpen)) return false;
    }
    return true;
  };
  /** まっすぐ歩けるか（体の幅つき） */
  const walkable = (ax, az, bx, bz, gateOpen = false, rad = BODY_R + 0.02) => {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(d / 0.2));
    for (let i = 1; i <= n; i++) if (blocked(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, rad, gateOpen)) return false;
    return true;
  };

  // ── 道さがし（0.25m の目） ──
  const NR = 4;
  const NW = W * NR, NH = H * NR;
  const free = new Uint8Array(NW * NH); // 1=歩ける 2=出口があいたときだけ歩ける
  for (let z = 0; z < NH; z++) for (let x = 0; x < NW; x++) {
    const wx = (x + 0.5) / NR, wz = (z + 0.5) / NR;
    if (!blocked(wx, wz, BODY_R + 0.06)) free[z * NW + x] = regionAt(wx, wz).kind === PORCH ? 2 : 1;
    else if (!blocked(wx, wz, BODY_R + 0.06, true)) free[z * NW + x] = 2;
  }
  const nodeOf = (x, z) => {
    const nx = Math.floor(x * NR), nz = Math.floor(z * NR);
    if (nx >= 0 && nz >= 0 && nx < NW && nz < NH && free[nz * NW + nx]) return nz * NW + nx;
    for (let r = 1; r < 8; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const X = nx + dx, Z = nz + dz;
      if (X >= 0 && Z >= 0 && X < NW && Z < NH && free[Z * NW + X]) return Z * NW + X;
    }
    return -1;
  };
  const STEP = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]];
  /** (x,z) からの歩く距離の表（1m=20。65535=行けない） */
  const field = (x, z, gateOpen = false) => {
    const dist = new Uint16Array(NW * NH).fill(65535);
    const st = nodeOf(x, z);
    if (st < 0) return dist;
    const B = Array.from({ length: 8 }, () => []);
    dist[st] = 0;
    B[0].push(st);
    let left = 1;
    for (let c = 0; left > 0; c++) {
      const b = B[c & 7];
      for (let i = 0; i < b.length; i++) {
        const n = b[i];
        if (dist[n] !== c) continue;
        const nx = n % NW, nz = (n / NW) | 0;
        for (const [dx, dz, w] of STEP) {
          const X = nx + dx, Z = nz + dz;
          if (X < 0 || Z < 0 || X >= NW || Z >= NH) continue;
          const k = Z * NW + X;
          const f = free[k];
          if (!f || (f === 2 && !gateOpen)) continue;
          if (dx && dz && (!free[nz * NW + X] || !free[Z * NW + nx])) continue;
          if (c + w < dist[k]) {
            dist[k] = c + w;
            B[(c + w) & 7].push(k);
            left++;
          }
        }
      }
      left -= b.length;
      b.length = 0;
    }
    return dist;
  };
  const distAt = (f, x, z) => {
    const n = nodeOf(x, z);
    return n < 0 ? Infinity : f[n] === 65535 ? Infinity : f[n] / 20;
  };
  /** 表をくだって、次に向かう点（まっすぐ歩けるいちばん先） */
  const nextPoint = (f, x, z, gateOpen = false) => {
    let n = nodeOf(x, z);
    if (n < 0) return null;
    let best = null;
    for (let i = 0; i < 22 && f[n] > 0; i++) {
      const nx = n % NW, nz = (n / NW) | 0;
      let m = -1, mv = f[n];
      for (const [dx, dz] of STEP) {
        const X = nx + dx, Z = nz + dz;
        if (X < 0 || Z < 0 || X >= NW || Z >= NH) continue;
        const k = Z * NW + X;
        if (dx && dz && (!free[nz * NW + X] || !free[Z * NW + nx])) continue;
        if (f[k] < mv) {
          mv = f[k];
          m = k;
        }
      }
      if (m < 0) break;
      n = m;
      const px = ((n % NW) + 0.5) / NR, pz = (((n / NW) | 0) + 0.5) / NR;
      if (i < 2 || (i % 3 === 0 && walkable(x, z, px, pz, gateOpen))) best = [px, pz];
      else if (i >= 2 && i % 3 === 0) break;
    }
    return best;
  };

  // 目をさます場所・はじめの場所の候補（明かりの立つ場所へ歩いて行けるところだけ）
  const main = field(lamps[0].px, lamps[0].pz);
  const spots = [];
  for (let z = 1; z < H; z++) for (let x = 1; x < W; x++) {
    const wx = x + 0.5, wz = z + 0.5;
    if (blocked(wx, wz, 0.5) || regionAt(wx, wz).kind === PORCH) continue;
    if (distAt(main, wx, wz) < Infinity) spots.push([wx, wz]);
  }

  return {
    id, name: def.name, W, H, wallH: def.wallH, regions, reg, at, regionAt, doors, exits, segs, lintels, walls, lamps, props, solids, gates, spots,
    blocked, slide, sees, walkable, field, distAt, nextPoint, nodeOf, free, NW, NH, NR,
  };
}

/** その人が出口を通りぬけたか */
export function passedExit(map, x, z) {
  return map.exits.find(e => (e.axis === "h" ? Math.abs(x - e.c) < e.w / 2 + 2 && (z - e.line) * e.out > 0.9 : Math.abs(z - e.c) < e.w / 2 + 2 && (x - e.line) * e.out > 0.9)) || null;
}
