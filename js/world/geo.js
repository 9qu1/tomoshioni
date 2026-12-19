// 灯し鬼：形を積みあげる小さな道具（箱・筒・玉・板を1つの形にまとめる）
import * as THREE from "./three.js?v=3f14a01";

export const hex = c => {
  const k = new THREE.Color(c); // 画面の色 → 光の計算用の色
  return [k.r, k.g, k.b];
};

export class Geo {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.i = [];
    this.ox = this.oy = this.oz = 0;
    this.cs = 1;
    this.sn = 0;
  }
  /** これから足す形の置き場所と向き（縦軸まわり） */
  at(x, y, z, a = 0) {
    this.ox = x;
    this.oy = y;
    this.oz = z;
    this.cs = Math.cos(a);
    this.sn = Math.sin(a);
    return this;
  }
  v(x, y, z, nx, ny, nz, u, v, c, glow) {
    const { cs, sn } = this;
    this.p.push(this.ox + x * cs + z * sn, this.oy + y, this.oz - x * sn + z * cs);
    this.n.push(nx * cs + nz * sn, ny, -nx * sn + nz * cs);
    this.u.push(u, v);
    this.c.push(c[0], c[1] + (glow ? 2 : 0), c[2]);
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d, n, uv, col, glow) {
    const i = this.v(...a, ...n, uv[0], uv[1], col, glow);
    this.v(...b, ...n, uv[2], uv[1], col, glow);
    this.v(...c, ...n, uv[2], uv[3], col, glow);
    this.v(...d, ...n, uv[0], uv[3], col, glow);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** まんなか (x,z)・下の高さ y の箱。s=絵の大きさ（1m あたり） */
  box(x, y, z, w, h, d, col, { s = 0.6, glow = false, skip = "", tilt = 0, uv = null } = {}) {
    const c = typeof col === "string" || typeof col === "number" ? hex(col) : col;
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const t = tilt; // 上を前（+z）にずらす
    const q = (a, b) => uv || [0.1, 0.1, 0.1 + a * s, 0.1 + b * s];
    if (!skip.includes("f")) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1 + t], [x0, y1, z1 + t], [0, 0, 1], q(w, h), c, glow);
    if (!skip.includes("b")) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0 + t], [x1, y1, z0 + t], [0, 0, -1], q(w, h), c, glow);
    if (!skip.includes("r")) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0 + t], [x1, y1, z1 + t], [1, 0, 0], q(d, h), c, glow);
    if (!skip.includes("l")) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1 + t], [x0, y1, z0 + t], [-1, 0, 0], q(d, h), c, glow);
    if (!skip.includes("t")) this.quad([x0, y1, z1 + t], [x1, y1, z1 + t], [x1, y1, z0 + t], [x0, y1, z0 + t], [0, 1, 0], q(w, d), c, glow);
    if (!skip.includes("u")) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], q(w, d), c, glow);
    return this;
  }
  /** 2点をつなぐ筒。r0→r1 で先細り */
  tube(a, b, r0, r1, col, { seg = 8, glow = false, cap = true } = {}) {
    const c = typeof col === "string" || typeof col === "number" ? hex(col) : col;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L = Math.hypot(...d) || 1;
    const w = d.map(v => v / L);
    const h = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]];
    const ul = Math.hypot(...u);
    u = u.map(v => v / ul);
    const t = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const ring = (p, r, v) => {
      const out = [];
      for (let k = 0; k <= seg; k++) {
        const g = (k / seg) * Math.PI * 2;
        const n = [0, 1, 2].map(j => u[j] * Math.cos(g) + t[j] * Math.sin(g));
        out.push(this.v(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n, k / seg, v, c, glow));
      }
      return out;
    };
    const A = ring(a, r0, 0.1), B = ring(b, r1, 0.1 + L * 0.6);
    for (let k = 0; k < seg; k++) this.i.push(A[k], B[k + 1], B[k], A[k], A[k + 1], B[k + 1]);
    if (cap) {
      for (const [p, r, s] of [[a, r0, -1], [b, r1, 1]]) {
        if (r < 0.002) continue;
        const m = this.v(...p, ...w.map(v => v * s), 0.5, 0.5, c, glow);
        const e = [];
        for (let k = 0; k <= seg; k++) {
          const g = (k / seg) * Math.PI * 2;
          const n = [0, 1, 2].map(j => u[j] * Math.cos(g) + t[j] * Math.sin(g));
          e.push(this.v(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...w.map(v => v * s), 0.5 + n[0] * 0.2, 0.5 + n[1] * 0.2, c, glow));
        }
        for (let k = 0; k < seg; k++) s > 0 ? this.i.push(m, e[k], e[k + 1]) : this.i.push(m, e[k + 1], e[k]);
      }
    }
    return this;
  }
  /** 玉（つぶせる） */
  ball(x, y, z, rx, ry, rz, col, { seg = 12, rows = 8, glow = false, from = 0, to = 1 } = {}) {
    const c = typeof col === "string" || typeof col === "number" ? hex(col) : col;
    const g = [];
    for (let r = 0; r <= rows; r++) {
      const th = (from + (to - from) * (r / rows)) * Math.PI;
      const row = [];
      for (let k = 0; k <= seg; k++) {
        const ph = (k / seg) * Math.PI * 2;
        const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const m = [n[0] / rx, n[1] / ry, n[2] / rz];
        const l = Math.hypot(...m) || 1;
        row.push(this.v(x + n[0] * rx, y + n[1] * ry, z + n[2] * rz, m[0] / l, m[1] / l, m[2] / l, k / seg, r / rows, c, glow));
      }
      g.push(row);
    }
    for (let r = 0; r < rows; r++) for (let k = 0; k < seg; k++) this.i.push(g[r][k], g[r][k + 1], g[r + 1][k + 1], g[r][k], g[r + 1][k + 1], g[r + 1][k]);
    return this;
  }
  get empty() {
    return !this.i.length;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}
