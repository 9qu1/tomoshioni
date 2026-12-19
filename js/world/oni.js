// 灯し鬼：鬼5体の模型（全部自作。前は -z）
//   般若＝長い髪と着物／霞＝足のない白い布のかたまり／影縫＝黒ずくめで両手に刃／剛羅＝岩のような大男／鎖縛＝鎖を巻いた囚人
import * as THREE from "./three.js?v=3f14a01";
import { Geo, hex } from "./geo.js?v=3f14a01";
import { makeMaterial, makeGlowMaterial } from "./shader.js?v=3f14a01";

// 顔の絵の貼り方: w,h=だ円の半分の大きさ・eyes=目の光の場所・col=目の色・jaw=あごのすぼまり
export const FACE = {
  hannya: { w: 0.168, h: 0.222, eyes: [0.094, 0.1, 0.11], col: [1, 0.07, 0.03], jaw: 0.22 },
  kasumi: { w: 0.155, h: 0.255, eyes: null, col: [0.6, 0.8, 1], jaw: 0.3 },
  kagenui: { w: 0.138, h: 0.185, eyes: [0.086, 0.1, 0.088], col: [0.85, 0.95, 1], jaw: 0.2 },
  goura: { w: 0.222, h: 0.26, eyes: [0.084, 0.106, 0.152], col: [1, 0.62, 0.08], jaw: 0.02 },
  sabaku: { w: 0.172, h: 0.212, eyes: [0.095, 0.074, 0.11], col: [1, 0.35, 0.05], jaw: 0.12, one: -1 },
};

export function makeOni(shared, tex, kind = "hannya") {
  const mats = [];
  const M = o => {
    const m = makeMaterial(shared, o);
    mats.push(m);
    return m;
  };
  const mat = M({ map: tex.prop, bump: 0.02, gloss: 0.3 });
  const cloth = M({ map: tex.prop, bump: 0.03, gloss: 0.04, side: THREE.DoubleSide });
  const sheen = M({ map: tex.white, bump: 0, gloss: 0.5, side: THREE.DoubleSide });
  const metal = M({ map: tex.prop, bump: 0.02, gloss: 1.6 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const put = (g, m, to = body) => {
    const q = new THREE.Mesh(g.build(), m);
    to.add(q);
    return q;
  };

  /** ぼろ布の筒: rings=[高さ, 半径]…。いちばん下はちぎれる */
  const robe = (g, rings, { N = 26, rag = 0.025, c1, c2, wave = 0.07, flat = 0.8 }) => {
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) {
      const a0 = (i / N) * 6.2832, a1 = ((i + 1) / N) * 6.2832;
      const cut = j => (k === 0 ? (((j % N) * 53) % 17) * rag : 0);
      const p = (a, [y, rad], dy) => {
        const w = rad * (1 + wave * Math.sin(a * 7) + wave * 0.6 * Math.sin(a * 13 + 1));
        return [Math.sin(a) * w, y + dy, Math.cos(a) * w * flat];
      };
      const m = (a0 + a1) / 2;
      g.quad(p(a0, rings[k], cut(i)), p(a1, rings[k], cut(i + 1)), p(a1, rings[k + 1], 0), p(a0, rings[k + 1], 0), [Math.sin(m), 0.12, Math.cos(m)], [i / 6, rings[k][0], (i + 1) / 6, rings[k + 1][0]], hex((i * 7) % 5 < 3 ? c1 : c2));
    }
  };
  const strand = (h, p0, p1, L, w, k, col) => {
    h.tube(p0, p1, w, w * 0.9, col, { seg: 5, cap: false });
    const m = [p1[0] * 1.06 + Math.sin(k * 2.1) * 0.02, p1[1] - L * 0.55, p1[2] * 1.04];
    h.tube(p1, m, w * 0.9, w * 0.6, col, { seg: 5, cap: false });
    h.tube(m, [m[0] + Math.sin(k * 3.7) * 0.035, p1[1] - L, m[2] + Math.cos(k * 1.9) * 0.03], w * 0.6, 0.001, col, { seg: 5, cap: false });
  };
  /** 指とつめ */
  const claws = (b, y, { r = 0.012, len = 0.28, n = 4, w = 0.027, skin, claw, z = -0.06 }) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * w;
      b.tube([x, y, 0], [x * 1.5, y - len * 0.45, -0.02], r, r * 0.85, skin, { seg: 6 });
      b.tube([x * 1.5, y - len * 0.45, -0.02], [x * 1.7, y - len, z], r * 0.85, 0.001, claw, { seg: 6 });
    }
  };
  /** 鎖: 2点のあいだに輪をならべる */
  const chainLine = (g, a, b, size = 0.032, col = "#4a3b30") => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L = Math.hypot(...d);
    const n = Math.max(1, Math.round(L / (size * 2.1)));
    for (let i = 0; i < n; i++) {
      const c = [0, 1, 2].map(j => a[j] + (d[j] * (i + 0.5)) / n);
      const e = [0, 1, 2].map(j => (d[j] / L) * size * 1.25);
      const o = i % 2 ? [0, size * 0.55, 0] : [size * 0.55, 0, size * 0.3];
      for (const s of [-1, 1]) g.tube([c[0] - e[0] + o[0] * s, c[1] - e[1] + o[1] * s, c[2] - e[2] + o[2] * s], [c[0] + e[0] + o[0] * s, c[1] + e[1] + o[1] * s, c[2] + e[2] + o[2] * s], size * 0.28, size * 0.28, col, { seg: 4 });
      for (const s of [-1, 1]) g.tube([c[0] + e[0] * s - o[0], c[1] + e[1] * s - o[1], c[2] + e[2] * s - o[2]], [c[0] + e[0] * s + o[0], c[1] + e[1] * s + o[1], c[2] + e[2] * s + o[2]], size * 0.28, size * 0.28, col, { seg: 4 });
    }
  };

  const head = new THREE.Group();
  body.add(head);
  const face = (() => {
    const F = FACE[kind];
    const map = tex.faces?.[kind] || tex.face;
    if (!map) return null;
    const g = new THREE.PlaneGeometry(2, 2, 18, 20);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // 四角 → だ円（絵の真ん中はそのまま・すみだけまるめる）
      const x = p.getX(i), y = p.getY(i);
      const ex = x * Math.sqrt(1 - (y * y) / 2), ey = y * Math.sqrt(1 - (x * x) / 2);
      const jaw = ey < 0 ? 1 + ey * F.jaw : 1;
      p.setXYZ(i, ex * F.w * jaw, ey * F.h, Math.sqrt(Math.max(0, 1 - ex * ex * 0.92)) * F.w * 0.72 - ey * ey * 0.045);
      g.attributes.uv.setXY(i, 0.5 + ex * 0.47, 0.5 + ey * 0.48);
    }
    g.computeVertexNormals();
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(kind === "kasumi" ? 1.1 : 0.92), 3));
    const m = new THREE.Mesh(g, M({ map, bump: 0.02, gloss: 0.25 }));
    m.rotation.y = Math.PI;
    m.position.set(0, 0.1, -0.055);
    head.add(m);
    return m;
  })();
  const F = FACE[kind];
  const eyes = !F.eyes || !face ? [] : (F.one ? [F.one] : [-1, 1]).map(s => {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeGlowMaterial());
    e.material.uniforms.uCol.value.set(...F.col);
    e.position.set(s * F.eyes[0], 0.1 + F.eyes[1], -0.055 - F.eyes[2]);
    e.scale.setScalar(0.05);
    head.add(e);
    return e;
  });

  /** 腕: up=肩から・lo=ひじから。作った形を渡す */
  const arm = (x, y, up, lo, elbow, m1, m2) => {
    const u = put(up, m1);
    u.position.set(x, y, 0);
    const l = put(lo, m2, u);
    l.position.y = -elbow;
    return { up: u, lo: l };
  };
  const leg = (x, y, g, m) => {
    const q = put(g, m);
    q.position.set(x, y, 0);
    return q;
  };
  let aL, aR, legs = [];
  let lean = 0.1, sway = 0.05, reach = [1.35, 1.2], elbow = [0.35, 0.4], float = false, splay = 0.12;
  const trail = [];

  if (kind === "hannya") {
    const ROBE = "#1d1816", ROBE2 = "#262019", SKIN = "#5d544b", CLAW = "#14100e", HAIR = "#0b0a0a";
    const r = new Geo();
    robe(r, [[0.06, 0.4], [0.6, 0.33], [1.05, 0.23], [1.12, 0.22]], { rag: 0.028, c1: "#15110f", c2: "#1b1512", wave: 0.1 });
    robe(r, [[0.5, 0.42], [0.85, 0.32], [1.12, 0.25], [1.5, 0.27], [1.74, 0.2], [1.86, 0.1]], { rag: 0.022, c1: ROBE, c2: ROBE2, wave: 0.06 });
    r.tube([0, 1.04, 0], [0, 1.13, 0], 0.262, 0.262, "#3c120d", { seg: 18 });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.2;
      r.box(Math.sin(a) * 0.27, 0.62 + ((i * 29) % 7) * 0.04, Math.cos(a) * 0.22, 0.05, 0.46, 0.006, i % 2 ? ROBE2 : "#3c120d", { tilt: 0.03 });
    }
    r.tube([0, 1.8, 0], [0, 2.0, -0.05], 0.07, 0.06, SKIN, { seg: 10 });
    put(r, cloth);
    head.position.set(0, 2.02, -0.08);
    const h = new Geo();
    h.ball(0, 0.12, 0.05, 0.165, 0.215, 0.16, HAIR, { seg: 16, rows: 12 });
    for (let i = 0; i < 44; i++) {
      const a = (i / 43) * 4.9 - 2.45;
      strand(h, [Math.sin(a) * 0.09, 0.325, Math.cos(a) * 0.08 + 0.04], [Math.sin(a) * 0.18, 0.1, Math.cos(a) * 0.165 + 0.035], 0.62 + ((i * 37) % 11) * 0.05, 0.026, i, HAIR);
    }
    for (let i = 0; i < 13; i++) {
      const x = -0.15 + i * 0.025;
      const out = Math.abs(x) > 0.1;
      const L = out ? 0.55 + (i % 3) * 0.12 : 0.1 + ((i * 5) % 4) * 0.045;
      h.tube([x * 0.5, 0.335, -0.02], [x * 0.95, 0.27, -0.135], 0.02, 0.014, HAIR, { seg: 5, cap: false });
      h.tube([x * 0.95, 0.27, -0.135], [x * 1.12, 0.27 - L, -0.175 + Math.abs(x) * 0.4], out ? 0.014 : 0.007, 0.0008, HAIR, { seg: 5, cap: false });
    }
    put(h, sheen, head);
    const horn = new Geo();
    for (const s of [-1, 1]) {
      horn.tube([s * 0.075, 0.27, -0.09], [s * 0.125, 0.38, -0.125], 0.027, 0.018, "#4b4034", { seg: 9 });
      horn.tube([s * 0.125, 0.38, -0.125], [s * 0.118, 0.475, -0.1], 0.018, 0.002, "#6c5e4a", { seg: 9 });
    }
    put(horn, mat, head);
    [aL, aR] = [-1, 1].map(s => {
      const a = new Geo();
      a.ball(0, 0, 0, 0.1, 0.085, 0.1, ROBE, { seg: 12, rows: 8 });
      a.tube([s * -0.12, 0.06, 0], [0, -0.02, 0], 0.07, 0.09, ROBE, { seg: 10 });
      a.tube([0, 0, 0], [0, -0.5, 0], 0.09, 0.06, ROBE2, { seg: 10 });
      a.tube([0, -0.36, 0], [0, -0.6, 0.02], 0.08, 0.15, ROBE, { seg: 11, cap: false });
      const b = new Geo();
      b.tube([0, 0, 0], [0, -0.56, 0], 0.042, 0.03, SKIN, { seg: 8 });
      b.ball(0, -0.6, 0, 0.05, 0.07, 0.035, SKIN, { seg: 8, rows: 6 });
      claws(b, -0.64, { skin: SKIN, claw: CLAW });
      return arm(s * 0.27, 1.72, a, b, 0.5, cloth, mat);
    });
    legs = [-1, 1].map(s => {
      const g = new Geo();
      g.tube([0, 0, 0], [0, -0.62, 0], 0.05, 0.035, SKIN, { seg: 7 });
      g.box(0, -0.66, -0.06, 0.09, 0.06, 0.24, SKIN);
      return leg(s * 0.12, 0.68, g, mat);
    });
  } else if (kind === "kasumi") {
    // 霞: 足がなく、白い布が下へほどけていく。腕が異様に細長い
    float = true;
    lean = 0.04;
    sway = 0.03;
    reach = [1.5, 1.45];
    elbow = [0.15, 0.2];
    const A = "#8f9491", B = "#70767a", SK = "#9aa09c";
    const r = new Geo();
    robe(r, [[0.5, 0.24], [0.9, 0.2], [1.3, 0.19], [1.6, 0.23], [1.8, 0.17], [1.94, 0.07]], { N: 24, rag: 0.03, c1: A, c2: B, wave: 0.12, flat: 0.72 });
    robe(r, [[1.0, 0.36], [1.42, 0.3], [1.72, 0.26], [1.92, 0.12]], { N: 22, rag: 0.026, c1: "#7d8382", c2: "#5f666a", wave: 0.14, flat: 0.75 });
    r.tube([0, 1.84, 0], [0, 2.02, -0.04], 0.045, 0.04, SK, { seg: 9 });
    put(r, cloth);
    // 下へたなびく布
    for (let i = 0; i < 13; i++) {
      const g = new Geo();
      const L = 0.55 + ((i * 37) % 9) * 0.07;
      g.box(0, -L * 0.5, 0, 0.07 + (i % 3) * 0.025, L * 0.5, 0.005, i % 2 ? A : B);
      g.box(0, -L, 0.02, 0.045 + (i % 3) * 0.015, L * 0.5, 0.004, i % 2 ? B : "#565d61", { tilt: -0.02 });
      const q = put(g, cloth);
      const a = i * 0.483;
      q.position.set(Math.sin(a) * 0.2, 0.72, Math.cos(a) * 0.15);
      q.rotation.y = a;
      trail.push(q);
    }
    head.position.set(0, 2.03, -0.07);
    const h = new Geo();
    h.ball(0, 0.11, 0.045, 0.145, 0.215, 0.14, SK, { seg: 16, rows: 12 });
    // 頭からかぶった布
    for (let i = 0; i < 26; i++) {
      const a = (i / 25) * 4.7 - 2.35;
      strand(h, [Math.sin(a) * 0.07, 0.335, Math.cos(a) * 0.07 + 0.04], [Math.sin(a) * 0.175, 0.12, Math.cos(a) * 0.16 + 0.03], 0.4 + ((i * 31) % 8) * 0.06, 0.03, i, i % 3 ? "#7d8382" : "#9aa09c");
    }
    put(h, cloth, head);
    [aL, aR] = [-1, 1].map(s => {
      const a = new Geo();
      a.ball(0, 0, 0, 0.07, 0.06, 0.07, A, { seg: 10, rows: 7 });
      a.tube([0, 0, 0], [0, -0.62, 0], 0.05, 0.03, SK, { seg: 8 });
      for (let i = 0; i < 4; i++) a.box((i - 1.5) * 0.04, -0.5 - i * 0.05, 0.03, 0.05, 0.46 + i * 0.05, 0.005, i % 2 ? A : B, { tilt: 0.04 });
      const b = new Geo();
      b.tube([0, 0, 0], [0, -0.66, 0], 0.028, 0.02, SK, { seg: 7 });
      b.ball(0, -0.7, 0, 0.036, 0.06, 0.024, SK, { seg: 8, rows: 6 });
      claws(b, -0.74, { r: 0.0085, len: 0.4, w: 0.022, skin: SK, claw: "#4b5256", z: -0.08 });
      return arm(s * 0.21, 1.76, a, b, 0.62, cloth, mat);
    });
  } else if (kind === "kagenui") {
    // 影縫: 体にぴったりした黒ずくめ・頭巾・両手に細い刃
    lean = 0.16;
    sway = 0.02;
    reach = [0.95, 1.25];
    elbow = [0.9, 0.7];
    const K = "#0e1013", K2 = "#16191d", STRAP = "#2a241d", STEEL = "#8d9599";
    const t = new Geo();
    t.tube([0, 0.9, 0], [0, 1.16, 0], 0.15, 0.135, K, { seg: 12 });
    t.tube([0, 1.16, 0], [0, 1.5, 0.01], 0.135, 0.185, K2, { seg: 12 });
    t.ball(0, 1.5, 0.01, 0.195, 0.085, 0.14, K, { seg: 12, rows: 7 });
    t.tube([0.17, 1.5, -0.08], [-0.14, 0.98, -0.12], 0.018, 0.018, STRAP, { seg: 6 });
    t.tube([-0.17, 1.5, -0.08], [0.14, 0.98, -0.12], 0.018, 0.018, STRAP, { seg: 6 });
    t.tube([0, 0.9, 0], [0, 0.97, 0], 0.16, 0.16, STRAP, { seg: 12 });
    for (let i = 0; i < 4; i++) t.tube([-0.1 + i * 0.065, 1.2 + i * 0.05, -0.155], [-0.1 + i * 0.065 + 0.02, 1.32 + i * 0.05, -0.16], 0.007, 0.003, STEEL, { seg: 5 });
    put(t, mat);
    const c = new Geo();
    robe(c, [[0.72, 0.2], [1.12, 0.21], [1.4, 0.235], [1.56, 0.13]], { N: 20, rag: 0.02, c1: "#0b0c0f", c2: "#121417", wave: 0.08, flat: 0.9 });
    put(c, cloth).position.z = 0.05;
    head.position.set(0, 1.6, -0.05);
    const h = new Geo();
    h.ball(0, 0.1, 0.035, 0.13, 0.185, 0.14, K, { seg: 16, rows: 12 });
    // 頭巾のふち
    for (let i = 0; i < 16; i++) {
      const a = (i / 15) * 4.4 - 2.2, b = ((i + 1) / 15) * 4.4 - 2.2;
      const q = v => [Math.sin(v) * 0.152, 0.1 + Math.cos(v) * 0.205, -0.085 - Math.cos(v) * 0.02];
      if (i < 15) h.tube(q(a), q(b), 0.026, 0.026, K2, { seg: 6 });
    }
    h.tube([0, 0.28, 0.02], [0, 0.12, 0.24], 0.1, 0.02, K, { seg: 9 });
    put(h, sheen, head);
    [aL, aR] = [-1, 1].map(s => {
      const a = new Geo();
      a.ball(0, 0, 0, 0.072, 0.068, 0.072, K2, { seg: 10, rows: 7 });
      a.tube([0, 0, 0], [0, -0.32, 0], 0.056, 0.045, K, { seg: 9 });
      const b = new Geo();
      b.tube([0, 0, 0], [0, -0.28, 0], 0.046, 0.034, K2, { seg: 9 });
      for (let i = 0; i < 5; i++) b.tube([0, -0.06 - i * 0.045, 0], [0, -0.08 - i * 0.045, 0], 0.047 - i * 0.0022, 0.047 - i * 0.0022, STRAP, { seg: 9 });
      b.ball(0, -0.32, 0, 0.038, 0.05, 0.036, K, { seg: 8, rows: 6 });
      const q = arm(s * 0.22, 1.47, a, b, 0.32, mat, mat);
      // 刃（手から前へ）
      const d = new Geo();
      d.tube([0, -0.33, 0.07], [0, -0.33, -0.05], 0.014, 0.014, STRAP, { seg: 7 });
      d.box(0, -0.342, -0.235, 0.006, 0.026, 0.37, STEEL);
      d.box(0, -0.336, -0.45, 0.004, 0.012, 0.08, "#b8c0c3");
      put(d, metal, q.lo);
      return q;
    });
    legs = [-1, 1].map(s => {
      const g = new Geo();
      g.tube([0, 0, 0], [0, -0.44, 0], 0.082, 0.06, K, { seg: 9 });
      g.tube([0, -0.44, 0], [0, -0.86, 0], 0.06, 0.042, K2, { seg: 9 });
      for (let i = 0; i < 4; i++) g.tube([0, -0.52 - i * 0.08, 0], [0, -0.55 - i * 0.08, 0], 0.062 - i * 0.004, 0.062 - i * 0.004, STRAP, { seg: 9 });
      g.box(0, -0.9, -0.04, 0.085, 0.05, 0.24, K);
      return leg(s * 0.085, 0.9, g, mat);
    });
  } else if (kind === "goura") {
    // 剛羅: 肩が小山のように盛りあがった大男。腕が太く長い
    lean = 0.2;
    sway = 0.08;
    reach = [1.15, 1.0];
    elbow = [0.45, 0.5];
    splay = 0.3;
    const S = "#4a3933", S2 = "#3b2e29", IRON = "#3c3631", CL = "#241a15";
    const t = new Geo();
    t.ball(0, 1.02, 0, 0.36, 0.3, 0.29, S2, { seg: 16, rows: 10 });
    t.ball(0, 1.42, 0.02, 0.45, 0.36, 0.33, S, { seg: 18, rows: 12 });
    for (const s of [-1, 1]) {
      t.ball(s * 0.16, 1.5, -0.22, 0.22, 0.13, 0.085, S, { seg: 14, rows: 8 });
      t.tube([s * 0.04, 1.4, -0.3], [s * 0.3, 1.44, -0.24], 0.02, 0.012, S2, { seg: 6 });
      t.ball(s * 0.2, 1.72, 0.08, 0.23, 0.17, 0.2, S2, { seg: 12, rows: 8 });
      t.ball(s * 0.1, 1.14, -0.24, 0.1, 0.07, 0.06, S, { seg: 9, rows: 6 });
    }
    t.tube([0, 1.66, -0.02], [0, 1.86, -0.14], 0.2, 0.15, S, { seg: 12 });
    put(t, mat);
    const w = new Geo();
    robe(w, [[0.34, 0.4], [0.72, 0.37], [0.9, 0.35]], { N: 18, rag: 0.026, c1: CL, c2: "#2e211a", wave: 0.06, flat: 0.82 });
    put(w, cloth);
    const ir = new Geo();
    ir.tube([0, 0.86, 0], [0, 0.99, 0], 0.365, 0.365, "#2c211a", { seg: 18 });
    ir.box(0, 0.84, -0.335, 0.22, 0.19, 0.05, IRON);
    for (let i = 0; i < 5; i++) ir.tube([0.3 + i * 0.055, 1.76 - i * 0.05, 0.02 - i * 0.01], [0.34 + i * 0.075, 1.93 - i * 0.055, 0.02], 0.026, 0.002, IRON, { seg: 6 });
    ir.ball(0.42, 1.64, 0.03, 0.2, 0.17, 0.2, IRON, { seg: 12, rows: 8, to: 0.6 });
    ir.tube([0.36, 1.62, -0.24], [-0.3, 1.04, -0.31], 0.03, 0.03, "#2c211a", { seg: 7 });
    put(ir, metal);
    head.position.set(0, 1.83, -0.2);
    const h = new Geo();
    h.ball(0, 0.1, 0.05, 0.205, 0.225, 0.19, S2, { seg: 16, rows: 12 });
    h.tube([-0.13, 0.27, -0.03], [-0.21, 0.37, -0.07], 0.05, 0.038, "#4b4034", { seg: 9 });
    h.tube([0.13, 0.27, -0.03], [0.24, 0.4, -0.1], 0.05, 0.03, "#4b4034", { seg: 9 });
    h.tube([0.24, 0.4, -0.1], [0.25, 0.56, -0.17], 0.03, 0.002, "#6c5e4a", { seg: 9 });
    for (const s of [-1, 1]) h.ball(s * 0.2, 0.08, 0.05, 0.035, 0.07, 0.05, S, { seg: 8, rows: 6 });
    put(h, mat, head);
    [aL, aR] = [-1, 1].map(s => {
      const a = new Geo();
      a.ball(0, 0, 0, 0.19, 0.17, 0.18, S, { seg: 12, rows: 8 });
      a.tube([0, 0, 0], [0, -0.5, 0], 0.15, 0.115, S2, { seg: 11 });
      a.ball(0, -0.2, -0.03, 0.14, 0.17, 0.13, S, { seg: 11, rows: 8 });
      const b = new Geo();
      b.ball(0, -0.14, 0, 0.13, 0.2, 0.125, S, { seg: 11, rows: 8 });
      b.tube([0, 0, 0], [0, -0.52, 0], 0.11, 0.08, S2, { seg: 11 });
      b.tube([0, -0.36, 0], [0, -0.47, 0], 0.105, 0.1, IRON, { seg: 12 });
      b.ball(0, -0.6, 0, 0.11, 0.12, 0.075, S, { seg: 10, rows: 7 });
      claws(b, -0.66, { r: 0.028, len: 0.27, w: 0.052, skin: S, claw: "#1b1411", z: -0.05 });
      return arm(s * 0.5, 1.58, a, b, 0.5, mat, mat);
    });
    legs = [-1, 1].map(s => {
      const g = new Geo();
      g.ball(0, -0.18, 0, 0.16, 0.26, 0.16, S2, { seg: 11, rows: 8 });
      g.tube([0, -0.1, 0], [0, -0.74, 0], 0.13, 0.09, S2, { seg: 11 });
      g.box(0, -0.84, -0.07, 0.19, 0.11, 0.36, S);
      for (let i = 0; i < 3; i++) g.tube([-0.06 + i * 0.06, -0.8, -0.24], [-0.07 + i * 0.07, -0.83, -0.31], 0.024, 0.003, "#1b1411", { seg: 6 });
      return leg(s * 0.19, 0.84, g, mat);
    });
  } else {
    // 鎖縛: 袋をかぶせられた囚人。体じゅうに鎖・右手に鉤（かぎ）
    lean = 0.14;
    sway = 0.07;
    reach = [0.5, 1.75];
    elbow = [0.6, 0.15];
    const R1 = "#3b352c", R2 = "#2e2922", SK = "#6b5c4e", RUST = "#5a3a26";
    const t = new Geo();
    t.tube([0, 0.9, 0], [0, 1.22, 0], 0.17, 0.2, R2, { seg: 12 });
    t.tube([0, 1.22, 0], [0, 1.62, 0.02], 0.2, 0.25, R1, { seg: 12 });
    t.ball(0, 1.62, 0.02, 0.27, 0.12, 0.18, R1, { seg: 13, rows: 8 });
    t.tube([0, 1.66, 0], [0, 1.84, -0.04], 0.075, 0.07, SK, { seg: 10 });
    t.tube([0, 1.74, -0.02], [0, 1.82, -0.03], 0.115, 0.115, RUST, { seg: 14 }); // 首かせ
    put(t, mat);
    const w = new Geo();
    robe(w, [[0.5, 0.27], [0.8, 0.23], [1.0, 0.19]], { N: 20, rag: 0.024, c1: R1, c2: R2, wave: 0.08, flat: 0.85 });
    put(w, cloth);
    const ch = new Geo();
    for (let k = 0; k < 4; k++) {
      // 体に巻いた鎖
      const y = 1.12 + k * 0.13, rad = 0.215 + k * 0.014;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.2832, b = ((i + 1) / 9) * 6.2832;
        chainLine(ch, [Math.sin(a) * rad, y + Math.sin(a + k) * 0.05, Math.cos(a) * rad * 0.86], [Math.sin(b) * rad, y + Math.sin(b + k) * 0.05, Math.cos(b) * rad * 0.86], 0.03, k % 2 ? RUST : "#463a31");
      }
    }
    chainLine(ch, [-0.13, 1.0, -0.2], [-0.18, 0.34, -0.2], 0.03, RUST);
    chainLine(ch, [0.16, 1.02, 0.18], [0.2, 0.22, 0.26], 0.03, "#463a31");
    put(ch, metal);
    head.position.set(0, 1.86, -0.07);
    const h = new Geo();
    h.ball(0, 0.1, 0.045, 0.165, 0.215, 0.16, "#5b4d39", { seg: 16, rows: 12 });
    h.tube([0, 0.3, 0.06], [0.03, 0.4, 0.12], 0.06, 0.02, "#4d412f", { seg: 8 });
    robe(h, [[-0.16, 0.16], [-0.06, 0.15], [0.02, 0.15]], { N: 14, rag: 0.008, c1: "#5b4d39", c2: "#4d412f", wave: 0.05, flat: 0.95 });
    put(h, cloth, head);
    [aL, aR] = [-1, 1].map(s => {
      const a = new Geo();
      a.ball(0, 0, 0, 0.1, 0.09, 0.1, R1, { seg: 11, rows: 7 });
      a.tube([0, 0, 0], [0, -0.28, 0], 0.085, 0.075, R1, { seg: 10 });
      a.tube([0, -0.2, 0], [0, -0.46, 0], 0.062, 0.055, SK, { seg: 10 });
      const b = new Geo();
      b.tube([0, 0, 0], [0, -0.46, 0], 0.056, 0.04, SK, { seg: 9 });
      b.tube([0, -0.36, 0], [0, -0.43, 0], 0.066, 0.066, RUST, { seg: 12 }); // 手かせ
      b.ball(0, -0.52, 0, 0.055, 0.07, 0.045, SK, { seg: 9, rows: 6 });
      claws(b, -0.56, { r: 0.015, len: 0.16, w: 0.03, skin: SK, claw: "#2a211b", z: -0.03 });
      const q = arm(s * 0.31, 1.58, a, b, 0.46, mat, mat);
      const c = new Geo();
      chainLine(c, [0, -0.42, 0.04], [s * 0.04, -0.95, 0.06], 0.03, RUST);
      if (s > 0) hook(c, [0, -0.62, -0.04], [0, -0.86, -0.06]);
      put(c, metal, q.lo);
      return q;
    });
    legs = [-1, 1].map(s => {
      const g = new Geo();
      g.tube([0, 0, 0], [0, -0.5, 0], 0.092, 0.07, R2, { seg: 9 });
      g.tube([0, -0.44, 0], [0, -0.86, 0], 0.052, 0.04, SK, { seg: 9 });
      g.tube([0, -0.74, 0], [0, -0.82, 0], 0.062, 0.062, RUST, { seg: 12 });
      g.box(0, -0.91, -0.05, 0.095, 0.06, 0.25, SK);
      return leg(s * 0.11, 0.92, g, mat);
    });
  }

  let ph = 0;
  let rage = 0;
  let act = 0;
  let flinch = 0;
  let alpha = 1;
  const setAlpha = v => {
    alpha = v;
    for (const m of mats) m.uniforms.uAlpha.value = v;
  };
  return {
    root,
    kind,
    get alpha() {
      return alpha;
    },
    /** s: { move, chasing, act, cloak, lit, throwing }, v: 速さ, camDist: 見ている人との距離 */
    update(dt, s, v, camDist) {
      const now = performance.now() / 1000;
      const k = (x, to, sp) => x + (to - x) * Math.min(1, dt * sp);
      ph += dt * (2 + v * 1.9) * (s.move ? 1 : 0);
      rage = k(rage, s.chasing ? 1 : 0, 3);
      act = k(act, s.act || s.throwing ? 1 : 0, 9);
      flinch = k(flinch, s.lit ? 1 : 0, 10);
      const w = s.move ? 1 : 0;
      if (float) {
        body.position.y = 0.04 + Math.sin(now * 1.4) * 0.05;
        body.rotation.z = Math.sin(now * 0.9) * 0.04;
        trail.forEach((q, i) => {
          q.rotation.x = -0.12 - w * 0.35 + Math.sin(now * 2.2 + i * 1.3) * 0.16;
          q.rotation.z = Math.sin(now * 1.7 + i) * 0.1;
        });
      } else {
        body.position.y = Math.abs(Math.sin(ph)) * (kind === "goura" ? 0.09 : 0.06) * w;
        body.rotation.z = Math.sin(ph) * sway * w;
      }
      body.rotation.x = -lean - rage * 0.2 + flinch * 0.34;
      const st = kind === "kagenui" ? 0.85 : 0.7;
      legs.forEach((q, i) => (q.rotation.x = Math.sin(ph) * (i ? -1 : 1) * st * w + (kind === "kagenui" ? 0.1 : 0)));
      const shield = flinch; // まぶしくて左腕で顔をかばう
      const sw = Math.sin(ph) * 0.3 * w;
      const up = Math.max(rage, act);
      aL.up.rotation.x = sw + up * (reach[0] + Math.sin(now * 7) * 0.1) * (1 - flinch) + shield * 0.95;
      aR.up.rotation.x = -sw + up * (reach[1] + Math.sin(now * 6.1) * 0.1) * (1 - flinch) + shield * 0.35;
      if (s.throwing) aR.up.rotation.x = 1.55;
      aL.lo.rotation.x = 0.15 + up * elbow[0] * (1 - flinch) + shield * 1.7;
      aR.lo.rotation.x = 0.15 + up * elbow[1] * (s.throwing ? 0 : 1) * (1 - flinch) + shield * 0.5;
      aL.up.rotation.y = -0.95 * shield;
      aL.up.rotation.z = -splay + shield * 0.25;
      aR.up.rotation.z = splay - shield * 0.4;
      const tic = kind !== "kagenui" && kind !== "goura" && Math.sin(now * 1.7) > 0.93 ? Math.sin(now * 60) * 0.22 : 0;
      head.rotation.z = (kind === "kagenui" ? 0 : 0.14 * Math.sin(now * 0.8)) + tic;
      head.rotation.x = lean * 0.8 + rage * 0.16 - flinch * 0.3;
      for (const e of eyes) {
        e.visible = alpha > 0.9;
        e.material.uniforms.uPow.value = (0.8 + rage * 0.8) * (kind === "kagenui" ? 0.45 : 1);
        e.scale.setScalar((0.028 + rage * 0.014 + Math.min(0.09, camDist * 0.004)) * (kind === "kagenui" ? 0.7 : 1));
      }
      // 透明: 近いほど、ゆらぎが見える。照らされるともっと見える
      const to = s.cloak ? (s.lit ? 0.42 : 0.05 + 0.14 * Math.max(0, 1 - camDist / 5.5)) : 1;
      const a = k(alpha, to, s.act ? 2.4 : 5);
      setAlpha(to === 1 && a > 0.97 ? 1 : a);
    },
  };
}

/** 鉤（かぎ） */
export function hook(g, a, b) {
  g.tube(a, b, 0.014, 0.013, "#6f6a62", { seg: 7 });
  const R = 0.075;
  let prev = [b[0], b[1], b[2]];
  for (let i = 1; i <= 9; i++) {
    const t = (i / 9) * 4.0;
    const p = [b[0], b[1] - Math.sin(t) * R, b[2] - R + Math.cos(t) * R];
    g.tube(prev, p, 0.013 - i * 0.0012, 0.0118 - i * 0.0012, "#8b857b", { seg: 7 });
    prev = p;
  }
}

/** 投げた鎖: まっすぐな長い鎖を作っておき、長さの分だけ描く（原点から -z へ） */
export function makeChain(shared, tex, max) {
  const mat = makeMaterial(shared, { map: tex.prop, bump: 0.02, gloss: 1.6 });
  const g = new Geo();
  const step = 0.09;
  const n = Math.ceil(max / step);
  for (let i = 0; i < n; i++) {
    const z = -(i + 0.5) * step, o = i % 2 ? [0, 0.026, 0] : [0.026, 0, 0];
    for (const s of [-1, 1]) g.tube([o[0] * s, o[1] * s, z + 0.045], [o[0] * s, o[1] * s, z - 0.045], 0.0105, 0.0105, i % 3 ? "#5d5048" : "#6b4630", { seg: 4 });
  }
  const geo = g.build();
  const per = geo.index.count / n;
  const line = new THREE.Mesh(geo, mat);
  const t = new Geo();
  hook(t, [0, 0.02, 0], [0, 0, -0.12]);
  const tip = new THREE.Mesh(t.build(), mat);
  tip.scale.setScalar(1.5);
  const root = new THREE.Group();
  root.add(line, tip);
  root.visible = false;
  return {
    root,
    set(x0, z0, x1, z1, y) {
      const L = Math.hypot(x1 - x0, z1 - z0);
      root.visible = L > 0.2;
      root.position.set(x0, y, z0);
      root.rotation.y = Math.atan2(-(x1 - x0), -(z1 - z0));
      geo.setDrawRange(0, Math.min(n, Math.round(L / step)) * per);
      tip.position.z = -L;
    },
    hide() {
      root.visible = false;
    },
  };
}
