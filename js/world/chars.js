// 灯し鬼：修理する人の模型（自作）。体の部品を箱と筒で作り、歩き・修理の動きをつける（鬼は oni.js）
import * as THREE from "./three.js?v=93d102f";
import { Geo, hex } from "./geo.js?v=93d102f";
import { makeMaterial, makeGlowMaterial, makeBeamMaterial } from "./shader.js?v=93d102f";

const part = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo.build(), mat);
  m.position.set(x, y, z);
  return m;
};

const mul = (c, k) => hex(c).map(v => v * k);

/** 修理する人（前は -z）。color はヘルメットと肩・背中の色 */
export function makeFixer(shared, tex, color) {
  const white = tex.white;
  const mat = makeMaterial(shared, { map: tex.prop, bump: 0.012, gloss: 0.18 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const C = "#39424a", C2 = "#2b3238", V = mul(color, 0.62), V2 = mul(color, 0.4), SKIN = "#8a6a55", BOOT = "#121314", TAPE = "#b9bdb2";

  const t = new Geo();
  t.tube([0, 0.86, 0], [0, 1.12, 0], 0.15, 0.165, C, { seg: 12 });
  t.tube([0, 1.12, 0], [0, 1.4, 0.01], 0.165, 0.185, C, { seg: 12 });
  t.ball(0, 1.4, 0.01, 0.186, 0.1, 0.15, C2, { seg: 12, rows: 6 });
  // 反射ベスト: 色は背中と肩ひもだけ
  t.box(0, 1.08, 0.15, 0.27, 0.34, 0.05, V);
  t.box(0, 1.2, 0.178, 0.27, 0.045, 0.006, TAPE);
  for (const x of [-0.1, 0.1]) {
    t.box(x, 1.06, -0.155, 0.06, 0.38, 0.05, V);
    t.box(x, 1.06, -0.182, 0.022, 0.38, 0.004, TAPE);
    t.tube([x, 1.42, -0.14], [x, 1.47, 0.02], 0.032, 0.032, V2, { seg: 6 });
    t.tube([x, 1.47, 0.02], [x, 1.4, 0.16], 0.032, 0.032, V2, { seg: 6 });
  }
  t.tube([0, 0.85, 0], [0, 0.92, 0], 0.168, 0.168, "#3d2a19", { seg: 12 });
  t.box(0.17, 0.72, 0.02, 0.07, 0.2, 0.13, "#3d2a19");
  t.box(-0.175, 0.74, 0.0, 0.06, 0.17, 0.11, "#3d2a19");
  t.tube([0.19, 0.86, -0.02], [0.2, 0.98, -0.03], 0.012, 0.012, "#8c8f8c", { seg: 6 });
  t.tube([0, 1.44, 0.005], [0, 1.54, -0.005], 0.062, 0.056, SKIN, { seg: 10 });
  t.tube([0, 1.43, 0.01], [0, 1.485, 0.005], 0.09, 0.075, C2, { seg: 12 });
  body.add(part(t, mat));

  const hg = new Geo();
  hg.ball(0, 0.085, 0, 0.088, 0.118, 0.102, SKIN, { seg: 16, rows: 12 });
  hg.ball(0, 0.05, -0.012, 0.08, 0.075, 0.1, "#6f7674", { seg: 14, rows: 8 }); // 防じんマスク
  for (const x of [-0.045, 0.045]) hg.tube([x, 0.03, -0.085], [x * 1.25, 0.022, -0.125], 0.026, 0.028, "#3a3f3f", { seg: 10 });
  hg.tube([-0.052, 0.108, -0.088], [0.052, 0.108, -0.088], 0.026, 0.026, "#1a1f22", { seg: 10 }); // ゴーグル
  hg.ball(0, 0.145, 0.004, 0.122, 0.112, 0.138, V, { seg: 18, rows: 10, to: 0.52 });
  hg.tube([0, 0.137, 0.002], [0, 0.147, 0.002], 0.136, 0.126, V2, { seg: 18 });
  hg.box(0, 0.138, -0.15, 0.17, 0.012, 0.07, V2, { tilt: 0.005 });
  hg.box(0, 0.2, 0, 0.03, 0.062, 0.2, V2);
  hg.box(0, 0.165, -0.142, 0.056, 0.048, 0.03, "#1c2022");
  const head = part(hg, mat, 0, 1.53, 0);
  body.add(head);

  const limb = (len, r0, r1, col, end) => {
    const g = new Geo();
    g.tube([0, 0, 0], [0, -len, 0], r0, r1, col, { seg: 8 });
    end(g, -len);
    return g;
  };
  const arm = s => {
    const up = part(limb(0.28, 0.06, 0.052, C, g => g.ball(0, 0, 0, 0.068, 0.068, 0.068, C2, { seg: 8, rows: 6 })), mat, s * 0.235, 1.4, 0);
    const lo = part(limb(0.26, 0.052, 0.042, C, (g, y) => g.ball(0, y - 0.04, 0, 0.048, 0.06, 0.05, "#4d4a41", { seg: 8, rows: 6 })), mat, 0, -0.28, 0);
    up.add(lo);
    body.add(up);
    return { up, lo };
  };
  const leg = s => {
    const up = part(limb(0.42, 0.088, 0.07, C2, () => {}), mat, s * 0.095, 0.86, 0);
    const lo = part(limb(0.4, 0.07, 0.055, C2, (g, y) => {
      g.box(0, y - 0.05, -0.04, 0.1, 0.1, 0.26, BOOT);
    }), mat, 0, -0.42, 0);
    up.add(lo);
    body.add(up);
    return { up, lo };
  };
  const aL = arm(-1), aR = arm(1), lL = leg(-1), lR = leg(1);

  // 懐中電灯
  const fg = new Geo();
  fg.tube([0, 0, 0.1], [0, 0, -0.1], 0.02, 0.022, "#1d2022", { seg: 8 });
  fg.tube([0, 0, -0.1], [0, 0, -0.16], 0.024, 0.038, "#2b2f31", { seg: 10 });
  fg.tube([0, 0, -0.161], [0, 0, -0.163], 0.034, 0.034, [1, 0.95, 0.8], { seg: 10, glow: true });
  const flash = new THREE.Mesh(fg.build(), makeMaterial(shared, { map: white, bump: 0, glow: 3 }));
  flash.position.set(0, -0.3, -0.02);
  flash.rotation.x = -Math.PI / 2;
  aR.lo.add(flash);
  const beamGeo = new THREE.ConeGeometry(1.15, 4.2, 20, 1, true);
  beamGeo.translate(0, -2.1, 0);
  const beam = new THREE.Mesh(beamGeo, makeBeamMaterial());
  beam.rotation.x = Math.PI / 2; // 先が原点・-z へひろがる
  const beamHold = new THREE.Group();
  beamHold.add(beam);
  root.add(beamHold);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeGlowMaterial());
  glow.material.uniforms.uCol.value.set(1, 0.94, 0.8);
  glow.scale.setScalar(0.35);
  root.add(glow);

  let ph = 0;
  let crouch = 0;
  let fixK = 0;
  return {
    root,
    head,
    /** s: { move, sneak, fix, light, chased, pitch }, v: 進んだ速さ m/s */
    update(dt, s, v, camDist) {
      const run = Math.min(1, v / 4);
      ph += dt * (3 + v * 2.1) * (s.move ? 1 : 0);
      const w = s.move ? 1 : 0;
      const sw = Math.sin(ph) * 0.75 * run * w;
      crouch += ((s.sneak ? 1 : 0) - crouch) * Math.min(1, dt * 8);
      fixK += ((s.fix ? 1 : 0) - fixK) * Math.min(1, dt * 8);
      body.position.y = -0.16 * crouch + Math.abs(Math.cos(ph)) * 0.04 * run * w;
      body.rotation.x = -0.1 * run * w - 0.32 * crouch;
      lL.up.rotation.x = sw + 0.5 * crouch;
      lR.up.rotation.x = -sw + 0.5 * crouch;
      lL.lo.rotation.x = -Math.max(0, -Math.sin(ph - 0.6)) * 1.1 * run * w - 0.7 * crouch;
      lR.lo.rotation.x = -Math.max(0, Math.sin(ph - 0.6)) * 1.1 * run * w - 0.7 * crouch;
      const now = performance.now() / 1000;
      const tw = Math.sin(now * 9) * 0.12;
      aL.up.rotation.x = -sw * 0.9 * (1 - fixK) + fixK * (1.25 + tw);
      aL.lo.rotation.x = 0.35 + 0.5 * run * w * (1 - fixK) + fixK * 0.5;
      aR.up.rotation.x = (0.75 + (s.pitch || 0) * 0.6) * (1 - fixK) + fixK * (1.3 - tw);
      aR.lo.rotation.x = 0.8 * (1 - fixK) + fixK * 0.45;
      aL.up.rotation.z = -0.08 + fixK * 0.2;
      aR.up.rotation.z = 0.08 - fixK * 0.2;
      head.rotation.x = (s.pitch || 0) * 0.6 + body.rotation.x * -0.8;
      const on = s.light && !s.fix;
      beamHold.visible = glow.visible = on;
      flash.visible = !s.fix;
      if (on) {
        // 光の出る場所を、手の懐中電灯の先に合わせる
        flash.updateWorldMatrix(true, false);
        root.worldToLocal(beamHold.position.set(0, 0, -0.17).applyMatrix4(flash.matrixWorld));
        beamHold.rotation.x = s.pitch || 0;
        beam.material.uniforms.uPow.value = 1;
        glow.position.copy(beamHold.position);
        glow.material.uniforms.uPow.value = 0.6;
        glow.scale.setScalar(0.22 + Math.min(0.5, camDist * 0.02));
      }
    },
    flashPos: out => out.copy(beamHold.position),
  };
}
