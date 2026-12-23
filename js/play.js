// 灯し鬼：試合の画面（自分を動かす・ほかの人をなめらかに動かす・音・表示）
//   自分の動きは先に画面で動かして、1秒に15回サーバーへ送る。つかまえる・直すなどの決まりはサーバー
import { $, h, clear, add } from "./dom.js?v=93d102f";
import { createWorld } from "./world/world.js?v=93d102f";
import { createInput } from "./input.js?v=93d102f";
import { createMinimap } from "./minimap.js?v=93d102f";
import { sfx, initSound, startBed, stopBed, setChase } from "./sound.js?v=93d102f";
import { icon } from "./icons.js?v=93d102f";
import { getMap } from "./shared/maps.js?v=93d102f";
import { BODY_R, RUN, SNEAK, BACK, REPAIR_R, FIX_LOOK, NEED, COLORS, ONI_COLOR, POWERS, KINDS, F, TICK_MS, powerStats, STEP_R } from "./shared/rules.js?v=93d102f";
import { imgUrl } from "./world/tex.js?v=93d102f";

const FLOORS = { class: "wood", gym: "wood", music: "wood", library: "wood", office: "wood", art: "wood", storage: "wood", toilet: "tile", bath: "tile", surgery: "tile", morgue: "tile", yard: "ground", porch: "ground" };
const DELAY = 115; // ほかの人は、少し前の場所をなめらかに（ミリ秒）

export function createPlay({ net, settings, onMenu }) {
  const canvas = $("#view");
  const world = createWorld(canvas);
  const mini = createMinimap($("#map canvas"));
  let m = null; // view.match
  let map = null;
  let me = null;
  let oni = false;
  let st = powerStats({});
  let f = null; // 最新の知らせ
  let raf = 0;
  let last = 0;
  let sentAt = 0;
  let loadedNo = 0;
  let running = false;
  let clock = null;
  let tracks = new Map(); // 番号 → [{ t, x, z, yaw, pitch, flags }]
  const self = { x: 0, z: 0, w: -1, light: true, sneak: false, want: false, step: 0, stepAcc: 0, v: 0, flags: 0, bob: 0, hurt: 0, lampNear: -1 };
  const beat = { next: 0, ratchet: 0, creak: 12 };
  const prev = { act: -1, ch: 0, lit: false, flag: 0, litMe: false }; // 前のコマの様子（音を1回だけ鳴らすため）
  const acc = new Map(); // 番号 → 足音までの距離
  let mates = [];

  const input = createInput(canvas, {
    onKey,
    onLockChange: on => {
      if (running && !on && input.enabled && !input.st.touch && m?.phase === "play") onMenu();
    },
  });

  const nameOf = i => m?.players[i]?.name || "？";
  const colorOf = i => (m?.players[i]?.role === "oni" ? ONI_COLOR : COLORS[m?.players[i]?.color] || "#fff");

  // ── 操作 ──
  function onKey(code) {
    if (!m || m.phase !== "play") return;
    if (code === "KeyE" || code === "Space" || code === "Act") oni ? useAct() : code !== "Act" && toggleFix();
    else if (code === "KeyF" && !oni) {
      self.light = !self.light;
      sfx.ui();
    } else if (code === "KeyC" && !oni) self.sneak = !self.sneak;
    else if (code === "KeyM" || code === "Tab") mini.toggle();
    else if (code === "KeyP" || code === "Menu") onMenu();
    else if (/^(Digit|Numpad)[123]$/.test(code)) choose(Number(code.slice(-1)) - 1);
    syncButtons();
  }
  function toggleFix() {
    if (oni) return;
    if (self.want) self.want = false;
    else if (self.lampNear >= 0) self.want = true;
  }
  /** 鬼の技（姿を現す・鎖を投げる）。いまの向きで */
  function useAct() {
    if (!KINDS[m.kind]?.act) return;
    net.emitFast("act", { y: Math.round(input.st.yaw * 100) });
  }
  function choose(i) {
    const k = m?.pick?.opts[i];
    if (!k || choose.busy) return;
    choose.busy = true;
    net.emitAck("game:power", { id: k }, { onOk: () => (choose.busy = false), onFail: () => (choose.busy = false) });
    $("#pick").classList.add("sent");
  }
  function syncButtons() {
    $("#b-light").classList.toggle("on", self.light);
    $("#b-sneak").classList.toggle("on", self.sneak);
    $("#b-fix").classList.toggle("on", self.want);
  }

  // ── 部屋の様子（state） ──
  async function setMatch(match) {
    const fresh = !m || m.no !== match.no || match.no !== loadedNo;
    const was = m;
    m = match;
    me = m.players[m.me] || null;
    oni = me?.role === "oni";
    st = powerStats(m.powers, m.kind || "hannya");
    world.setDark(st.dark);
    world.setOpen(m.open);
    if (fresh) {
      loadedNo = m.no;
      f = null;
      tracks = new Map();
      acc.clear();
      clock = null;
      prev.act = -1;
      prev.ch = 0;
      prev.flag = 0;
      input.st.lock = null;
      mates = [];
      Object.assign(self, { w: -1, light: true, sneak: false, want: false, hurt: 0, lampNear: -1, flags: 0 });
      beat.next = 0;
      map = getMap(m.map);
      document.body.classList.toggle("is-oni", oni);
      clear($("#feed"));
      mini.toggle(false);
      mini.setMap(m.map, m.lamps);
      $("#loading").hidden = false;
      const no = m.no;
      await world.load({ mapId: m.map, lampIdx: m.lamps, players: m.players, me: m.me });
      if (loadedNo !== no) return;
      $("#loading").hidden = true;
      mini.layout();
    }
    if (m.kind) {
      world.setKind(m.kind);
      document.body.dataset.kind = m.kind;
      $("#b-act").textContent = { cloak: "現す", chain: "鎖" }[KINDS[m.kind].act] || "";
      document.body.classList.toggle("has-act", oni && !!KINDS[m.kind].act);
    }
    if (m.phase === "play" && was?.phase !== "play") begin();
    drawHud();
    drawPick();
  }
  function begin() {
    input.enable(true);
    syncButtons();
    startBed();
  }
  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    input.enable(false);
    input.unlock();
    setChase(0);
    stopBed();
    loadedNo = 0;
    m = null;
    document.body.classList.remove("is-oni", "has-act");
    input.st.lock = null;
  }

  // ── 位置の知らせ（1秒に15回） ──
  function onRt(n) {
    if (!m || !map) return;
    f = n;
    const local = performance.now();
    const est = n.t - local;
    if (clock === null || Math.abs(est - clock) > 400) clock = est;
    else clock += (est - clock) * 0.08;
    for (const r of n.p) {
      const [i, x, z, yaw, pitch, flags] = r;
      if (i === m.me) {
        self.flags = flags;
        if (n.w !== self.w) {
          // とばされた・ずれを直された
          const first = self.w < 0;
          self.w = n.w;
          self.x = x / 100;
          self.z = z / 100;
          if (first) {
            input.st.yaw = yaw / 100;
            input.st.pitch = 0;
          }
          self.want = false;
        }
        continue;
      }
      let a = tracks.get(i);
      if (!a) tracks.set(i, (a = []));
      const p = a[a.length - 1];
      if (p && (n.t - p.t > 450 || Math.hypot(p.x - x / 100, p.z - z / 100) > 3)) a.length = 0;
      a.push({ t: n.t, x: x / 100, z: z / 100, yaw: yaw / 100, pitch: pitch / 100, flags });
      if (a.length > 24) a.shift();
    }
    world.setLamps(n.l, n.k);
    world.setBlack(!!n.b);
    world.setChain(n.ch || null);
    events();
    drawTeam();
  }

  /** 知らせの変わり目で、音を1回だけ鳴らす */
  function events() {
    const oniI = m.players.findIndex(p => p.role === "oni");
    const row = f.p.find(q => q[0] === oniI);
    const at = row ? ear(row[1] / 100, row[2] / 100, 26, 1) : { gain: 0, pan: 0, cut: 400 };
    const flag = row ? row[5] : 0;
    const here = oni ? { gain: 0.6, pan: 0, cut: 9000 } : at;
    if (m.kind === "kasumi" && row) {
      if (flag & F.ACT && !(prev.flag & F.ACT)) sfx.appear(here);
      if (flag & F.CLOAK && !(prev.flag & F.CLOAK) && prev.flag) sfx.vanish(here);
    }
    if (m.kind === "sabaku" && flag & F.ACT && !(prev.flag & F.ACT)) sfx.chainWind(here);
    const ch = f.ch ? f.ch[0] : 0;
    if (ch !== prev.ch) {
      if (ch === 1) sfx.chainThrow(here);
      if (ch === 2) sfx.chainHit(here);
      prev.ch = ch;
    }
    if (ch === 2) sfx.chainDrag(here);
    const lit = !!(flag & F.LIT);
    if (lit && !prev.lit && performance.now() - (prev.litAt || 0) > 900) {
      sfx.flinch(here);
      prev.litAt = performance.now();
    }
    prev.lit = lit;
    prev.flag = flag;
  }

  function sample(i, t) {
    const a = tracks.get(i);
    if (!a || !a.length) return null;
    const e = a[a.length - 1];
    if (t - e.t > 260) return null; // 見えなくなった
    let p = a[0], q = a[0];
    for (let k = a.length - 1; k >= 0; k--) if (a[k].t <= t) {
      p = a[k];
      q = a[k + 1] || a[k];
      break;
    }
    const u = q.t > p.t ? Math.min(1, (t - p.t) / (q.t - p.t)) : 0;
    let dy = (q.yaw - p.yaw) % (Math.PI * 2);
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    const v = q.t > p.t ? Math.hypot(q.x - p.x, q.z - p.z) / ((q.t - p.t) / 1000) : 0;
    return { x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u, yaw: p.yaw + dy * u, pitch: p.pitch + (q.pitch - p.pitch) * u, flags: q.flags, v };
  }

  /** その場所の音の聞こえ方 */
  function ear(x, z, R, k = 1) {
    const dx = x - self.x, dz = z - self.z;
    const d = Math.hypot(dx, dz);
    if (d > R) return { gain: 0, pan: 0, cut: 400 };
    const yaw = input.st.yaw;
    const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const see = map.sees(self.x, self.z, x, z, m.open);
    return { gain: k * (1 - d / R) ** 1.5 * (see ? 1 : 0.62), pan: d < 0.4 ? 0 : (right / d) * 0.85, cut: see ? 14000 : 650 };
  }

  function loop(t) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!m || !map || !$("#loading").hidden) return;
    const down = !!(self.flags & (F.GONE | F.OUT));
    const play = m.phase === "play" && self.w >= 0;

    const held = !!(self.flags & F.HELD); // 鎖で引かれている
    // 自分を動かす
    let [ix, iz] = play && !down && !held ? input.move() : [0, 0];
    const len = Math.hypot(ix, iz);
    if (len > 0.3 && self.want) {
      self.want = false;
      syncButtons();
    }
    // 修理中: 箱のほうを向いたまま（後ろは見えない）
    if (self.want && self.lampNear >= 0) {
      const l = map.lamps[m.lamps[self.lampNear]];
      const to = Math.atan2(-(l.x - self.x), -(l.z - self.z));
      input.st.lock = { yaw: to, r: FIX_LOOK };
      let d = (input.st.yaw - to) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) > FIX_LOOK) input.st.yaw = to + Math.sign(d) * (FIX_LOOK + (Math.abs(d) - FIX_LOOK) * Math.exp(-dt * 12));
      input.st.pitch *= Math.exp(-dt * 2);
    } else input.st.lock = null;
    const sneak = !oni && (self.sneak || input.shift());
    const { yaw, pitch } = input.st;
    const back = !oni && len > 0 && iz / len > 0.6; // 後ろ向きに下がるときは遅い
    const max = oni ? (f ? f.sp / 100 : 0) : (sneak ? SNEAK : RUN) * (back ? BACK : 1);
    if (held && f) {
      // 引き寄せられる: サーバーの場所へなめらかに
      const q = f.p.find(v => v[0] === m.me);
      if (q) {
        self.x += (q[1] / 100 - self.x) * Math.min(1, dt * 16);
        self.z += (q[2] / 100 - self.z) * Math.min(1, dt * 16);
      }
    }
    let moved = 0;
    if (len > 0 && max > 0) {
      const s = max * Math.min(1, len) * dt;
      const wx = (ix * Math.cos(yaw) + iz * Math.sin(yaw)) / len, wz = (-ix * Math.sin(yaw) + iz * Math.cos(yaw)) / len;
      const [nx, nz] = map.slide(self.x, self.z, wx * s, wz * s, BODY_R, m.open && !oni);
      moved = Math.hypot(nx - self.x, nz - self.z);
      self.x = nx;
      self.z = nz;
    }
    self.v += ((dt > 0 ? moved / dt : 0) - self.v) * Math.min(1, dt * 10);
    self.step += moved * (oni ? 2.6 : 3.3);
    self.bob = Math.sin(self.step) * 0.035 * Math.min(1, self.v / 3);
    self.stepAcc += moved;
    const region = map.regionAt(self.x, self.z);
    if (self.stepAcc > (oni ? 2.3 : 1.85)) {
      self.stepAcc = 0;
      if (oni) {
        if (st.stepR > 0) sfx.oniStep({ gain: m.kind === "goura" ? 0.34 : m.kind === "kasumi" ? 0.07 : 0.2, pan: 0, cut: 3000 });
      }
      else if (!sneak) sfx.step({ gain: 0.34, pan: 0, cut: 9000 }, FLOORS[region.kind] || "floor");
      else sfx.step({ gain: 0.05, pan: 0, cut: 1500 }, "floor");
    }

    // 近くの明かり
    self.lampNear = -1;
    if (play && !oni && !down && !held && f) {
      let bd = REPAIR_R;
      m.lamps.forEach((li, i) => {
        if ((f.l[i] || 0) > 100) return;
        const l = map.lamps[li];
        const d = Math.hypot(self.x - l.px, self.z - l.pz);
        if (d < bd && map.sees(self.x, self.z, l.x + l.fx * 0.3, l.z + l.fz * 0.3)) {
          bd = d;
          self.lampNear = i;
        }
      });
      if (self.want && self.lampNear < 0) {
        self.want = false;
        syncButtons();
      }
    }

    // 送る
    if (play && t - sentAt > TICK_MS - 4) {
      sentAt = t;
      const fl = (len > 0 && max > 0 ? F.MOVE : 0) | (sneak ? F.SNEAK : 0) | (self.light && !oni ? F.LIGHT : 0) | (self.want ? F.FIX : 0);
      net.emitFast("mv", { x: Math.round(self.x * 100), z: Math.round(self.z * 100), y: Math.round(yaw * 100), p: Math.round(pitch * 100), f: fl, w: self.w });
    }

    // ほかの人
    const rt = clock === null ? 0 : t + clock - DELAY;
    const others = m.players.map((p, i) => {
      if (i === m.me || !f) return null;
      const o = sample(i, rt);
      if (!o || o.flags & (F.GONE | F.OUT)) return null;
      o.move = !!(o.flags & F.MOVE) && o.v > 0.2;
      o.sneak = !!(o.flags & F.SNEAK);
      o.light = !!(o.flags & F.LIGHT);
      o.fix = !!(o.flags & F.FIX);
      o.act = !!(o.flags & F.ACT);
      o.cloak = !!(o.flags & F.CLOAK);
      o.lit = !!(o.flags & F.LIT);
      o.throwing = p.role === "oni" && !!f.ch && f.ch[0] < 3;
      o.chasing = p.role === "oni" && (f.hb || 0) > 0 && m.players.some((_, j) => (j === m.me ? self.flags : lastFlags(j)) & F.CHASED);
      // 足音
      const a = (acc.get(i) || 0) + o.v * dt;
      if (p.role === "oni") {
        if (a > 2.1) {
          acc.set(i, 0);
          if (st.stepR > 0) sfx.oniStep(ear(o.x, o.z, st.stepR, 0.5 + 0.5 * Math.min(1.6, st.stepR / STEP_R)));
        } else acc.set(i, a);
      } else if (a > 1.85) {
        acc.set(i, 0);
        if (!o.sneak) sfx.step(ear(o.x, o.z, 12, oni ? 0.75 : 0.3), FLOORS[map.regionAt(o.x, o.z).kind] || "floor");
      } else acc.set(i, a);
      return o;
    });

    sounds(dt, t);

    // 見た目の効き
    const chased = !oni && !!(self.flags & F.CHASED);
    const hb = f ? (f.hb || 0) / 100 : 0;
    world.fx.red += ((chased ? 0.34 + 0.1 * Math.sin(t / 130) : hb * 0.18) - world.fx.red) * Math.min(1, dt * 4);
    const ghost = oni && m.kind === "kasumi" && f && f.a && (f.a[0] === 0 || f.a[0] === 3);
    world.fx.mist += ((ghost ? 1 : 0) - world.fx.mist) * Math.min(1, dt * 4);
    const glare = oni && self.flags & F.LIT ? 1 : 0;
    self.glare = (self.glare || 0) + (glare - (self.glare || 0)) * Math.min(1, dt * 9);
    $("#glare").style.opacity = self.glare.toFixed(2);
    self.hurt = Math.max(0, self.hurt - dt * 1.2);
    world.fx.hurt = self.hurt;
    world.fx.exp += ((down && m.phase === "play" ? 0.02 : 1) - world.fx.exp) * Math.min(1, dt * (down ? 9 : 2.2));
    setChase(chased ? 1 : oni && f && f.c >= 0 ? 0.35 + (f.h / 100) * 0.5 : 0);

    const cam = api.dbg || {}; // 手元の撮影用
    world.render(dt, {
      x: self.x, z: self.z, yaw, pitch, light: self.light, fixing: self.want, bob: self.bob, step: self.step,
      eyeY: oni ? Math.min(2.02, KINDS[m.kind]?.eye || 1.92) : sneak ? 1.2 : 1.58, roll: 0, rage: oni && f ? f.h / 100 : 0, chasing: oni && f && f.c >= 0, ghost, solid: oni && !!f?.a && m.kind === "kasumi" && (f.a[0] === 1 || f.a[0] === 2),
      swing: oni && f?.a && m.kind === "sabaku" && f.a[0] < 4 ? f.a[0] : 0, ...cam,
    }, cam.others || others);

    prompt(down);
    mini.draw({
      oni, open: m.open, black: !!f?.b, lamps: f?.l || [], work: oni ? 0 : f?.k || 0,
      me: self.w >= 0 && !down ? { x: self.x, z: self.z, yaw, color: me?.color } : null,
      mates: oni ? [] : mates.map(i => {
        const a = tracks.get(i)?.at(-1);
        return a && { ...a, color: colorOf(i) };
      }).filter(Boolean),
    });
  }
  const lastFlags = i => tracks.get(i)?.at(-1)?.flags || 0;

  function sounds(dt, t) {
    if (!f || m.phase !== "play") return;
    const hb = (f.hb || 0) / 100;
    if (hb > 0 && t > beat.next) {
      beat.next = t + 1150 - 780 * hb;
      sfx.heart(0.12 + 0.88 * hb ** 1.3);
      $("#heart").style.setProperty("--k", (0.15 + hb * 0.85).toFixed(2));
      $("#heart").classList.remove("beat");
      void $("#heart").offsetWidth;
      $("#heart").classList.add("beat");
    }
    beat.ratchet -= dt;
    if (beat.ratchet <= 0) {
      beat.ratchet = 0.5 + Math.random() * 0.25;
      m.lamps.forEach((li, i) => {
        if (!(f.k & (1 << i))) return;
        const l = map.lamps[li];
        sfx.ratchet(ear(l.x, l.z, oni ? 11 : 14, self.want && i === self.lampNear ? 0.35 : 0.8));
      });
    }
    beat.creak -= dt;
    if (beat.creak <= 0) {
      beat.creak = 9 + Math.random() * 18;
      sfx.creak();
    }
  }

  // ── 表示 ──
  function drawHud() {
    const lamps = $("#hud-lamps");
    clear(lamps);
    for (let i = 0; i < NEED; i++) lamps.append(h("i", { class: i < m.fixed ? "on" : "" }, icon("bulb")));
    lamps.append(h("b", {}, m.open ? "出口が開いた！" : `あと ${NEED - m.fixed}`));
    const c = $("#hud-caught");
    clear(c);
    c.append(h("span", {}, "つかまった"), h("b", {}, String(m.caught)), h("span", {}, `/ ${m.limit}`));
    const bar = h("div", { class: "pips" });
    for (let i = 0; i < m.limit; i++) bar.append(h("i", { class: i < m.caught ? "on" : "" }));
    c.append(bar);
    c.classList.toggle("low", m.caught >= m.limit - 3);
    // 鬼の力（全員に見える。鬼がどれだけ強くなったか）
    const pw = $("#powers");
    clear(pw);
    // どの鬼か: 鬼には始めから・修理側には見つかるかつかまってから
    if (m.kind && (oni || m.known)) pw.append(h("div", { class: "pw kind" }, h("b", {}, KINDS[m.kind].name), h("span", {}, KINDS[m.kind].tag)));
    for (const [k, lv] of Object.entries(m.powers)) pw.append(h("div", { class: "pw", title: POWERS[k].name }, icon(POWERS[k].icon), h("span", {}, POWERS[k].name), h("em", {}, "Ⅰ Ⅱ Ⅲ".split(" ")[lv - 1])));
    drawTeam(true);
  }

  let teamKey = "";
  function drawTeam(force) {
    if (!m) return;
    const el = $("#team");
    mates = oni ? [] : m.players.filter(p => p.role !== "oni" && p.i !== m.me).map(p => p.i);
    const list = m.players.filter(p => p.role !== "oni");
    const state = list.map(p => {
      const fl = p.i === m.me ? self.flags : lastFlags(p.i);
      if (oni) return ["", ""];
      if (fl & F.OUT) return ["out", "外に出た"];
      if (fl & F.GONE) return ["gone", "つかまった"];
      if (fl & F.CHASED) return ["chased", "追われている！"];
      if (fl & F.FIX) {
        // どの明かりか: いちばん近いもの
        const a = p.i === m.me ? self : tracks.get(p.i)?.at(-1);
        let best = -1;
        let bd = 3;
        m.lamps.forEach((li, i) => {
          const l = map.lamps[li];
          const d = a ? Math.hypot(a.x - l.px, a.z - l.pz) : 9;
          if (d < bd && f && f.l[i] <= 100) {
            bd = d;
            best = i;
          }
        });
        return ["fix", best >= 0 ? `修理中 ${f.l[best]}%` : "修理中"];
      }
      if (p.auto) return ["auto", "通信切れ（代わりに自動）"];
      if (fl & F.SAFE) return ["safe", "目をさました"];
      return ["", fl & F.SNEAK ? "しのび足" : "探している"];
    });
    const key = JSON.stringify([m.no, oni, state, list.map(p => p.name)]);
    if (!force && key === teamKey) return;
    teamKey = key;
    clear(el);
    list.forEach((p, k) => {
      const [cls, text] = state[k];
      el.append(h("div", { class: "mate " + cls + (p.i === m.me ? " me" : "") },
        h("span", { class: "dot", style: `--c:${COLORS[p.color]}` }, cls && cls !== "auto" ? icon({ out: "exit", gone: "skull", chased: "run", fix: "wrench", safe: "eye" }[cls]) : null),
        h("span", { class: "nm" }, p.name + (p.i === m.me ? "（あなた）" : "")),
        text ? h("span", { class: "st" }, text) : null));
    });
  }

  function drawPick() {
    const el = $("#pick");
    const p = m.pick;
    const key = p ? p.opts.join() + m.caught : "";
    if (el.dataset.key === key && !el.classList.contains("sent")) return;
    el.dataset.key = key;
    el.classList.remove("sent");
    el.hidden = !p;
    clear(el);
    if (!p) return;
    el.append(h("div", { class: "pick-head" }, h("b", {}, "力をえらべ"), h("span", { class: "pick-time", style: `--s:${p.left}s` })));
    el.append(h("div", { class: "pick-row" }, p.opts.map((k, i) => {
      const lv = m.powers[k] || 0;
      return h("button", { type: "button", onclick: () => choose(i) }, h("kbd", {}, String(i + 1)), icon(POWERS[k].icon), h("b", {}, POWERS[k].name + (lv ? " " + "ⅡⅢ"[lv - 1] : "")), h("span", {}, POWERS[k].desc[lv]));
    })));
  }

  let promptKey = "";
  function prompt(down) {
    const el = $("#prompt");
    let key = "";
    let pct = 0;
    if (m.phase === "play" && f && !down) {
      if (self.flags & F.HELD) key = "held";
      else if (oni) {
        key = self.flags & F.LIT ? "lit" : f.s > 0 ? "stun" : f.c >= 0 ? "hunt" + f.c : "";
      } else if (self.want && self.lampNear >= 0) {
        key = "fix" + self.lampNear;
        pct = f.l[self.lampNear];
      } else if (self.lampNear >= 0) key = "near" + self.lampNear;
      else if (self.flags & F.LIT) key = "beam";
      else if (!m.open && map.exits.some(e => Math.hypot(e.ix - self.x, e.iz - self.z) < 2.6)) key = "shut" + m.fixed;
      else if (m.open) key = "go";
    }
    if (key !== promptKey) {
      promptKey = key;
      clear(el);
      const room = i => map.lamps[m.lamps[i]].room;
      const E = input.st.touch ? "「直す」ボタン" : h("kbd", {}, "E");
      if (key.startsWith("near")) el.append(h("div", { class: "line" }, E, ` 明かりを直す（${room(self.lampNear)}）`));
      else if (key.startsWith("fix")) el.append(h("div", { class: "line" }, `${room(self.lampNear)}の明かりを修理中`), h("div", { class: "bar" }, h("i")), h("div", { class: "sub" }, "後ろは見えない。動くとやめる（進みは残る）"));
      else if (key.startsWith("shut")) el.append(h("div", { class: "line" }, `出口は閉まっている。あと ${NEED - m.fixed} つ直すと開く`));
      else if (key === "go") el.append(h("div", { class: "line go" }, "出口が開いた！ 緑の場所から外へ逃げろ"));
      else if (key === "held") el.append(h("div", { class: "line hunt" }, "鎖につかまった！"));
      else if (key === "lit") el.append(h("div", { class: "line" }, "まぶしい！ 足が鈍る"));
      else if (key === "beam") el.append(h("div", { class: "line go" }, "鬼がひるんでいる。照らしつづけろ"));
      else if (key.startsWith("hunt")) el.append(h("div", { class: "line hunt" }, `${nameOf(f.c)} を追っている`));
      el.hidden = !el.firstChild;
    }
    if (key.startsWith("fix")) el.querySelector(".bar i").style.width = pct + "%";
    if (oni && f) drawAct();
    if (oni && f) {
      $("#rage").style.setProperty("--k", (f.h / 100).toFixed(2));
      $("#rage b").textContent = (f.sp / 100 / RUN).toFixed(2) + "倍";
    }
    $("#b-fix").classList.toggle("can", self.lampNear >= 0);
  }

  /** 鬼の技のようす */
  function drawAct() {
    const el = $("#act");
    const a = f.a;
    el.hidden = !a;
    if (!a) return;
    const [s, v] = a;
    const key = input.st.touch ? "ボタン" : "クリック";
    const T = m.kind === "kasumi"
      ? [["透明", `${key}で姿を現す。透明のままではつかまえられない`, 1], ["姿を現している…", "", 1 - v / 100 / st.mat], ["つかまえられる", `足がとても遅い。${key}で消える`, 1], ["消えていく…", "", 0.5]]
      : [["鎖", `走りながら${key}で投げる（${st.range}mまで）`, 1], ["ふりかぶっている…", "", 1], ["鎖", "", 1], ["引き寄せている", "", 1], ["はずれた", "", 0], ["鎖をたぐっている", "", 1 - v / 100]];
    const [t, sub, k] = T[s] || T[0];
    if (el.dataset.k !== s + t + sub) {
      el.dataset.k = s + t + sub;
      $("#act b").textContent = t;
      $("#act span").textContent = sub;
      el.className = "s" + s;
    }
    $("#act i").style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
  }

  function feed(text, cls = "") {
    const el = h("div", { class: cls }, text);
    $("#feed").prepend(el);
    while ($("#feed").children.length > 4) $("#feed").lastChild.remove();
    setTimeout(() => el.classList.add("bye"), 3600);
    setTimeout(() => el.remove(), 4300);
  }
  function banner(title, sub, cls = "") {
    const el = $("#banner");
    clear(el);
    el.className = cls;
    add(el, h("b", {}, title), sub && h("span", {}, sub));
    el.hidden = false;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => (el.hidden = true), 3200);
  }

  // ── できごと ──
  function onEv(e) {
    if (!m || !map) return;
    const mine = e.i === m.me;
    switch (e.k) {
      case "start":
        banner(oni ? "狩りの時間だ" : "明かりを直せ", oni ? `${m.limit}回つかまえれば勝ち` : `${NEED}つ直して、外へ逃げろ`, oni ? "red" : "");
        break;
      case "chase":
        reveal(e.kind);
        if (oni) sfx.chase();
        else if (mine) {
          sfx.chase();
          banner("見つかった！", "角を曲がって、姿をかくせ", "red");
        } else feed(`${nameOf(e.i)} が追われている`, "warn");
        break;
      case "hook":
        if (mine) banner("鎖につかまった！", "", "red");
        else if (!oni) feed(`${nameOf(e.i)} が鎖で引き寄せられている`, "warn");
        break;
      case "caught":
        reveal(e.kind);
        if (mine) scare(e.kind);
        else if (oni) {
          sfx.catchHit();
          world.grab();
          feed(`${nameOf(e.i)} をつかまえた（${e.n} / ${m.limit}）`, "bad");
        } else {
          sfx.far();
          feed(`${nameOf(e.i)} がつかまった（${e.n} / ${m.limit}）`, "bad");
        }
        break;
      case "wake":
        if (mine) {
          sfx.wake();
          feed("別の場所で目をさました。4秒はつかまらない");
        }
        break;
      case "fixed": {
        const l = map.lamps[m.lamps[e.l]];
        const p = ear(l.x, l.z, 70, 1);
        sfx.lampOn(p, e.by.includes(m.me));
        if (e.by.includes(m.me)) self.want = false;
        syncButtons();
        feed(`${l.room}の明かりがついた`, "good");
        break;
      }
      case "open":
        sfx.open();
        banner("出口が開いた", oni ? "だれも外に出すな" : "緑の場所から外へ逃げろ", oni ? "red" : "green");
        break;
      case "power":
        sfx.power();
        feed(`鬼が「${POWERS[e.id].name}」${e.lv > 1 ? "Ⅰ Ⅱ Ⅲ".split(" ")[e.lv - 1] : ""}を手に入れた`, "bad");
        break;
      case "black":
        sfx.black();
        feed("停電だ…直した明かりが消えた", "bad");
        break;
      case "out":
        feed(`${nameOf(e.i)} が外に出た`, "good");
        break;
      case "end":
        setChase(0);
        sfx.win((e.win === "oni") === oni);
        input.enable(false);
        input.unlock();
        break;
      default:
    }
  }

  /** 修理側: はじめて見つかった・つかまったとき、鬼の正体が分かる */
  let revealed = 0;
  function reveal(kind) {
    if (oni || !kind || revealed === m.no) return;
    revealed = m.no;
    feed(`鬼の正体は「${KINDS[kind].name}」— ${KINDS[kind].tag}`, "bad");
  }

  function scare(kind) {
    const weak = settings.weak;
    sfx.caught(weak);
    self.want = false;
    self.hurt = weak ? 0.2 : 1;
    const el = $("#scare");
    $("#scare img").src = imgUrl(`oni-${kind}.webp`);
    el.className = weak ? "weak" : "";
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add("go");
    if (!weak) navigator.vibrate?.([60, 40, 160]);
    clearTimeout(scare.t);
    scare.t = setTimeout(() => {
      el.hidden = true;
      el.classList.remove("go");
    }, 2300);
  }
  for (const k of Object.keys(KINDS)) new Image().src = imgUrl(`oni-${k}.webp`); // 先に読んでおく

  addEventListener("resize", () => mini.layout());

  const api = {
    dbg: null,
    setMatch,
    start,
    stop,
    onRt,
    onEv,
    input,
    world,
    self,
    lock: () => input.lock(),
    initSound,
    get frame() {
      return f;
    },
    get match() {
      return m;
    },
    apply() {
      input.setSens(settings.sens);
      world.setQuality(settings.quality);
    },
  };
  return api;
}
