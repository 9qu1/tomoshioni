// 灯し鬼：地図のデータから、建物と家具の形を作る
import * as THREE from "./three.js?v=3f14a01";
import { Geo, hex } from "./geo.js?v=3f14a01";
import { WALL_T, rngOf } from "../shared/maps.js?v=3f14a01";

const T2 = WALL_T / 2;
// 部屋の種類ごとの床
const FLOOR = { class: "wood", gym: "wood", music: "wood", library: "wood", office: "wood", art: "wood", storage: "wood", av: "wood", workshop: "wood", chapel: "wood", pool: "tile", kitchen: "tile", toilet: "tile", bath: "tile", surgery: "tile", morgue: "tile", yard: "ground", porch: "ground" };
const TILED = new Set(["toilet", "bath", "surgery", "morgue", "pool", "kitchen"]);
const FLOOR_SIZE = { floor: 2.4, wood: 2.2, tile: 1.6, ground: 3.2 };

/** active: この試合で使う明かりの番号。返り値: { geos: {材料名: Geo}, windows, signs, lampNodes, gates } */
export function buildWorld(map, active) {
  const school = map.id === "school";
  const G = {};
  const g = k => (G[k] ||= new Geo());
  const rng = rngOf(map.W * 31 + map.H + (school ? 1 : 2));
  const windows = [];
  const signs = []; // { text, x, y, z, a, w, h, kind }
  const WHITE = [1, 1, 1];
  const SHADE = { wall: school ? hex("#cfc8b8") : hex("#c3cdc6"), dim: hex("#8d8d88") };

  // ── 床と天井 ──
  for (const r of map.regions) {
    if (!r.i) continue;
    const fk = FLOOR[r.kind] || "floor";
    const s = FLOOR_SIZE[fk];
    for (const [x0, z0, x1, z1] of r.rects) {
      g(fk).at(0, 0, 0).quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], [x0 / s, -z1 / s, x1 / s, -z0 / s], r.kind === "gym" ? hex("#d9c3a0") : WHITE);
      if (!r.open) {
        if (r.kind === "gym") {
          g("prop").at(0, 0, 0).quad([x0, r.h, z0], [x1, r.h, z0], [x1, r.h, z1], [x0, r.h, z1], [0, -1, 0], [0, 0, 6, 6], hex("#4b4d50"));
          for (let x = x0 + 2.4; x < x1; x += 3.6) g("prop").at(0, 0, 0).box(x, r.h - 0.42, (z0 + z1) / 2, 0.16, 0.4, z1 - z0, "#3a3c40");
        } else g("ceil").at(0, 0, 0).quad([x0, r.h, z0], [x1, r.h, z0], [x1, r.h, z1], [x0, r.h, z1], [0, -1, 0], [x0 / 1.8, z0 / 1.8, x1 / 1.8, z1 / 1.8], WHITE);
      }
    }
  }
  // 外の地面のひろがり（出口の向こうは闇）
  for (const r of map.regions) {
    if (r.kind !== "porch") continue;
    const [x0, z0, x1, z1] = r.rect;
    const ex = map.exits.find(e => (e.axis === "h" ? e.c > x0 && e.c < x1 && e.line === z0 : e.c > z0 && e.c < z1 && e.line === x0));
    const gg = g("ground").at(0, -0.02, 0);
    const a = ex.axis === "h" ? [x0 - 14, z0, x1 + 14, z1 + 14] : [x0, z0 - 14, x1 + 14, z1 + 14];
    gg.quad([a[0], 0, a[3]], [a[2], 0, a[3]], [a[2], 0, a[1]], [a[0], 0, a[1]], [0, 1, 0], [a[0] / 3.2, -a[3] / 3.2, a[2] / 3.2, -a[1] / 3.2], hex("#9a9a94"));
  }

  // ── 壁 ──
  const P = (axis, line, n, off, y) => (axis === "v" ? [line + off, y, n] : [n, y, line + off]);
  /** 壁の片面。side=-1 は a 側・+1 は b 側 */
  const face = (w, side, s, e, y0, y1, mat, size, col) => {
    const off = side * T2;
    const n = w.axis === "v" ? [side, 0, 0] : [0, 0, side];
    // 外から見て左→右になる順
    const flip = w.axis === "v" ? side > 0 : side < 0;
    const [l, r] = flip ? [e, s] : [s, e];
    const u0 = (flip ? -e : s) / size, u1 = (flip ? -s : e) / size;
    const shift = w.axis === "v" ? w.line * 0.37 : w.line * 0.21;
    g(mat).at(0, 0, 0).quad(P(w.axis, w.line, l, off, y0), P(w.axis, w.line, r, off, y0), P(w.axis, w.line, r, off, y1), P(w.axis, w.line, l, off, y1), n, [u0 + shift, y0 / size, u1 + shift, y1 / size], col);
  };
  const bandOf = r => (TILED.has(r.kind) ? ["tile", 1.6, 1.6] : r.open ? null : r.kind === "gym" ? ["wains", 2.2, 1.4] : school ? ["wains", 1.02, 1.4] : ["wallband", 1.1, 2.4]);
  const strip = (w, side, s, e, y0, y1) => {
    const r = map.regions[side < 0 ? w.a : w.b];
    if (!r.i || r.kind === "porch") {
      // 外がわの壁
      if (r.kind === "porch") face(w, side, s, e, y0, Math.min(y1, 4), "wall", 2.6, SHADE.dim);
      return;
    }
    const top = Math.min(y1, r.open ? 3.5 : r.h);
    const band = bandOf(r);
    if (!band) return face(w, side, s, e, y0, top, "wall", 2.6, SHADE.dim);
    const [mat, bh, size] = band;
    if (y0 < bh) {
      face(w, side, s, e, y0, Math.min(bh, top), mat === "wallband" ? "wall" : mat, size, mat === "wallband" ? hex("#5f7f74") : WHITE);
      // 見切りの棒
      const len = e - s;
      if (len > 0.2) {
        const m = (s + e) / 2;
        const off = side * (T2 + 0.015);
        const c = school ? "#4a3324" : "#78827c";
        const bx = g("prop").at(0, 0, 0);
        if (w.axis === "v") bx.box(w.line + off, bh - 0.03, m, 0.04, 0.06, len, c);
        else bx.box(m, bh - 0.03, w.line + off, len, 0.06, 0.04, c);
        if (w.axis === "v") bx.box(w.line + off, 0, m, 0.03, 0.1, len, "#2b2420", { skip: "u" });
        else bx.box(m, 0, w.line + off, len, 0.1, 0.03, "#2b2420", { skip: "u" });
      }
    }
    if (top > bh) face(w, side, s, e, Math.max(y0, bh), top, TILED.has(r.kind) ? "tile" : "wall", TILED.has(r.kind) ? 1.6 : 2.6, TILED.has(r.kind) ? WHITE : SHADE.wall);
  };
  for (const w of map.segs) {
    if (w.e - w.s < 0.02) continue;
    strip(w, -1, w.s, w.e, 0, w.h);
    strip(w, 1, w.s, w.e, 0, w.h);
    // 切り口
    for (const [n, dir] of [[w.s, -1], [w.e, 1]]) {
      const nrm = w.axis === "v" ? [0, 0, dir] : [dir, 0, 0];
      const A = w.axis === "v" ? (dir > 0 ? [-T2, T2] : [T2, -T2]) : dir > 0 ? [T2, -T2] : [-T2, T2];
      g("wall").at(0, 0, 0).quad(P(w.axis, w.line, n, A[0], 0), P(w.axis, w.line, n, A[1], 0), P(w.axis, w.line, n, A[1], Math.min(w.h, 3.5)), P(w.axis, w.line, n, A[0], Math.min(w.h, 3.5)), nrm, [0, 0, 0.1, 1.3], SHADE.dim);
    }
  }
  for (const w of map.lintels) {
    strip(w, -1, w.s, w.e, w.y0, w.h);
    strip(w, 1, w.s, w.e, w.y0, w.h);
    const c = (w.s + w.e) / 2, len = w.e - w.s;
    const bx = g("prop").at(0, 0, 0);
    if (w.axis === "v") bx.box(w.line, w.y0 - 0.02, c, WALL_T, 0.04, len, w.hole ? "#6d675e" : "#3b2c22");
    else bx.box(c, w.y0 - 0.02, w.line, len, 0.04, WALL_T, w.hole ? "#6d675e" : "#3b2c22");
  }

  // ── 扉まわり ──
  const frame = school ? "#4b3526" : "#6f7a76";
  for (const d of map.doors) {
    const v = d.axis === "v";
    const b = g("prop").at(0, 0, 0);
    const bx = (n, y, off, ln, h, dp, c, o) => (v ? b.box(d.line + off, y, n, dp, h, ln, c, o) : b.box(n, y, d.line + off, ln, h, dp, c, o));
    if (d.hole) {
      // くずれた壁の穴: がれき
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
        const y = i * 0.34;
        bx(d.c + s * (d.w / 2 + 0.02 - rng() * 0.14), y, (rng() - 0.5) * 0.05, 0.16 + rng() * 0.16, 0.2 + rng() * 0.16, WALL_T + 0.02, i % 2 ? "#7b5a48" : "#8c877c");
      }
      for (let i = 0; i < 5; i++) bx(d.c + (rng() - 0.5) * d.w, d.h - 0.02 - rng() * 0.16, 0, 0.12 + rng() * 0.2, 0.2, WALL_T + 0.02, "#857f74");
      for (let i = 0; i < 9; i++) bx(d.c + (rng() - 0.5) * (d.w + 0.6), 0, (rng() - 0.5) * 1.4, 0.08 + rng() * 0.14, 0.05 + rng() * 0.07, 0.08 + rng() * 0.14, rng() < 0.5 ? "#7b5a48" : "#8c877c");
      continue;
    }
    for (const s of [-1, 1]) bx(d.c + s * (d.w / 2 + 0.03), 0, 0, 0.09, d.h + 0.06, WALL_T + 0.06, frame, { skip: "u" });
    bx(d.c, d.h, 0, d.w + 0.15, 0.08, WALL_T + 0.06, frame);
    if (d.w > 3.4) continue;
    // あいたままの引き戸（壁にそって）
    const a = v ? map.at(Math.floor(d.line - 0.5), Math.floor(d.c)) : map.at(Math.floor(d.c), Math.floor(d.line - 0.5));
    const inSide = map.regions[a].kind === "hall" ? 1 : -1;
    const dir = rng() < 0.5 ? -1 : 1;
    const pw = Math.min(d.w, 1.2) * 0.98;
    const c = d.c + dir * (d.w / 2 + pw / 2 - 0.16);
    const off = inSide * (T2 + 0.06);
    const wood = school ? "#6a4b34" : "#8e9a94";
    bx(c, 0.02, off, pw, 0.95, 0.04, wood);
    bx(c, 1.75, off, pw, d.h - 1.8, 0.04, wood);
    for (const s of [-1, 1]) bx(c + s * (pw / 2 - 0.05), 0.97, off, 0.1, 0.78, 0.04, wood);
    bx(c, 0.97, off, pw - 0.2, 0.78, 0.012, "#59666b");
  }
  // 教室の札: 廊下に突き出す
  for (const d of map.doors) {
    if (d.hole) continue;
    const v = d.axis === "v";
    const A = v ? map.at(d.line - 1, Math.floor(d.c)) : map.at(Math.floor(d.c), d.line - 1);
    const B = v ? map.at(d.line, Math.floor(d.c)) : map.at(Math.floor(d.c), d.line);
    const ra = map.regions[A], rb = map.regions[B];
    const hallSide = ra.kind === "hall" ? -1 : rb.kind === "hall" ? 1 : 0;
    if (!hallSide) continue;
    const name = (hallSide < 0 ? rb : ra).name;
    const off = hallSide * (T2 + 0.36);
    const n = d.c + Math.min(d.w, 3) / 2 + 0.12;
    signs.push({ text: name, x: v ? d.line + off : n, y: 2.28, z: v ? n : d.line + off, a: v ? 0 : Math.PI / 2, w: Math.max(0.56, 0.15 * name.length + 0.1), h: 0.2 });
  }

  // ── 窓（外か中庭に向いた壁）。見通しはきかない曇りガラス ──
  const busy = [...map.doors, ...map.exits].map(d => ({ axis: d.axis, line: d.line, s: d.c - d.w / 2 - 0.5, e: d.c + d.w / 2 + 0.5 }));
  for (const l of map.lamps) {
    const v = Math.abs(l.fx) > 0.5;
    const line = Math.round(v ? l.x - l.fx * T2 : l.z - l.fz * T2);
    busy.push({ axis: v ? "v" : "h", line, s: (v ? l.z : l.x) - 1.1, e: (v ? l.z : l.x) + 1.1 });
  }
  for (const w of map.walls) {
    const ra = map.regions[w.a], rb = map.regions[w.b];
    for (const [r, o, side] of [[ra, rb, -1], [rb, ra, 1]]) {
      if (!r.i || r.open || !(o.kind === "void" || o.kind === "yard")) continue;
      if (["storage", "morgue", "xray", "surgery", "toilet", "bath", "library", "records", "pharmacy", "kitchen", "boiler"].includes(r.kind)) continue;
      const step = r.kind === "gym" ? 3.4 : 2.5;
      const y = r.kind === "gym" ? 3 : 1.12, wh = r.kind === "gym" ? 1.5 : 1.15, ww = 1.7;
      for (let c = w.s + 1.4; c < w.e - 1.2; c += step) {
        if (busy.some(b => b.axis === w.axis && b.line === w.line && c + ww / 2 > b.s && c - ww / 2 < b.e)) continue;
        if (rng() < 0.12) continue;
        const v = w.axis === "v";
        const off = side * (T2 + 0.012);
        const b = g("prop").at(0, 0, 0);
        const bx = (n, yy, ex, ln, h, dp, col, opt) => (v ? b.box(w.line + off + side * ex, yy, n, dp, h, ln, col, opt) : b.box(n, yy, w.line + off + side * ex, ln, h, dp, col, opt));
        const broken = rng() < 0.2;
        bx(c, y, 0, ww, wh, 0.02, broken ? hex("#05070b") : [0.022, 0.034, 0.052], { glow: true });
        for (const [n, yy, ln, h] of [[c, y - 0.06, ww + 0.16, 0.08], [c, y + wh - 0.02, ww + 0.16, 0.08], [c - ww / 2 - 0.03, y, 0.08, wh], [c + ww / 2 + 0.03, y, 0.08, wh], [c, y, 0.06, wh], [c, y + wh * 0.62, ww, 0.035]]) bx(n, yy, 0.02, ln, h, 0.05, school ? "#54463a" : "#7c8682");
        // 木の板でふさいだ窓
        if (!broken && rng() < 0.25) for (const k of [0.2, 0.55]) bx(c, y + wh * k, 0.05, ww + 0.2, 0.16, 0.03, "#5b4532");
        else if (!broken) windows.push({ x: v ? w.line + off : c, z: v ? c : w.line + off, nx: v ? side : 0, nz: v ? 0 : side, w: ww });
      }
    }
  }

  // ── 出口 ──
  const gates = map.exits.map(e => {
    const v = e.axis === "v";
    const b = g("prop").at(0, 0, 0);
    const bx = (n, y, off, ln, h, dp, c, o) => (v ? b.box(e.line + off, y, n, dp, h, ln, c, o) : b.box(n, y, e.line + off, ln, h, dp, c, o));
    for (const s of [-1, 1]) bx(e.c + s * (e.w / 2 + 0.05), 0, 0, 0.14, e.h + 0.1, WALL_T + 0.1, "#39423d");
    bx(e.c, e.h, 0, e.w + 0.24, 0.12, WALL_T + 0.1, "#39423d");
    const leaf = side => {
      const q = new Geo();
      const w = e.w / 2;
      const s = side;
      // 片方の扉（ちょうつがいを原点に）
      q.box((s * -w) / 2, 0.02, 0, w - 0.02, e.h - 0.04, 0.07, "#4f5d57");
      q.box((s * -w) / 2, 1.0, 0.045, w * 0.86, 0.07, 0.05, "#8a9590");
      q.box((s * -w) / 2, 1.0, -0.045, w * 0.86, 0.07, 0.05, "#8a9590");
      for (const z of [0.04, -0.04]) q.box((s * -w) / 2, 1.5, z, w * 0.5, 0.5, 0.01, "#1c2327");
      return q;
    };
    signs.push({ text: "出口", x: v ? e.line - e.out * (T2 + 0.07) : e.c, y: e.h + 0.34, z: v ? e.c : e.line - e.out * (T2 + 0.07), a: v ? (e.out > 0 ? -Math.PI / 2 : Math.PI / 2) : e.out > 0 ? Math.PI : 0, w: 0.9, h: 0.32, kind: "exit", exit: e.i, flat: true });
    return { e, leaves: [leaf(-1), leaf(1)] };
  });

  // ── 明かりの箱・管・灯具（光る管だけは別） ──
  const lampNodes = active.map(i => map.lamps[i]).map(l => {
    const a = Math.atan2(l.fx, l.fz);
    const b = g("prop").at(l.x, 0, l.z, a);
    b.box(0, 1.02, 0.09, 0.56, 0.78, 0.18, "#6f7770"); // 箱
    b.box(0, 1.06, 0.183, 0.48, 0.7, 0.01, "#23282a");
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) b.box(-0.13 + i * 0.13, 1.18 + j * 0.13, 0.195, 0.08, 0.08, 0.02, j % 2 ? "#2f3537" : "#8a8f88");
    b.box(0.42, 1.04, 0.2, 0.3, 0.74, 0.02, "#7c857e"); // あいたふた
    b.box(0, 1.84, 0.075, 0.3, 0.1, 0.02, "#b9932a");
    b.tube([0.05, 1.8, 0.06], [0.05, l.ly + 0.1, 0.06], 0.025, 0.025, "#5a605c");
    b.tube([0.05, l.ly + 0.1, 0.06], [0.05, l.ly + 0.1, 1.7], 0.02, 0.02, "#5a605c");
    for (const s of [-0.16, 0.12]) b.tube([s, 1.02, 0.12], [s * 1.6, 0.02, 0.2 + s], 0.012, 0.012, "#1b1d1f", { seg: 5 });
    b.box(0, l.ly + 0.06, 1.7, 1.34, 0.07, 0.3, "#9aa09a"); // 灯具
    b.box(0, l.ly + 0.005, 1.7, 1.34, 0.055, 0.05, "#aeb4ae");
    return { l, a };
  });

  // ── 家具 ──
  for (const p of map.props) prop(g("prop").at(p.x, 0, p.z, (-p.q * Math.PI) / 2 + p.a), p, signs, g);

  return { geos: G, windows, signs, lampNodes, gates };
}

// ── 家具の形（手前 = +z） ──
const WOOD = "#8a6a48", WOOD2 = "#6b4e35", STEEL = "#7d8583", DARK = "#2a2d2e", CLOTH = "#b9bdb2";
function prop(b, p, signs, g) {
  const v = p.v;
  const leg = (x, z, h, r = 0.018, c = STEEL) => b.tube([x, 0, z], [x, h, z], r, r, c, { seg: 5, cap: false });
  const legs = (w, d, h, r, c) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([i, j]) => leg((i * w) / 2, (j * d) / 2, h, r, c));
  switch (p.t) {
    case "desk": {
      b.box(0, 0.68, -0.2, 0.62, 0.035, 0.44, WOOD);
      b.box(0, 0.54, -0.2, 0.56, 0.13, 0.4, STEEL, { skip: "t" });
      legs(0.54, 0.36, 0.55, 0.015);
      [-0.38, -0.02].forEach(z => [-0.27, 0.27].forEach(x => leg(x, z, 0.55, 0.015)));
      if (v < 0.75) chair(b, 0, 0.28, v < 0.2 ? 0.4 : 0);
      break;
    }
    case "chairfall": {
      b.box(0, 0.16, 0, 0.36, 0.36, 0.03, WOOD);
      b.box(0, 0.0, 0.2, 0.36, 0.03, 0.34, WOOD2);
      for (const s of [-0.16, 0.16]) b.tube([s, 0.05, 0], [s, 0.4, -0.35], 0.014, 0.014, STEEL, { seg: 5 });
      break;
    }
    case "stool":
      if (v < 0.75) chair(b, 0, 0, 0);
      else {
        b.tube([0, 0.42, 0], [0, 0.46, 0], 0.17, 0.17, WOOD2, { seg: 12 });
        legs(0.2, 0.2, 0.42, 0.013);
      }
      break;
    case "tdesk":
      b.box(0, 0.72, 0, p.w, 0.05, p.d, "#7f8680");
      b.box(-p.w / 2 + 0.22, 0.04, 0, 0.4, 0.68, p.d - 0.08, "#676e6a");
      for (let i = 0; i < 3; i++) b.box(-p.w / 2 + 0.22, 0.12 + i * 0.2, p.d / 2 - 0.035, 0.34, 0.16, 0.012, "#828a85");
      b.box(p.w / 2 - 0.03, 0, 0, 0.04, 0.72, p.d - 0.08, "#676e6a");
      b.box(0.1, 0.2, -p.d / 2 + 0.03, p.w - 0.3, 0.5, 0.02, "#676e6a");
      b.box(0.25 - v * 0.3, 0.77, 0.02, 0.22, 0.05 + v * 0.1, 0.3, "#c7c0ac");
      if (v > 0.5) b.box(0.45, 0.77, -0.12, 0.32, 0.26, 0.24, "#2f3234");
      break;
    case "locker":
      b.box(0, 0.05, 0, p.w, p.h - 0.05, p.d, "#58645f");
      for (let i = 0; i < 3; i++) {
        const open = Math.floor(v * 9) === i;
        const x = -p.w / 2 + 0.2 + i * 0.4;
        if (open) {
          b.box(x, 0.1, p.d / 2 + 0.004, 0.36, p.h - 0.15, 0.006, "#0d0f10");
          b.box(x + 0.18, 0.1, p.d / 2 + 0.17, 0.02, p.h - 0.15, 0.34, "#66736d");
        } else {
          b.box(x, 0.1, p.d / 2 + 0.006, 0.37, p.h - 0.15, 0.012, i % 2 ? "#66736d" : "#606d67");
          for (let k = 0; k < 3; k++) b.box(x, p.h - 0.3 - k * 0.05, p.d / 2 + 0.014, 0.2, 0.015, 0.006, DARK);
          b.box(x + 0.13, 0.95, p.d / 2 + 0.02, 0.02, 0.1, 0.02, "#9aa39e");
        }
      }
      break;
    case "shoerack":
      b.box(0, 0, 0, p.w, p.h, p.d, "#6d5238");
      for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) for (const s of [1, -1]) {
        b.box(-p.w / 2 + 0.16 + i * 0.297, 0.1 + j * 0.31, s * (p.d / 2 + 0.002), 0.26, 0.26, 0.004, "#0f0b08");
        if ((i * 7 + j * 5 + Math.floor(v * 50)) % 4 === 0) b.box(-p.w / 2 + 0.16 + i * 0.297, 0.1 + j * 0.31, s * (p.d / 2 - 0.0), 0.16, 0.08, 0.05, "#b5afa2");
      }
      break;
    case "shelf":
      for (const s of [-1, 1]) b.box(s * (p.w / 2 - 0.02), 0, 0, 0.04, p.h, p.d, WOOD2);
      b.box(0, 0, 0, p.w - 0.04, p.h, 0.03, "#3d2d20");
      for (let j = 0; j <= 5; j++) b.box(0, j * 0.4, 0, p.w - 0.06, 0.035, p.d, WOOD2);
      for (const s of [1, -1]) for (let j = 0; j < 5; j++) {
        let x = -p.w / 2 + 0.06;
        let k = v * 17 + j * 3.1 + s + 2;
        while (x < p.w / 2 - 0.12) {
          k = (k * 1.731 + 0.37) % 1;
          const w = 0.035 + k * 0.05;
          const h = 0.2 + ((k * 7) % 1) * 0.12;
          if ((k * 13) % 1 < 0.8) b.box(x + w / 2, 0.035 + j * 0.4, s * (p.d / 2 - 0.11), w - 0.004, h, 0.16, ["#6b2f2a", "#2f4650", "#70603c", "#44503a", "#8d8470", "#3a3040"][Math.floor(k * 60) % 6], { skip: "u" });
          x += w + ((k * 5) % 1 < 0.12 ? 0.12 : 0);
        }
      }
      break;
    case "labtable":
      b.box(0, 0.8, 0, p.w, 0.06, p.d, "#26292a");
      b.box(0, 0.06, 0, p.w - 0.3, 0.74, p.d - 0.2, WOOD2);
      b.box(-0.7, 0.862, 0, 0.5, 0.005, 0.4, "#5f6a6c");
      b.tube([-0.7, 0.86, -0.24], [-0.7, 1.12, -0.24], 0.015, 0.015, "#9ba3a3", { seg: 6 });
      b.tube([-0.7, 1.12, -0.24], [-0.7, 1.1, -0.08], 0.013, 0.013, "#9ba3a3", { seg: 6 });
      for (let i = 0; i < 3; i++) if ((v * (i + 3) * 5) % 1 < 0.7) b.tube([0.2 + i * 0.25, 0.86, (v - 0.5) * 0.5], [0.2 + i * 0.25, 1.0 + i * 0.03, (v - 0.5) * 0.5], 0.05, 0.03, "#6f8a86", { seg: 8 });
      break;
    case "piano":
      b.box(0, 0.62, -0.1, 1.5, 0.34, 1.6, "#0c0c0e");
      b.box(0, 0.66, 0.78, 1.4, 0.06, 0.24, "#d8d4c6");
      for (let i = 0; i < 18; i++) b.box(-0.64 + i * 0.075, 0.72, 0.72, 0.035, 0.025, 0.13, "#101012");
      b.box(0.1, 1.0, -0.2, 1.3, 0.03, 1.2, "#111114", { tilt: -0.1 });
      legs(1.2, 1.2, 0.64, 0.06, "#0c0c0e");
      b.box(0, 0.45, 0.94 - 0.02, 0.1, 0.02, 0.02, "#0c0c0e");
      break;
    case "easel":
      for (const s of [-0.28, 0.28]) b.tube([s, 0, 0.2], [s * 0.2, 1.5, 0], 0.018, 0.018, WOOD, { seg: 5 });
      b.tube([0, 0, -0.28], [0, 1.4, 0], 0.018, 0.018, WOOD, { seg: 5 });
      b.box(0, 0.66, 0.11, 0.56, 0.03, 0.06, WOOD);
      b.box(0, 0.69, 0.1, 0.52, 0.66, 0.025, "#b8b2a2", { tilt: -0.06 });
      b.box(v * 0.1, 0.8, 0.114, 0.22, 0.34, 0.004, v > 0.5 ? "#3a1512" : "#20262b", { tilt: -0.03 });
      break;
    case "bust":
      b.box(0, 0, 0, 0.4, 1.0, 0.4, "#777267");
      b.box(0, 1.0, 0, 0.3, 0.08, 0.26, "#b7b3a8");
      b.tube([0, 1.08, 0], [0, 1.22, 0.01], 0.13, 0.06, "#c4c0b4", { seg: 10 });
      b.ball(0, 1.36, 0.02, 0.095, 0.13, 0.11, "#c4c0b4");
      b.ball(0, 1.42, -0.02, 0.105, 0.1, 0.11, "#aaa69a");
      break;
    case "vault":
      for (let i = 0; i < 5; i++) b.box(0, i * 0.2, 0, p.w - i * 0.05, 0.19, p.d - i * 0.07, i % 2 ? "#a08458" : "#94794f");
      b.box(0, 1.0, 0, p.w - 0.24, 0.14, p.d - 0.36, "#d8d2bf");
      break;
    case "mats":
      for (let i = 0; i < 4; i++) b.box((v - 0.5) * 0.1 * i, i * 0.13, ((i * 0.37) % 0.1) - 0.05, p.w - 0.08, 0.12, p.d - 0.08, i % 2 ? "#3d5d4c" : "#436655");
      break;
    case "balls":
      legs(p.w, p.d, p.h, 0.02);
      for (const y of [0.3, 0.65, 1.03]) {
        for (const z of [-1, 1]) b.tube([-p.w / 2, y, (z * p.d) / 2], [p.w / 2, y, (z * p.d) / 2], 0.012, 0.012, STEEL, { seg: 5 });
        for (const x of [-1, 1]) b.tube([(x * p.w) / 2, y, -p.d / 2], [(x * p.w) / 2, y, p.d / 2], 0.012, 0.012, STEEL, { seg: 5 });
      }
      for (let i = 0; i < 9; i++) b.ball(-0.36 + (i % 3) * 0.36, 0.42 + Math.floor(i / 6) * 0.25, -0.2 + (Math.floor(i / 3) % 2) * 0.4, 0.13, 0.13, 0.13, i % 2 ? "#8a4a26" : "#a08c5c", { seg: 9, rows: 6 });
      break;
    case "stage":
      b.box(0, 0, 0, p.w, p.h, p.d, "#7d5b3b");
      break;
    case "hoop":
      b.box(0, 2.9, 0.2, 1.7, 1.0, 0.05, "#c9c9c2");
      b.box(0, 3.05, 0.23, 0.6, 0.42, 0.006, "#a03a24");
      b.box(0, 3.08, 0.234, 0.52, 0.34, 0.006, "#c9c9c2");
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, c = ((i + 1) / 10) * Math.PI * 2;
        b.tube([Math.cos(a) * 0.23, 2.98, 0.5 + Math.sin(a) * 0.23], [Math.cos(c) * 0.23, 2.98, 0.5 + Math.sin(c) * 0.23], 0.012, 0.012, "#b5482a", { seg: 4, cap: false });
        b.tube([Math.cos(a) * 0.23, 2.98, 0.5 + Math.sin(a) * 0.23], [Math.cos(a) * 0.14, 2.6, 0.5 + Math.sin(a) * 0.14], 0.005, 0.005, "#c9c4b4", { seg: 3, cap: false });
      }
      break;
    case "tree": {
      const c = "#4a4036";
      b.tube([0, 0, 0], [0.1, 1.6, 0.05], 0.2, 0.14, c, { seg: 8 });
      b.tube([0.1, 1.6, 0.05], [-0.1, 3.4, 0.2], 0.14, 0.08, c, { seg: 7 });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + v * 6, y = 1.5 + i * 0.22;
        const e = [Math.cos(a) * (1.5 - i * 0.07), y + 1.1, Math.sin(a) * (1.5 - i * 0.07)];
        b.tube([0.05, y, 0.1], e, 0.06, 0.02, c, { seg: 5 });
        b.tube(e, [e[0] * 1.5 + 0.2, e[1] + 0.5, e[2] * 1.4], 0.02, 0.005, c, { seg: 4 });
        b.tube(e, [e[0] * 1.2 - 0.3, e[1] + 0.6, e[2] * 1.6], 0.018, 0.005, c, { seg: 4 });
      }
      break;
    }
    case "bush":
      for (let i = 0; i < 7; i++) b.ball(-0.6 + i * 0.2, 0.3 + ((i * 0.37 + v) % 0.3), ((i * 0.53 + v) % 0.5) - 0.25, 0.32, 0.3, 0.3, i % 2 ? "#2c3a26" : "#34432b", { seg: 7, rows: 5 });
      break;
    case "well":
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.at(p.x + Math.cos(a) * 0.58, 0, p.z + Math.sin(a) * 0.58, -a + Math.PI / 2);
        b.box(0, 0, 0, 0.34, 0.36, 0.22, i % 2 ? "#6d6f6a" : "#7a7c76");
        b.box(0, 0.36, 0, 0.34, 0.4, 0.22, i % 2 ? "#7a7c76" : "#686a66");
      }
      b.at(p.x, 0, p.z, 0);
      b.tube([0, 0.4, 0], [0, 0.42, 0], 0.5, 0.5, "#030405", { seg: 14 });
      for (let i = 0; i < 4; i++) b.box(-0.48 + i * 0.32 + (v - 0.5) * 0.1, 0.78, 0, 0.26, 0.035, 1.5, "#55452f");
      break;
    case "bench":
      b.box(0, 0.4, 0, p.w, 0.06, p.d, WOOD);
      for (const s of [-1, 1]) b.box(s * (p.w / 2 - 0.2), 0, 0, 0.06, 0.4, p.d - 0.08, WOOD2);
      break;
    case "bed":
      b.box(0, 0.36, 0, p.w - 0.06, 0.06, p.d, "#9aa19d");
      b.box(0, 0.42, 0.03, p.w - 0.1, 0.16, p.d - 0.14, CLOTH);
      b.box(0, 0.58, -p.d / 2 + 0.34, 0.6, 0.09, 0.36, "#cfd0c6");
      b.box((v - 0.5) * 0.1, 0.58, 0.4, p.w - 0.04, 0.05, p.d * 0.55, v < 0.3 ? "#6b3a34" : "#8f9a96");
      for (const s of [-1, 1]) {
        b.box(0, 0.5, (s * (p.d - 0.04)) / 2, p.w - 0.06, 0.36 + (s < 0 ? 0.14 : 0), 0.04, "#aab0ab");
        for (const x of [-1, 1]) leg(x * (p.w / 2 - 0.05), s * (p.d / 2 - 0.06), 0.4, 0.02);
      }
      break;
    case "curtain":
      b.tube([0, 1.9, -p.d / 2], [0, 1.9, p.d / 2], 0.018, 0.018, STEEL, { seg: 6 });
      for (const s of [-1, 1]) leg(0, (s * p.d) / 2, 1.9, 0.018);
      for (let i = 0; i < 14; i++) b.box(i % 2 ? 0.025 : -0.025, 0.28 + ((i * 0.61 + v) % 0.12), -p.d / 2 + 0.08 + i * 0.15, 0.03, 1.5, 0.155, i % 2 ? "#97a29a" : "#8b968f");
      break;
    case "stretcher":
      b.box(0, 0.74, 0, p.w - 0.06, 0.1, p.d, "#59625f");
      b.box(0, 0.84, 0, p.w - 0.12, 0.05, p.d - 0.1, v < 0.4 ? "#c2c4ba" : "#7d8a86");
      if (v > 0.72) {
        // 布をかけた何か
        b.ball(0, 0.92, -p.d / 2 + 0.3, 0.13, 0.12, 0.15, "#b9bbb0");
        b.ball(0, 0.93, 0.1, 0.25, 0.13, 0.72, "#b3b6ab");
      }
      legs(p.w - 0.14, p.d - 0.3, 0.74, 0.02);
      for (const s of [-1, 1]) b.tube([(s * (p.w - 0.04)) / 2, 0.98, -0.5], [(s * (p.w - 0.04)) / 2, 0.98, 0.5], 0.014, 0.014, STEEL, { seg: 5 });
      break;
    case "wheelchair":
      b.box(0, 0.46, 0.02, 0.44, 0.05, 0.42, "#23282c");
      b.box(0, 0.5, -0.2, 0.44, 0.46, 0.04, "#23282c", { tilt: -0.06 });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283, c = ((i + 1) / 12) * 6.283;
          b.tube([s * 0.27, 0.3 + Math.sin(a) * 0.29, -0.1 + Math.cos(a) * 0.29], [s * 0.27, 0.3 + Math.sin(c) * 0.29, -0.1 + Math.cos(c) * 0.29], 0.016, 0.016, "#17191a", { seg: 4, cap: false });
        }
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * 3.1416;
          b.tube([s * 0.27, 0.3 + Math.sin(a) * 0.28, -0.1 + Math.cos(a) * 0.28], [s * 0.27, 0.3 - Math.sin(a) * 0.28, -0.1 - Math.cos(a) * 0.28], 0.004, 0.004, "#9aa19f", { seg: 3, cap: false });
        }
        b.tube([s * 0.24, 0.7, -0.22], [s * 0.24, 0.7, 0.2], 0.018, 0.018, STEEL, { seg: 5 });
        b.tube([s * 0.24, 0.96, -0.36], [s * 0.24, 0.5, -0.2], 0.014, 0.014, STEEL, { seg: 5 });
        b.tube([s * 0.2, 0.46, 0.22], [s * 0.18, 0.1, 0.44], 0.014, 0.014, STEEL, { seg: 5 });
        b.tube([s * 0.22, 0.07, 0.3], [s * 0.2, 0.07, 0.3], 0.07, 0.07, "#17191a", { seg: 8 });
      }
      break;
    case "iv":
      b.tube([0, 0.05, 0], [0, 1.8, 0], 0.013, 0.013, "#a5adab", { seg: 6 });
      for (let i = 0; i < 4; i++) b.tube([0, 0.06, 0], [Math.cos(i * 1.57) * 0.22, 0.03, Math.sin(i * 1.57) * 0.22], 0.012, 0.012, STEEL, { seg: 4 });
      b.tube([-0.14, 1.78, 0], [0.14, 1.78, 0], 0.008, 0.008, "#a5adab", { seg: 4 });
      b.box(0.12, 1.5, 0, 0.1, 0.22, 0.04, v > 0.5 ? "#5a1512" : "#a9b6b4");
      break;
    case "counter":
      b.box(0, 0, 0, p.w, 1.04, p.d - 0.08, "#8b8f86");
      b.box(0, 1.04, 0, p.w, 0.06, p.d, "#5c4a3a");
      b.box(0.8 - v, 1.1, 0.02, 0.3, 0.06, 0.22, "#c7c0ac");
      break;
    case "optable":
      b.box(0, 0.1, 0, 0.36, 0.7, 0.5, "#8b9492");
      b.box(0, 0, 0, 0.6, 0.1, 0.9, "#5f6866");
      b.box(0, 0.8, 0, 0.62, 0.1, 2.0, "#2c3437");
      b.box(0, 0.9, 0.1, 0.5, 0.012, 1.1, "#4a1512");
      break;
    case "oplamp": {
      const top = 2.8;
      b.tube([0, top, 0], [0, 2.35, 0], 0.03, 0.03, "#9aa3a1");
      b.tube([0, 2.35, 0], [0.4, 2.2, 0.1], 0.025, 0.025, "#9aa3a1");
      b.tube([0.1, 2.16, 0], [0.1, 2.28, 0], 0.5, 0.36, "#aab3b0", { seg: 16 });
      for (let i = 0; i < 6; i++) b.tube([0.1 + Math.cos(i * 1.05) * 0.3, 2.13, Math.sin(i * 1.05) * 0.3], [0.1 + Math.cos(i * 1.05) * 0.3, 2.16, Math.sin(i * 1.05) * 0.3], 0.09, 0.09, "#3c4547", { seg: 8 });
      break;
    }
    case "cart":
      for (const y of [0.2, 0.8]) b.box(0, y, 0, p.w, 0.03, p.d, "#8f9896");
      legs(p.w - 0.05, p.d - 0.05, 0.86, 0.014);
      for (let i = 0; i < 4; i++) b.tube([-0.28 + i * 0.17, 0.83, (v - 0.5) * 0.2], [-0.28 + i * 0.17, 0.92 + ((i * 0.31 + v) % 0.1), (v - 0.5) * 0.2], 0.035, 0.03, ["#5f7f78", "#7a4b2a", "#9aa39f", "#55646c"][i], { seg: 7 });
      break;
    case "xray":
      b.box(0, 0.5, 0, 0.8, 0.14, 2.2, "#8a918f");
      b.box(0, 0, 0, 0.5, 0.5, 1.2, "#6d7472");
      b.box(-0.5, 0, 0, 0.18, 1.9, 0.3, "#7d8583");
      b.box(-0.2, 1.7, 0, 0.7, 0.16, 0.24, "#8a918f");
      b.box(0.1, 1.2, 0, 0.36, 0.5, 0.36, "#a3aaa7");
      break;
    case "morgue":
      b.box(0, 0, 0, p.w, p.h, p.d, "#7d8785");
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        const x = -p.w / 2 + 0.36 + i * 0.7, y = 0.08 + j * 0.67;
        const open = (Math.floor(v * 24) % 12) === i * 3 + j;
        b.box(x, y, p.d / 2 + (open ? 0.25 : 0.012), 0.62, 0.6, open ? 0.5 : 0.024, open ? "#5c6664" : "#8f9997");
        b.box(x, y + 0.42, p.d / 2 + (open ? 0.52 : 0.045), 0.2, 0.03, 0.03, "#3c4444");
        if (j === 1) b.box(x, y + 0.5, p.d / 2 + (open ? 0.505 : 0.028), 0.14, 0.06, 0.006, "#c7c0ac");
      }
      break;
    case "altar":
      b.box(0, 0, 0, p.w, 0.8, p.d, "#cfcabd");
      b.box(0, 0.8, 0, p.w - 0.4, 0.2, p.d - 0.2, "#bdb8ab");
      for (const s of [-0.5, 0.5]) {
        b.tube([s, 1.0, 0], [s, 1.24, 0], 0.03, 0.02, "#d9d4c4", { seg: 7 });
        b.tube([s, 0.8, 0.15], [s, 1.05, 0.15], 0.05, 0.04, "#4b5a5e", { seg: 8 });
      }
      b.box(0, 1.0, 0, 0.3, 0.2, 0.08, "#1a1512");
      break;
    case "cabinet":
      b.box(0, 0, 0, p.w, p.h, p.d, "#6a746f");
      b.box(0, 1.0, p.d / 2 + 0.004, p.w - 0.1, p.h - 1.1, 0.008, "#1d2528");
      for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) if (((i * 3 + j * 7 + v * 11) % 5) | 0) b.tube([-p.w / 2 + 0.15 + i * 0.14, 1.04 + j * 0.28, p.d / 2 + 0.012], [-p.w / 2 + 0.15 + i * 0.14, 1.18 + j * 0.28, p.d / 2 + 0.012], 0.03, 0.028, ["#6b4a2a", "#7f8f88", "#8a857a"][(i + j) % 3], { seg: 6 });
      for (const s of [-1, 1]) b.box((s * p.w) / 4, 0.06, p.d / 2 + 0.008, p.w / 2 - 0.04, 0.86, 0.016, "#75807a");
      break;
    case "sofa":
      b.box(0, 0.12, 0.05, p.w, 0.3, p.d - 0.1, "#3d2a26");
      b.box(0, 0.4, -p.d / 2 + 0.13, p.w, 0.42, 0.22, "#46312c", { tilt: -0.04 });
      for (const s of [-1, 1]) b.box(s * (p.w / 2 - 0.08), 0.3, 0.02, 0.16, 0.28, p.d - 0.1, "#46312c");
      for (let i = 0; i < 3; i++) b.box(-p.w / 2 + 0.43 + i * 0.52, 0.42, 0.08, 0.5, 0.06, 0.52, "#4d3731");
      break;
    case "plant":
      b.tube([0, 0, 0], [0, 0.36, 0], 0.15, 0.2, "#6b4434", { seg: 10 });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + v * 5;
        b.tube([0, 0.34, 0], [Math.cos(a) * 0.3, 0.7 + (i % 4) * 0.15, Math.sin(a) * 0.3], 0.015, 0.004, i % 2 ? "#4d4527" : "#3b4227", { seg: 4 });
      }
      break;
    case "carton":
      b.box(0, 0, 0, p.w - 0.06, 0.42 + v * 0.1, p.d - 0.06, "#94764f");
      if (v > 0.5) b.box(0.05, 0.42 + v * 0.1, 0, p.w * 0.6, 0.3, p.d * 0.7, "#8a6c47");
      break;
    case "stalls":
      b.box(0, 0, -p.d / 2 + 0.02, p.w, p.h, 0.04, "#7a8a86");
      for (let i = 0; i <= 3; i++) b.box(-p.w / 2 + 0.02 + i * 1.086, 0.12, 0, 0.04, p.h - 0.12, p.d, "#7a8a86");
      for (let i = 0; i < 3; i++) {
        const x = -p.w / 2 + 0.56 + i * 1.086;
        b.box(x, 0.12, p.d / 2 - 0.02, 0.98, p.h - 0.16, 0.035, i % 2 ? "#6f807b" : "#76867f");
        b.box(x + 0.4, 1.0, p.d / 2 + 0.01, 0.05, 0.1, 0.03, i === 1 ? "#8c2a22" : "#4d5a57");
      }
      b.box(0, p.h - 0.03, 0, p.w, 0.03, p.d, "#59655f");
      break;
    case "sinks":
      b.box(0, 0.7, 0, p.w, 0.16, p.d, "#aeb4b0");
      for (let i = 0; i < 3; i++) {
        const x = -0.7 + i * 0.7;
        b.box(x, 0.862, 0.04, 0.44, 0.004, 0.32, "#30383a");
        b.tube([x, 0.86, -0.2], [x, 1.02, -0.2], 0.014, 0.014, "#9ba3a3", { seg: 6 });
        b.tube([x, 1.02, -0.2], [x, 1.0, -0.06], 0.012, 0.012, "#9ba3a3", { seg: 6 });
      }
      b.box(0, 1.15, -p.d / 2 + 0.015, p.w - 0.1, 0.75, 0.02, "#59676b");
      b.box(0, 0.1, -0.1, p.w - 0.2, 0.6, 0.2, "#8d9490");
      break;
    case "tub":
      for (const s of [-1, 1]) b.box(s * (p.w / 2 - 0.05), 0, 0, 0.1, p.h, p.d, "#9fa8a4");
      for (const s of [-1, 1]) b.box(0, 0, s * (p.d / 2 - 0.05), p.w - 0.2, p.h, 0.1, "#9fa8a4");
      b.box(0, 0.1, 0, p.w - 0.2, 0.3, p.d - 0.2, "#140b09");
      break;
    case "table":
      b.box(0, 0.68, 0, p.w, 0.05, p.d, "#a49b86");
      legs(p.w - 0.14, p.d - 0.14, 0.68, 0.02);
      if (v > 0.4) b.tube([0.2, 0.73, 0.1], [0.2, 0.76, 0.1], 0.1, 0.13, "#c3c0b4", { seg: 10 });
      break;
    case "board":
      b.box(0, 0.95, 0.02, p.w, 1.2, 0.05, "#1e3a30");
      b.box(0, 0.9, 0.05, p.w + 0.1, 0.05, 0.12, WOOD2);
      b.box(0, 2.15, 0.02, p.w + 0.1, 0.05, 0.07, WOOD2);
      for (const s of [-1, 1]) b.box((s * (p.w + 0.05)) / 2, 0.92, 0.02, 0.05, 1.26, 0.07, WOOD2);
      signs.push({ text: ["たすけて", "もう　いない", "うしろを　みるな", "あかりを　つけて", "もういいかい"][Math.floor(v * 5)], x: p.x + b.sn * 0.052, y: 1.56, z: p.z + b.cs * 0.052, a: (-p.q * Math.PI) / 2 + p.a, w: 2.6, h: 0.5, kind: "chalk", flat: true });
      break;
    case "poster":
      b.box(0, 1.15, 0.005, p.w, 0.8, 0.01, ["#8d8570", "#7c8a80", "#8a7462"][Math.floor(v * 3)], { tilt: 0.02 });
      b.box(0, 1.78, 0.02, p.w - 0.2, 0.06, 0.003, "#4a4236");
      for (let i = 0; i < 7; i++) b.box((((i * 0.37 + v) % 1) - 0.5) * -0.06, 1.25 + i * 0.065, 0.012 + i * 0.0012, p.w - 0.16 - ((i * 0.53 + v) % 0.2), 0.018, 0.003, "#5a5244");
      break;
    case "papers":
      for (let i = 0; i < 7; i++) {
        const x = ((i * 0.37 + v) % 1) - 0.5, z = ((i * 0.61 + v * 3) % 1) - 0.5;
        const a0 = b.cs, s0 = b.sn;
        const ox = b.ox, oz = b.oz;
        b.at(ox + x * 1.1, 0, oz + z * 1.1, i * 1.7 + v * 5);
        b.box(0, 0.012 + i * 0.011, 0, 0.21, 0.004, 0.3, i % 3 ? "#a8a290" : "#8f8a7a", { skip: "u" });
        b.at(ox, 0, oz, 0);
        b.cs = a0;
        b.sn = s0;
      }
      break;
    case "debris":
      for (let i = 0; i < 9; i++) b.box((((i * 0.43 + v) % 1) - 0.5) * 1.0, 0, (((i * 0.71 + v * 2) % 1) - 0.5) * 0.8, 0.07 + ((i * 0.3 + v) % 0.16), 0.04 + ((i * 0.17) % 0.1), 0.07 + ((i * 0.23) % 0.14), i % 3 ? "#857f74" : "#6f5344");
      break;
    case "halfwall": {
      // 防火扉: 廊下の半分をふさぐ鉄の扉と、その上の壁
      b.box(0, 0, 0, p.w, 2.2, p.d, "#5d6a66");
      b.box(0, 2.2, 0, p.w, p.h - 2.2, p.d, "#8d8d88");
      for (const s of [-1, 1]) {
        b.box(0, 0.12, s * (p.d / 2 + 0.004), p.w - 0.14, 0.9, 0.008, "#677571");
        b.box(0, 1.12, s * (p.d / 2 + 0.004), p.w - 0.14, 0.96, 0.008, "#677571");
        b.box(0.5, 1.0, s * (p.d / 2 + 0.03), 0.14, 0.05, 0.05, "#2b302e");
        b.box(0, 1.62, s * (p.d / 2 + 0.012), 0.62, 0.15, 0.006, "#8c2a22");
        b.box(0, 1.665, s * (p.d / 2 + 0.017), 0.5, 0.055, 0.004, "#c9c4b4");
      }
      b.box(p.w / 2 - 0.02, 0, 0, 0.05, 2.22, p.d + 0.05, "#39423d");
      break;
    }
    case "pool": {
      const t = 0.5;
      for (const s of [-1, 1]) {
        b.box(0, 0, (s * (p.d - t)) / 2, p.w, p.h, t, "#8fa3a3");
        b.box((s * (p.w - t)) / 2, 0, 0, t, p.h, p.d - t * 2, "#8fa3a3");
      }
      b.box(0, 0.02, 0, p.w - t * 2, 0.2, p.d - t * 2, "#0b1614"); // 黒くよどんだ水
      for (let i = 1; i < 4; i++) b.box(0, 0.222, -p.d / 2 + (i * p.d) / 4, p.w - t * 2, 0.012, 0.07, i % 2 ? "#5d2a22" : "#8d8f86");
      for (let i = 0; i < 14; i++) b.box(((i * 0.37 + v) % 1 - 0.5) * 6.6, 0.224, ((i * 0.61 + v * 2) % 1 - 0.5) * 5.4, 0.12, 0.004, 0.08, i % 2 ? "#3b3a22" : "#4a3a24");
      for (const z of [-0.3, 0.3]) b.tube([p.w / 2 - 0.42, p.h, z], [p.w / 2 - 0.42, 1.2, z], 0.022, 0.022, "#9ba3a3", { seg: 7 });
      b.tube([p.w / 2 - 0.42, 1.2, -0.3], [p.w / 2 - 0.42, 1.2, 0.3], 0.022, 0.022, "#9ba3a3", { seg: 7 });
      for (let i = 0; i < 4; i++) b.box(-p.w / 2 + 0.26, p.h, -p.d / 2 + 1.1 + i * 1.65, 0.46, 0.3, 0.5, "#b3bab4");
      break;
    }
    case "boiler":
      b.box(0, 0, 0, p.w, 0.16, p.d, "#3a3a36");
      b.tube([0, 0.16, 0], [0, 2.05, 0], 0.86, 0.86, "#5b4a3e", { seg: 22 });
      b.ball(0, 2.05, 0, 0.86, 0.36, 0.86, "#4e4036", { seg: 22, rows: 8, to: 0.5 });
      for (const y of [0.5, 1.2, 1.9]) b.tube([0, y, 0], [0, y + 0.05, 0], 0.885, 0.885, "#3a3028", { seg: 22 });
      b.box(0, 0.5, 0.86, 0.5, 0.42, 0.1, "#2b2825");
      b.box(0, 0.55, 0.915, 0.4, 0.32, 0.01, "#120c08");
      b.tube([0.36, 1.4, 0.82], [0.36, 1.4, 0.92], 0.11, 0.11, "#b9b7a8", { seg: 14 });
      b.tube([-0.3, 2.3, 0], [-0.3, 2.8, 0], 0.13, 0.13, "#6a6d69", { seg: 12 });
      b.tube([0.3, 2.3, 0.1], [0.3, 2.7, 0.1], 0.07, 0.07, "#6b4630", { seg: 10 });
      break;
    case "pipes":
      for (const [y, z, rr, c] of [[0.3, 0, 0.12, "#6b4630"], [0.68, 0.1, 0.09, "#6a6d69"], [1.0, -0.06, 0.13, "#5b4a3e"], [1.22, 0.14, 0.05, "#6b4630"]]) {
        b.tube([-p.w / 2, y, z], [p.w / 2, y, z], rr, rr, c, { seg: 12 });
        for (const x of [-0.9, 0.4]) b.tube([x, y, z], [x + 0.06, y, z], rr + 0.035, rr + 0.035, "#3a3028", { seg: 12 });
      }
      for (const x of [-1.3, 0, 1.3]) b.box(x, 0, 0, 0.07, 1.3, 0.5, "#3a3a36");
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283, c = ((i + 1) / 10) * 6.283;
        b.tube([0.7 + Math.cos(a) * 0.14, 1.02 + Math.sin(a) * 0.14, 0.24], [0.7 + Math.cos(c) * 0.14, 1.02 + Math.sin(c) * 0.14, 0.24], 0.016, 0.016, "#8c2a22", { seg: 5, cap: false });
      }
      break;
    case "bars":
      for (const s of [-1, 1]) {
        b.tube([-p.w / 2, p.h, s * 0.36], [p.w / 2, p.h, s * 0.36], 0.024, 0.024, "#a98a5c", { seg: 8 });
        for (const x of [-1.3, 0, 1.3]) b.tube([x, 0, s * 0.36], [x, p.h, s * 0.36], 0.02, 0.02, STEEL, { seg: 6 });
      }
      b.box(0, 0, 0, p.w, 0.03, p.d, "#4d5a57");
      break;
    case "pew":
      b.box(0, 0.42, 0.04, p.w, 0.05, 0.42, WOOD2);
      b.box(0, 0.47, -p.d / 2 + 0.05, p.w, 0.44, 0.04, WOOD, { tilt: -0.04 });
      for (const x of [-1, 0, 1]) b.box(x * (p.w / 2 - 0.05), 0, 0, 0.06, 0.45, p.d - 0.06, WOOD2);
      if (v > 0.6) b.box(0.4, 0.47, 0.06, 0.16, 0.03, 0.22, "#2a1512");
      break;
    case "kettle":
      b.box(0, 0, 0, p.w, 0.2, p.d, "#4a4d4a");
      b.tube([0, 0.2, 0], [0, 0.92, 0], 0.44, 0.5, "#8b9290", { seg: 20 });
      b.tube([0, 0.9, 0], [0, 0.94, 0], 0.53, 0.53, "#a0a7a4", { seg: 20 });
      b.tube([0, 0.941, 0], [0, 0.944, 0], 0.47, 0.47, v > 0.5 ? "#1d100b" : "#14110d", { seg: 20 });
      b.tube([0.52, 0.6, 0], [0.62, 0.6, 0], 0.03, 0.03, "#5b5f5c", { seg: 8 });
      break;
    default:
      if (p.h > 0.1) b.box(0, 0, 0, p.w, p.h, p.d, "#777");
  }
}

function chair(b, x, z, tilt) {
  b.box(x, 0.4, z, 0.38, 0.03, 0.38, WOOD2);
  b.box(x, 0.66, z + 0.19, 0.38, 0.17, 0.025, WOOD2, { tilt });
  for (const i of [-1, 1]) {
    b.tube([x + i * 0.17, 0, z - 0.16], [x + i * 0.17, 0.4, z - 0.16], 0.012, 0.012, STEEL, { seg: 4, cap: false });
    b.tube([x + i * 0.17, 0, z + 0.17], [x + i * 0.17, 0.8, z + 0.19], 0.012, 0.012, STEEL, { seg: 4, cap: false });
  }
}
