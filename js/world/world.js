// 灯し鬼：3D の世界（建物・明かり・人と鬼・仕上げ）。遊びの決まりは play.js、ここは「見せる」だけ
import * as THREE from "./three.js?v=4ea60ee";
import { getMap } from "../shared/maps.js?v=4ea60ee";
import { COLORS, CHAIN, KINDS } from "../shared/rules.js?v=4ea60ee";
import { buildWorld } from "./build.js?v=4ea60ee";
import { bakeLights } from "./bake.js?v=4ea60ee";
import { loadTextures, signAtlas } from "./tex.js?v=4ea60ee";
import { makeShared, makeMaterial, makeDepthMaterial, makeGlowMaterial, makePost, N_LIGHT, N_FLASH } from "./shader.js?v=4ea60ee";
import { makeFixer } from "./chars.js?v=4ea60ee";
import { makeOni, makeChain, hook } from "./oni.js?v=4ea60ee";
import { Geo } from "./geo.js?v=4ea60ee";

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  renderer.setClearColor(0x000000, 1);
  const camera = new THREE.PerspectiveCamera(72, 1, 0.06, 90);
  camera.rotation.order = "YXZ";
  const shared = makeShared();
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const post = makePost();
  post.uniforms.tex.value = rt.texture;
  const postScene = new THREE.Scene();
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let scene = null;
  let handScene = null;
  let map = null;
  let lamps = []; // { l, tube, glow, led, p, done, at }
  let gates = [];
  let actors = []; // プレイヤーの番号 → { kind, rig, seen, ... }
  let hand = null;
  let dust = null;
  let chain = null;
  let chainTo = null;
  let kind = null;
  let oniAt = -1; // 鬼の番号
  let textures = null;
  let open = 0;
  let openT = 0;
  let black = false;
  let dark = 0;
  let isOni = false;
  let W = 1, H = 1;
  let scale = 1;
  let quality = "auto";
  const fx = { red: 0, hurt: 0, exp: 1, mist: 0 };
  const slow = { t: 0, n: 0 };
  const tmp = new THREE.Vector3();

  function resize() {
    W = Math.max(2, canvas.clientWidth || innerWidth);
    H = Math.max(2, canvas.clientHeight || innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, quality === "high" ? 2 : 1.5);
    const cap = quality === "high" ? 4.2e6 : quality === "low" ? 0.6e6 : 2.1e6;
    let k = dpr * scale;
    k *= Math.min(1, Math.sqrt(cap / (W * H * k * k)));
    const w = Math.round(W * k), h = Math.round(H * k);
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    rt.setSize(w, h);
    post.uniforms.uRes.value.set(w, h);
    camera.aspect = W / H;
    // 縦長の画面では、横が狭くなりすぎないように
    camera.fov = W < H ? 86 : 72;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);

  function dispose() {
    for (const s of [scene, handScene]) s?.traverse(o => {
      o.geometry?.dispose();
      if (o.material && o.material !== post) o.material.dispose();
    });
    for (const k of ["tA", "tB", "tC", "tD"]) {
      shared[k].value?.dispose();
      shared[k].value = null;
    }
    scene = handScene = null;
    lamps = [];
    actors = [];
    gates = [];
    hand = null;
    chain = null;
    chainTo = null;
    kind = null;
  }

  /** players: view の players。me: 自分の番号 */
  async function load({ mapId, lampIdx, players, me }) {
    dispose();
    map = getMap(mapId);
    isOni = players[me]?.role === "oni";
    textures = await loadTextures(mapId, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    await new Promise(r => setTimeout(r, 0));
    scene = new THREE.Scene();
    handScene = new THREE.Scene();
    const built = buildWorld(map, lampIdx);

    // 材料ごとに1つの形。先に全部の奥行きだけを塗る
    const MAT = {
      wall: { bump: 0.09, gloss: 0.08 }, wains: { bump: 0.07, gloss: 0.5, tint: [0.62, 0.78, 0.84] }, tile: { bump: 0.05, gloss: 0.9 }, floor: { bump: 0.05, gloss: mapId === "hospital" ? 1.1 : 0.7 },
      wood: { bump: 0.07, gloss: 0.5, tint: [0.6, 0.82, 0.9] }, ceil: { bump: 0.05, gloss: 0 }, ground: { bump: 0.1, gloss: 0 }, prop: { bump: 0.02, gloss: 0.35 },
    };
    const depth = makeDepthMaterial();
    for (const [k, g] of Object.entries(built.geos)) {
      if (g.empty) continue;
      const geo = g.build();
      const pre = new THREE.Mesh(geo, depth);
      pre.renderOrder = -2;
      const m = new THREE.Mesh(geo, makeMaterial(shared, { map: textures[k] || textures.prop, ...MAT[k] }));
      m.renderOrder = 0;
      scene.add(pre, m);
      pre.frustumCulled = m.frustumCulled = false;
    }
    // 札・黒板の字
    const atlas = signAtlas(built.signs);
    for (const kind of ["room", "exit", "chalk"]) {
      const g = new Geo();
      for (const s of built.signs) {
        if ((s.kind || "room") !== kind) continue;
        const c = kind === "exit" ? [0.6, 0.6, 0.6] : [1, 1, 1];
        const sheet = (a, d) => g.at(s.x + Math.sin(a) * d, s.y, s.z + Math.cos(a) * d, a).quad([-s.w / 2, -s.h / 2, 0], [s.w / 2, -s.h / 2, 0], [s.w / 2, s.h / 2, 0], [-s.w / 2, s.h / 2, 0], [0, 0, 1], s.uv, c);
        sheet(s.a, 0.014);
        if (!s.flat) sheet(s.a + Math.PI, 0.014);
        if (kind !== "chalk") {
          // 札の厚み
        }
      }
      if (!g.empty) scene.add(new THREE.Mesh(g.build(), makeMaterial(shared, { map: atlas, bump: 0, gloss: 0.2, tint: 0xffffff })));
    }

    // 光の表
    const R = 16;
    const lights = built.lampNodes.map(n => ({ x: n.l.lx, z: n.l.lz, r: R }));
    while (lights.length < 10) lights.push(null);
    for (const e of map.exits) lights.push({ x: e.ix, z: e.iz, r: R });
    const baked = bakeLights(map, lights, built.windows);
    shared.tA.value = baked.maps[0];
    shared.tB.value = baked.maps[1];
    shared.tC.value = baked.maps[2];
    shared.tD.value = baked.aux;
    shared.uSize.value.set(map.W, map.H);

    // 明かりの光る管・にじみ・箱のランプ
    lamps = built.lampNodes.map(({ l, a }, i) => {
      const g = new Geo();
      g.at(0, 0, 0, 0).tube([-0.6, 0, 0], [0.6, 0, 0], 0.024, 0.024, [1, 1, 1], { seg: 8, glow: true });
      const tube = new THREE.Mesh(g.build(), makeMaterial(shared, { map: textures.white, bump: 0, glow: 0 }));
      tube.position.set(l.lx, l.ly - 0.03, l.lz);
      tube.rotation.y = a;
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeGlowMaterial());
      glow.position.set(l.lx, l.ly - 0.05, l.lz);
      glow.scale.set(2.1, 1.5, 1);
      const lg = new Geo();
      lg.box(0, 0, 0, 0.07, 0.07, 0.03, [1, 1, 1], { glow: true });
      const led = new THREE.Mesh(lg.build(), makeMaterial(shared, { map: textures.white, bump: 0, glow: 1 }));
      led.position.set(l.x + l.fx * 0.2 + l.fz * 0.18, 1.7, l.z + l.fz * 0.2 - l.fx * 0.18);
      led.rotation.y = a;
      const ledGlow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeGlowMaterial());
      ledGlow.position.copy(led.position).add(tmp.set(l.fx * 0.05, 0, l.fz * 0.05));
      ledGlow.scale.setScalar(0.16);
      scene.add(tube, glow, led, ledGlow);
      shared.uLPos.value[i].set(l.lx, l.ly - 0.08, l.lz);
      return { l, tube, glow, led, ledGlow, p: 0, done: false, at: 0, v: 0, seed: i * 17.3 + 3, work: false };
    });
    map.exits.forEach((e, i) => shared.uLPos.value[10 + i].set(e.ix, 2.3, e.iz));

    gates = built.gates.map(({ e, leaves }) => leaves.map((g, k) => {
      const s = k ? 1 : -1;
      const m = new THREE.Mesh(g.build(), makeMaterial(shared, { map: textures.prop, bump: 0.02, gloss: 0.5 }));
      const v = e.axis === "v";
      m.position.set(v ? e.line : e.c + (s * e.w) / 2, 0, v ? e.c - (s * e.w) / 2 : e.line);
      m.rotation.y = v ? Math.PI / 2 : 0;
      scene.add(m);
      return { m, base: m.rotation.y, s, out: e.out, v };
    }));
    open = 0;

    // 人と鬼
    actors = players.map(p => {
      if (p.i === me) return { me: true };
      if (p.role === "oni") return { rig: null, oni: true }; // どの鬼かが分かってから setKind で作る
      const rig = makeFixer(shared, textures, COLORS[p.color] || COLORS[0]);
      rig.root.visible = false;
      scene.add(rig.root);
      return { rig, oni: false };
    });

    oniAt = players.findIndex(p => p.role === "oni");
    chain = makeChain(shared, textures, Math.max(...CHAIN.range));
    scene.add(chain.root);

    // 自分の手（鬼の手は、鬼の種類が決まってから）
    if (!isOni) {
      hand = makeHand();
      handScene.add(hand.root);
    }

    // ほこり
    const N = 420;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) pos[i] = Math.random() * 8;
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    dust = new THREE.Points(
      dg,
      new THREE.ShaderMaterial({
        uniforms: { uCam: shared.uCam, uTime: shared.uTime, uFPos: shared.uFPos, uFDir: shared.uFDir, uFPow: shared.uFPow },
        vertexShader: `
          uniform vec3 uCam; uniform float uTime; uniform vec3 uFPos[${N_FLASH}]; uniform vec3 uFDir[${N_FLASH}]; uniform float uFPow[${N_FLASH}];
          varying float vA;
          void main() {
            vec3 p = position + vec3(sin(uTime * 0.2 + position.z * 3.0), uTime * -0.05 + sin(uTime * 0.3 + position.x * 2.0) * 0.2, cos(uTime * 0.17 + position.y * 3.0)) * 0.6;
            p = mod(p - uCam, 8.0) - 4.0 + uCam;
            vec3 d = p - uFPos[0];
            float r = length(d);
            float k = dot(d / max(r, 0.01), uFDir[0]);
            vA = uFPow[0] * smoothstep(0.86, 0.97, k) * smoothstep(4.0, 1.0, r) * smoothstep(0.25, 0.7, r);
            vec4 q = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * q;
            gl_PointSize = clamp(5.0 / -q.z, 1.0, 5.0);
          }`,
        fragmentShader: "varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0,0.95,0.85) * vA * 0.28 * smoothstep(0.5, 0.1, d), 1.0); }",
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    dust.frustumCulled = false;
    scene.add(dust);

    resize();
    renderer.compile(scene, camera);
    return map;
  }

  function makeHand() {
    const own = { ...shared, uAmb: { value: isOni ? new THREE.Vector3(0.05, 0.05, 0.055) : new THREE.Vector3(0.1, 0.11, 0.13) }, uFPow: { value: new Array(N_FLASH).fill(0) } }; // 自分の光では照らさない
    const root = new THREE.Group();
    const mat = makeMaterial(own, { map: textures.white, bump: 0, gloss: 0.3, glow: 0.6 });
    if (!isOni) {
      const g = new Geo();
      // うで → 手首 → 手の甲 → 筒をにぎる4本の指と親指
      const GL = "#4d4a41", GL2 = "#3f3c35";
      g.tube([0.11, -0.24, 0.42], [0.03, -0.055, 0.1], 0.05, 0.036, "#2b3440", { seg: 12 });
      g.tube([0.034, -0.062, 0.11], [0.022, -0.038, 0.07], 0.041, 0.036, GL2, { seg: 12 });
      g.ball(0.016, -0.022, 0.03, 0.034, 0.028, 0.048, GL, { seg: 12, rows: 8 });
      for (let i = 0; i < 4; i++) {
        const z = 0.045 - i * 0.021;
        const a = [0.03, -0.012, z], k = [0.028, 0.022, z - 0.004], t = [0.002, 0.034, z - 0.006], e = [-0.019, 0.018, z - 0.004];
        g.tube(a, k, 0.0105, 0.0105, GL, { seg: 8 });
        g.ball(...k, 0.0112, 0.0112, 0.0112, GL2, { seg: 8, rows: 6 });
        g.tube(k, t, 0.0102, 0.0096, GL, { seg: 8 });
        g.ball(...t, 0.0102, 0.0102, 0.0102, GL2, { seg: 8, rows: 6 });
        g.tube(t, e, 0.0096, 0.0085, GL, { seg: 8 });
        g.ball(...e, 0.009, 0.009, 0.009, GL, { seg: 8, rows: 6 });
      }
      g.tube([-0.012, -0.02, 0.05], [-0.027, 0.004, 0.005], 0.013, 0.011, GL, { seg: 8 });
      g.tube([-0.027, 0.004, 0.005], [-0.02, 0.02, -0.03], 0.011, 0.0095, GL, { seg: 8 });
      g.ball(-0.02, 0.02, -0.03, 0.01, 0.01, 0.01, GL, { seg: 8, rows: 6 });
      g.tube([0, 0.008, 0.1], [0, 0.008, -0.1], 0.0175, 0.0175, "#15181a", { seg: 16 });
      for (let i = 0; i < 5; i++) g.tube([0, 0.008, -0.045 - i * 0.012], [0, 0.008, -0.05 - i * 0.012], 0.0188, 0.0188, "#23272a", { seg: 16 });
      g.tube([0, 0.008, -0.1], [0, 0.008, -0.135], 0.0185, 0.031, "#1d2123", { seg: 18 });
      g.tube([0, 0.008, -0.135], [0, 0.008, -0.165], 0.031, 0.032, "#2a2f31", { seg: 18 });
      g.tube([0, 0.008, -0.1655], [0, 0.008, -0.1665], 0.028, 0.028, [1, 0.96, 0.85], { seg: 16, glow: true });
      const m = new THREE.Mesh(g.build(), mat);
      root.add(m);
      return { root, base: [0.21, -0.2, -0.4], kind: "fix" };
    }
    // 鬼の手（種類ごとに色と太さがちがう）
    const H = {
      hannya: { skin: "#6d6258", sleeve: "#1a1412", k: 1, claw: 0.13 },
      kasumi: { skin: "#a9afab", sleeve: "#7d8382", k: 0.78, claw: 0.2 },
      kagenui: { skin: "#14171a", sleeve: "#0e1013", k: 0.85, claw: 0 },
      goura: { skin: "#57433b", sleeve: "#3b2e29", k: 1.5, claw: 0.09 },
      sabaku: { skin: "#7b6a5a", sleeve: "#3b352c", k: 1.02, claw: 0.06 },
    }[kind];
    const mats = [mat];
    const arms = [-1, 1].map(s => {
      const g = new Geo();
      const k = H.k;
      g.tube([0, -0.1, 0.5], [0, 0, 0], 0.05 * k, 0.036 * k, H.skin, { seg: 10 });
      g.tube([0, -0.12, 0.56], [0, -0.04, 0.2], 0.1 * k, (kind === "kagenui" ? 0.05 : 0.085) * k, H.sleeve, { seg: 10 });
      g.ball(0, 0, -0.05, 0.055 * k, 0.032 * k, 0.075 * k, H.skin, { seg: 12, rows: 8 });
      if (kind === "kagenui") {
        // にぎった刃
        g.ball(0, 0, -0.1, 0.045, 0.045, 0.045, H.skin, { seg: 10, rows: 8 });
        g.tube([0, 0.05, -0.1], [0, -0.06, -0.1], 0.014, 0.014, "#2a241d", { seg: 8 });
        g.box(0, 0.06, -0.1, 0.006, 0.34, 0.032, "#8d9599", { tilt: -0.07 });
      } else {
        for (let i = 0; i < 4; i++) {
          const x = (-0.045 + i * 0.03) * k;
          g.tube([x, 0, -0.1 * k], [x * 1.5, 0.012, -0.22 * k], 0.014 * k, 0.011 * k, H.skin, { seg: 7 });
          g.tube([x * 1.5, 0.012, -0.22 * k], [x * 1.7, -0.03, -0.22 * k - H.claw], 0.011 * k, 0.001, "#1b1512", { seg: 7 });
        }
        g.tube([s * -0.05 * k, -0.005, -0.03], [s * -0.1 * k, 0, -0.12 * k], 0.014 * k, 0.01 * k, H.skin, { seg: 7 });
        g.tube([s * -0.1 * k, 0, -0.12 * k], [s * -0.1 * k, -0.02, -0.12 * k - H.claw * 0.7], 0.01 * k, 0.001, "#1b1512", { seg: 7 });
      }
      if (kind === "sabaku") {
        g.tube([0, -0.02, 0.1], [0, -0.008, 0.03], 0.05, 0.047, "#5a3a26", { seg: 14 });
        if (s > 0) hook(g, [0, 0.02, -0.1], [0, 0.0, -0.3]);
      }
      const m = new THREE.Mesh(g.build(), mat);
      root.add(m);
      return m;
    });
    return { root, arms, mats, kind: "oni", k: 0, grab: 0, a: 1 };
  }

  /** 鬼の種類が決まった（変わった）: ほかの人から見える姿か、自分の手を作る */
  function setKind(id) {
    if (!scene || !id || id === kind) return;
    kind = id;
    const a = actors[oniAt];
    if (!a) return;
    const drop = o => o.traverse(q => {
      q.geometry?.dispose();
      q.material?.dispose();
    });
    if (a.me) {
      if (hand) {
        handScene.remove(hand.root);
        drop(hand.root);
      }
      hand = makeHand();
      handScene.add(hand.root);
      return;
    }
    if (a.rig) {
      scene.remove(a.rig.root);
      drop(a.rig.root);
    }
    a.rig = makeOni(shared, textures, id);
    a.rig.root.visible = false;
    a.rig.root.scale.setScalar(KINDS[id].size);
    scene.add(a.rig.root);
  }

  /** 明かりの強さ: 直すまでは消えたまま・直すとすっとつく（12/16 夜 ユーザー「パチパチはいらない。ついた部屋を明るく」） */
  const lampLevel = L => (L.done && !black ? 1 : 0);

  /**
   * s: { x, z, yaw, pitch, light, fixing, bob, eyeY, shake } 自分
   * others: [{ i, x, z, yaw, pitch, v, flags... } | null]
   */
  function render(dt, s, others) {
    if (!scene) return;
    const t = performance.now() / 1000;
    shared.uTime.value = t;
    camera.position.set(s.x, s.eyeY + s.bob, s.z);
    camera.rotation.set(s.pitch, s.yaw, s.roll || 0);
    shared.uCam.value.copy(camera.position);
    camera.updateMatrixWorld();

    // 暗さ（鬼の「闇を呼ぶ」）
    const dk = [1, 0.62, 0.36, 0.16][dark];
    if (isOni) {
      shared.uAmb.value.set(0.022, 0.022, 0.026);
      shared.uMoon.value.set(0.05, 0.065, 0.09);
      shared.uEye.value.set(0.2, 0.17, 0.16, 15);
    } else {
      shared.uAmb.value.set(0.0065, 0.0078, 0.0105).multiplyScalar(dk);
      shared.uMoon.value.set(0.05, 0.072, 0.11).multiplyScalar(dk);
      shared.uEye.value.set(0.012 * dk, 0.013 * dk, 0.016 * dk, 4.5); // 足もとだけ、わずかに見える
    }
    shared.uFRange.value = [18, 14, 11, 8.5][isOni ? 0 : dark];
    shared.uLR.value = [16, 13.5, 11, 9][isOni ? 0 : dark];

    // 明かり
    for (const [i, L] of lamps.entries()) {
      const v = lampLevel(L);
      L.v += (v - L.v) * Math.min(1, dt * 5);
      const c = [1, 0.88, 0.68];
      const k = L.v * 4.4;
      shared.uLCol.value[i].set(c[0] * k, c[1] * k, c[2] * k);
      L.tube.material.uniforms.uGlow.value = 0.03 + L.v * 5;
      L.glow.visible = L.v > 0.02;
      L.glow.material.uniforms.uCol.value.set(...c);
      L.glow.material.uniforms.uPow.value = L.v * 0.34;
      const led = L.done ? [0.1, 1, 0.35] : [1, 0.12, 0.06];
      const bl = L.done ? 1 : 0.8; // 小さなランプ: 赤＝まだ・緑＝直した（点滅はしない）
      L.led.material.uniforms.uTint.value.set(1, 1, 1);
      L.led.material.uniforms.uGlow.value = bl;
      const ca = L.led.geometry.attributes.color;
      if (L.ledState !== L.done) {
        L.ledState = L.done;
        for (let j = 0; j < ca.count; j++) ca.setXYZ(j, led[0], led[1] + 2, led[2]);
        ca.needsUpdate = true;
      }
      L.ledGlow.material.uniforms.uCol.value.set(...led);
      L.ledGlow.material.uniforms.uPow.value = bl * 0.7;
    }
    for (let i = lamps.length; i < 10; i++) shared.uLCol.value[i].set(0, 0, 0);
    open += ((openT ? 1 : 0) - open) * Math.min(1, dt * 1.4);
    for (let i = 0; i < 2; i++) {
      const k = openT ? 1.3 : 0.1;
      shared.uLCol.value[10 + i].set(0.12 * k, 1.0 * k, 0.5 * k);
    }
    for (const g of gates.flat()) g.m.rotation.y = g.base + g.s * g.out * open * 1.75 * (g.v ? 1 : -1) * -1;

    // 自分の懐中電灯
    const f0 = shared.uFPos.value[0];
    tmp.set(0.2, -0.2, 0.05).applyQuaternion(camera.quaternion);
    f0.copy(camera.position).add(tmp);
    shared.uFDir.value[0].set(-0.028, 0.03, -1).normalize().applyQuaternion(camera.quaternion);
    shared.uFPow.value[0] = !isOni && s.light ? (s.fixing ? 0.9 : 2.7) * [1, 0.8, 0.62, 0.5][dark] : 0;

    // ほかの人
    const lit = [];
    for (const [i, a] of actors.entries()) {
      if (a.me) continue;
      const o = others[i];
      if (!a.rig) continue;
      a.rig.root.visible = !!o;
      if (!o) continue;
      a.rig.root.position.set(o.x, 0, o.z);
      a.rig.root.rotation.y = o.yaw;
      const d = Math.hypot(o.x - s.x, o.z - s.z);
      a.rig.update(dt, o, o.v, d);
      if (!a.oni && o.light) lit.push([d, a, o]);
    }
    lit.sort((p, q) => p[0] - q[0]);
    for (let k = 1; k < N_FLASH; k++) {
      const e = lit[k - 1];
      shared.uFPow.value[k] = e ? (e[2].fix ? 0.9 : 2.6) : 0;
      if (!e) continue;
      const [, a, o] = e;
      a.rig.flashPos(tmp).applyAxisAngle(THREE.Object3D.DEFAULT_UP, o.yaw);
      shared.uFPos.value[k].set(o.x + tmp.x, tmp.y, o.z + tmp.z);
      const cp = Math.cos(o.pitch || 0);
      shared.uFDir.value[k].set(-Math.sin(o.yaw) * cp, Math.sin(o.pitch || 0), -Math.cos(o.yaw) * cp);
    }

    // 投げた鎖（先だけ、なめらかに追いつかせる）
    if (chainTo) {
      const c = chainTo;
      c.x += (c.tx - c.x) * Math.min(1, dt * 22);
      c.z += (c.tz - c.z) * Math.min(1, dt * 22);
      const o = others[oniAt];
      const bx = isOni ? s.x + Math.cos(s.yaw) * 0.28 : o ? o.x : c.x0, bz = isOni ? s.z - Math.sin(s.yaw) * 0.28 : o ? o.z : c.z0;
      chain.set(bx, bz, c.x, c.z, 1.18);
    } else chain.hide();

    // 手
    if (hand) {
    hand.root.position.copy(camera.position);
    hand.root.quaternion.copy(camera.quaternion);
    if (hand.kind === "fix") {
      const m = hand.root.children[0];
      const down = s.fixing || !s.light ? 0.3 : 0;
      hand.y = (hand.y || 0) + (down - (hand.y || 0)) * Math.min(1, dt * 8);
      m.position.set(hand.base[0] + Math.sin(s.step * 0.5) * 0.008, hand.base[1] - hand.y + Math.abs(Math.cos(s.step * 0.5)) * 0.01, hand.base[2]);
      m.rotation.set(0.04, 0.06, 0);
    } else {
      hand.k += ((s.rage > 0.02 || s.chasing || s.solid ? 1 : 0) - hand.k) * Math.min(1, dt * 4);
      hand.grab = Math.max(0, hand.grab - dt * 1.6);
      if (s.swing || hand.throw) {
        const w = (hand.throw ||= [0, 0]);
        w[0] += ((s.swing === 1 ? 1 : 0) - w[0]) * Math.min(1, dt * 16);
        w[1] += ((s.swing === 2 ? 1 : s.swing === 3 ? 0.35 + 0.2 * Math.sin(t * 22) : 0) - w[1]) * Math.min(1, dt * 18);
      }
      hand.arms.forEach((m, j) => {
        const sg = j ? 1 : -1;
        const g = Math.sin(Math.min(1, hand.grab) * Math.PI);
        m.position.set(sg * (0.33 - g * 0.2), -0.52 + hand.k * 0.24 + Math.sin(s.step * 0.5 + j * Math.PI) * 0.03 + g * 0.1, -0.42 - hand.k * 0.12 - g * 0.25);
        m.rotation.set(0.22 + hand.k * 0.15, sg * -0.14 * -1 + sg * g * 0.3, sg * -0.25);
        // 鎖縛: ふりかぶる → 投げる（前へのばす） → 引き寄せる（手前へ）
        if (j && hand.throw) {
          const [up, out] = hand.throw;
          m.position.x += up * 0.1 - out * 0.12;
          m.position.y += up * 0.16 + out * 0.2;
          m.position.z += up * 0.02 - out * 0.22;
          m.rotation.x += up * 0.5 - out * 0.1;
        }
      });
      // 霞: 透明のあいだは、自分の手もゆらぐ
      hand.a += ((s.ghost ? 0.3 : 1) - hand.a) * Math.min(1, dt * 4);
      for (const m of hand.mats) m.uniforms.uAlpha.value = hand.a > 0.96 ? 1 : hand.a;
    }
    }

    post.uniforms.uT.value = t % 1000;
    post.uniforms.uRed.value = fx.red;
    post.uniforms.uHurt.value = fx.hurt;
    post.uniforms.uTintOni.value = isOni ? 0.55 * (1 - fx.mist) : 0;
    post.uniforms.uMist.value = fx.mist;
    post.uniforms.uExp.value = fx.exp;
    post.uniforms.uGrain.value = isOni ? 0.1 : 0.085;

    renderer.info.reset();
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(handScene, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(postScene, postCam);

    // 重いときは、こまかさを下げる
    if (quality === "auto") {
      slow.t += dt;
      slow.n++;
      if (slow.t > 1.6) {
        const ms = (slow.t / slow.n) * 1000;
        const was = scale;
        if (ms > 24) scale = Math.max(0.42, scale * 0.82);
        else if (ms < 17.5 && scale < 1) scale = Math.min(1, scale * 1.08);
        if (was !== scale) resize();
        slow.t = slow.n = 0;
      }
    }
  }

  return {
    load,
    render,
    resize,
    dispose,
    fx,
    camera,
    get map() {
      return map;
    },
    get info() {
      return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, scale, w: rt.width, h: rt.height };
    },
    setLamps(list, workMask) {
      const t = performance.now() / 1000;
      for (const [i, L] of lamps.entries()) {
        const v = list[i] || 0;
        const done = v > 100;
        if (done && !L.done) L.at = t;
        L.done = done;
        L.p = Math.min(1, v / 100);
        L.work = !!(workMask & (1 << i));
      }
    },
    lampLevels: () => lamps.map(L => L.v),
    setOpen(v) {
      openT = v;
    },
    setBlack(v) {
      black = v;
    },
    setKind,
    /** 投げた鎖: [段, 鬼x, 鬼z, 先x, 先z]（cm）か null */
    setChain(c) {
      if (!c) {
        chainTo = null;
        return;
      }
      const [, x0, z0, x1, z1] = c.map(v => v / 100);
      if (!chainTo) chainTo = { x: x0, z: z0 };
      Object.assign(chainTo, { x0, z0, tx: x1, tz: z1 });
    },
    setDark(v) {
      dark = v;
    },
    setQuality(q) {
      quality = q;
      scale = q === "low" ? 0.7 : 1;
      if (scene) resize();
    },
    grab() {
      if (hand?.kind === "oni") hand.grab = 1;
    },
  };
}
