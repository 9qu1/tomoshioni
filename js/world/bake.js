// 灯し鬼：光の下ごしらえ（試合の始めに1回だけ）
//   ・上から見た地図の上に「その場所から、その明かりが見えるか」を塗っておく（壁で止まる・扉からもれる）
//     → 明かりが何個ついても、描くときの重さが変わらない
//   ・「いちばん近い壁までの距離」の表も作る（懐中電灯の影を、描くときにたどって出すため）
import * as THREE from "./three.js?v=25462a3";

const SD = 8; // 距離の表: 1m に8目
const SL = 6; // 明かりの表: 1m に6目
export const SDF_MAX = 4; // m

function distField(map, want, res, max) {
  const w = map.W * res, h = map.H * res;
  const d = new Float32Array(w * h).fill(max);
  for (const s of map.solids) {
    if (!want(s)) continue;
    const x0 = Math.max(0, Math.floor((s.x0 - max) * res)), x1 = Math.min(w, Math.ceil((s.x1 + max) * res));
    const z0 = Math.max(0, Math.floor((s.z0 - max) * res)), z1 = Math.min(h, Math.ceil((s.z1 + max) * res));
    for (let z = z0; z < z1; z++) {
      const wz = (z + 0.5) / res;
      const dz = Math.max(s.z0 - wz, wz - s.z1);
      for (let x = x0; x < x1; x++) {
        const wx = (x + 0.5) / res;
        const dx = Math.max(s.x0 - wx, wx - s.x1);
        const v = dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
        const k = z * w + x;
        if (v < d[k]) d[k] = v;
      }
    }
  }
  return { d, w, h, res };
}

function tex(data, w, h, linear = true) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/**
 * lights: [{x,z,r}]（12個まで）。windows: [{x,z,nx,nz,w}]
 * 返り値: { maps: [A,B,C]（4つずつの見え方）, aux（月・床の影・距離の表） }
 */
export function bakeLights(map, lights, windows) {
  const wall = distField(map, s => s.wall && s.gate === undefined, SD, SDF_MAX);
  const sdAt = (x, z) => {
    const ix = Math.floor(x * SD), iz = Math.floor(z * SD);
    return ix < 0 || iz < 0 || ix >= wall.w || iz >= wall.h ? 0 : wall.d[iz * wall.w + ix];
  };
  const lw = map.W * SL, lh = map.H * SL;
  const maps = [];
  const J = [[0, 0], [0.22, 0.13], [-0.2, 0.17], [0.05, -0.25]];
  for (let g = 0; g < 3; g++) {
    const data = new Uint8Array(lw * lh * 4);
    for (let c = 0; c < 4; c++) {
      const l = lights[g * 4 + c];
      if (!l) continue;
      const x0 = Math.max(0, Math.floor((l.x - l.r) * SL)), x1 = Math.min(lw, Math.ceil((l.x + l.r) * SL));
      const z0 = Math.max(0, Math.floor((l.z - l.r) * SL)), z1 = Math.min(lh, Math.ceil((l.z + l.r) * SL));
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const px = (x + 0.5) / SL, pz = (z + 0.5) / SL;
        const dd = Math.hypot(px - l.x, pz - l.z);
        if (dd > l.r) continue;
        const s0 = sdAt(px, pz);
        if (s0 <= -0.02) continue;
        let sum = 0;
        for (const [jx, jz] of J) {
          const dx = l.x + jx - px, dz = l.z + jz - pz;
          const len = Math.hypot(dx, dz) || 1;
          const ux = dx / len, uz = dz / len;
          let t = 0.09;
          let vis = 1;
          for (let i = 0; i < 40 && t < len - 0.1; i++) {
            const d = sdAt(px + ux * t, pz + uz * t);
            if (d < 0.015) {
              vis = 0;
              break;
            }
            t += Math.max(0.08, d * 0.95);
          }
          sum += vis;
        }
        data[(z * lw + x) * 4 + c] = (sum / J.length) * 255;
      }
    }
    maps.push(tex(data, lw, lh));
  }

  // 月・床の影・距離の表
  const full = distField(map, s => s.see && s.gate === undefined, SD, SDF_MAX);
  const near = distField(map, s => s.wall || s.prop, SD, 0.8);
  const aux = new Uint8Array(full.w * full.h * 4);
  for (let z = 0; z < full.h; z++) for (let x = 0; x < full.w; x++) {
    const k = z * full.w + x;
    const px = (x + 0.5) / SD, pz = (z + 0.5) / SD;
    const r = map.regionAt(px, pz);
    let moon = r.open ? 255 : 0;
    aux[k * 4] = moon;
    aux[k * 4 + 1] = Math.max(0, Math.min(1, 0.3 + Math.max(0, near.d[k]) * 1.5)) * 255;
    aux[k * 4 + 2] = (Math.max(0, Math.min(SDF_MAX, full.d[k])) / SDF_MAX) * 255;
    aux[k * 4 + 3] = 255;
  }
  // 窓からの月あかり（床にのびる四角）
  for (const w of windows) {
    const R = 5;
    const x0 = Math.max(0, Math.floor((w.x - R) * SD)), x1 = Math.min(full.w, Math.ceil((w.x + R) * SD));
    const z0 = Math.max(0, Math.floor((w.z - R) * SD)), z1 = Math.min(full.h, Math.ceil((w.z + R) * SD));
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const dx = (x + 0.5) / SD - w.x, dz = (z + 0.5) / SD - w.z;
      const d = dx * w.nx + dz * w.nz;
      if (d < 0.1 || d > 4.2) continue;
      const s = Math.abs(-dx * w.nz + dz * w.nx - d * 0.35);
      const half = w.w / 2 + d * 0.06;
      // まんなかの桟の影
      const bar = s < 0.05 ? 0.4 : 1;
      const v = Math.max(0, Math.min(1, (half - s) * 5)) * Math.min(1, d * 2) * Math.max(0, 1 - d / 4.2) * bar;
      const k = (z * full.w + x) * 4;
      if (v * 200 > aux[k]) aux[k] = v * 200;
    }
  }
  return { maps, aux: tex(aux, full.w, full.h) };
}
