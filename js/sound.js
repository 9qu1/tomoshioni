// 灯し鬼：音（ゲームの音は全部その場で作る。ファイルは待合室の曲 audio/lobby.mp3 だけ）
//   ・聞こえる場所があるもの（鬼の足音・修理の音・明かりのうなり）は、左右と大きさと「壁ごしのこもり」を付ける
//   ・心音は、鬼が近いほど速く大きく
//   音量は3つ（設定の画面・2026-12-23）: 全体 master ／ 試合の音 fxBus（効果音とうなり。comp のあと）／ 待合室の曲 musicBus
//     つなぎ方: comp → fxBus → master → スピーカー、 曲 → musicBus → master
let ac = null;
let master = null;
let fxBus = null;
let musicBus = null;
let comp = null;
let noiseBuf = null;
const level = { all: 0.8, fx: 1, music: 1 };

export function initSound() {
  if (ac) {
    if (ac.state === "suspended") ac.resume().catch(() => {});
    if (musicWant) startMusic();
    return;
  }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  ac = new C();
  comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 5;
  master = ac.createGain();
  master.gain.value = level.all;
  fxBus = ac.createGain();
  fxBus.gain.value = level.fx;
  musicBus = ac.createGain();
  musicBus.gain.value = level.music;
  comp.connect(fxBus).connect(master).connect(ac.destination);
  musicBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  if (musicWant) startMusic();
}
/** 音量: { all 全体, fx 試合の音, music 待合室の曲 }（どれも 0〜1。渡したものだけ変える） */
export function setVolume(v) {
  for (const [k, node] of [["all", master], ["fx", fxBus], ["music", musicBus]]) {
    if (typeof v[k] !== "number" || !Number.isFinite(v[k])) continue;
    level[k] = Math.max(0, Math.min(1, v[k]));
    if (node) node.gain.setTargetAtTime(level[k], ac.currentTime, 0.03);
  }
}
/** 試験用: いまの音量と、曲が鳴っているか */
export function soundState() {
  return { ...level, ready: !!ac, state: ac?.state || "", playing: !!music };
}

// ── 部品 ──
const now = () => ac.currentTime;
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function out(pan = 0, cut = 20000) {
  const p = ac.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  const f = ac.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = cut;
  f.connect(p).connect(comp);
  return f;
}
function hiss(t, dur, type, freq, q, peak, dest, a = 0.003) {
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  env(g, t, a, peak, dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + a + 0.05);
}
function tone(t, dur, type, f0, f1, peak, dest, a = 0.004) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ac.createGain();
  env(g, t, a, peak, dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + a + 0.05);
}

/** 場所のある音: { pan, gain, cut }（play.js が、向きと距離と壁から出す） */
const at = p => out(p.pan, p.cut);

export const sfx = {
  step(p, floor = "floor", k = 1) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain * k;
    const wood = floor === "wood";
    hiss(t, 0.07, "lowpass", wood ? 420 : 700, 1, 0.5 * g, d);
    tone(t, 0.09, "sine", wood ? 120 : 95, 55, 0.4 * g, d);
    if (floor === "ground") hiss(t, 0.13, "bandpass", 2400, 0.7, 0.22 * g, d);
    else if (floor === "tile") hiss(t, 0.03, "highpass", 2500, 1, 0.16 * g, d);
    if (wood && Math.random() < 0.12) tone(t + 0.02, 0.18, "triangle", 210 + Math.random() * 90, 170, 0.05 * g, d, 0.05);
  },
  oniStep(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    tone(t, 0.26, "sine", 78, 30, 1.1 * g, d, 0.006);
    hiss(t, 0.16, "lowpass", 260, 1, 0.9 * g, d);
    hiss(t + 0.07, 0.22, "bandpass", 900, 0.8, 0.14 * g, d, 0.04); // 引きずる
  },
  heart(k) {
    if (!ac) return;
    const t = now(), d = out(0, 220);
    tone(t, 0.16, "sine", 62, 38, 0.9 * k, d, 0.01);
    tone(t + 0.19, 0.2, "sine", 52, 34, 0.62 * k, d, 0.01);
  },
  ratchet(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      hiss(t + i * 0.075, 0.02, "bandpass", 3200 + Math.random() * 900, 5, 0.5 * g, d);
      tone(t + i * 0.075, 0.03, "square", 1100 + Math.random() * 300, 700, 0.06 * g, d);
    }
  },
  lampOn(p, near) {
    if (!ac) return;
    const t = now(), d = at(p), g = Math.max(p.gain, near ? 0.5 : 0.25);
    hiss(t, 0.06, "lowpass", 900, 1, 0.9 * g, d);
    tone(t, 0.12, "square", 160, 90, 0.2 * g, d);
    for (const [f, dl] of [[523, 0.12], [784, 0.2], [1046, 0.3]]) tone(t + dl, 1.3, "sine", f, f, 0.12 * g, d, 0.02);
    tone(t + 0.05, 1.8, "sawtooth", 100, 100, 0.03 * g, d, 0.2);
  },
  /** 霞が姿を現す・消える */
  appear(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    hiss(t, 0.75, "bandpass", 700, 0.7, 0.8 * g, d, 0.5);
    tone(t, 0.8, "sawtooth", 70, 190, 0.22 * g, d, 0.6);
  },
  vanish(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    hiss(t, 0.7, "bandpass", 1500, 0.6, 0.4 * g, d, 0.02);
    tone(t, 0.6, "sine", 190, 60, 0.2 * g, d, 0.02);
  },
  /** 鎖: 投げる・当たる・引く・はずれる */
  /** ふりかぶり: じゃらっと鳴る（逃げている人が、音でよけられるように） */
  chainWind(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    for (let i = 0; i < 7; i++) tone(t + i * 0.045, 0.045, "square", 900 + i * 130 + Math.random() * 500, 800, 0.09 * g, d);
    hiss(t, 0.32, "bandpass", 1200, 1.2, 0.45 * g, d, 0.12);
  },
  chainThrow(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    hiss(t, 0.25, "bandpass", 1800, 0.8, 0.6 * g, d, 0.02);
    for (let i = 0; i < 9; i++) tone(t + i * 0.055, 0.05, "square", 1900 + Math.random() * 900, 1300, 0.07 * g, d);
  },
  chainHit(p) {
    if (!ac) return;
    const t = now(), d = at(p), g = Math.max(0.3, p.gain);
    hiss(t, 0.14, "lowpass", 1400, 1, 1 * g, d);
    tone(t, 0.3, "sine", 130, 45, 0.9 * g, d);
  },
  chainDrag(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    for (let i = 0; i < 3; i++) tone(t + i * 0.04, 0.04, "square", 1500 + Math.random() * 1200, 1100, 0.08 * g, d);
  },
  /** ライトで鬼がひるむ */
  flinch(p) {
    if (!ac || p.gain < 0.01) return;
    const t = now(), d = at(p), g = p.gain;
    tone(t, 0.5, "sawtooth", 240, 130, 0.2 * g, d, 0.03);
    hiss(t, 0.4, "bandpass", 900, 1.5, 0.35 * g, d, 0.03);
  },
  caught(weak) {
    if (!ac) return;
    const t = now(), d = out(0, 9000), k = weak ? 0.25 : 1;
    const ws = ac.createWaveShaper();
    ws.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh((i / 128 - 1) * 5));
    const g = ac.createGain();
    g.gain.value = 0.55 * k;
    ws.connect(g).connect(d);
    for (const [f, f2] of [[620, 190], [655, 170], [1240, 320]]) tone(t, 0.95, "sawtooth", f, f2, 0.34, ws, 0.01);
    hiss(t, 0.8, "bandpass", 1600, 0.6, 0.7, ws, 0.005);
    tone(t, 0.7, "sine", 90, 24, 1.1 * k, d, 0.005);
  },
  catchHit() {
    if (!ac) return;
    const t = now(), d = out(0, 6000);
    tone(t, 0.5, "sine", 110, 28, 1, d, 0.004);
    hiss(t, 0.3, "lowpass", 1200, 1, 0.8, d);
    tone(t + 0.1, 1.2, "sawtooth", 55, 41, 0.22, out(0, 500), 0.1);
  },
  far(k = 1) {
    // どこかでだれかがつかまった
    if (!ac) return;
    const t = now(), d = out(Math.random() * 1.2 - 0.6, 900);
    tone(t, 1.1, "sawtooth", 480, 180, 0.2 * k, d, 0.04);
    tone(t, 1.4, "sine", 70, 40, 0.5 * k, d, 0.02);
  },
  wake() {
    if (!ac) return;
    const t = now(), d = out(0, 1500);
    hiss(t, 0.9, "bandpass", 500, 0.7, 0.3, d, 0.4);
    tone(t, 0.9, "sine", 60, 130, 0.2, d, 0.5);
  },
  power() {
    if (!ac) return;
    const t = now(), d = out(0, 1400);
    for (const f of [55, 82.5, 110.7, 116]) tone(t, 2.2, "sawtooth", f, f * 0.94, 0.16, d, 0.12);
    hiss(t, 1.4, "bandpass", 300, 0.6, 0.3, d, 0.3);
  },
  chase() {
    if (!ac) return;
    const t = now(), d = out(0, 3000);
    for (const f of [146, 155, 220]) tone(t, 1.3, "sawtooth", f, f * 1.02, 0.11, d, 0.02);
    tone(t, 0.6, "sine", 72, 36, 0.8, d);
  },
  open() {
    if (!ac) return;
    const t = now(), d = out(0, 4200);
    for (let i = 0; i < 4; i++) {
      tone(t + i * 0.5, 0.24, "square", 660, 660, 0.09, d, 0.01);
      tone(t + i * 0.5 + 0.25, 0.22, "square", 520, 520, 0.09, d, 0.01);
    }
    tone(t, 1.6, "sawtooth", 48, 60, 0.3, out(0, 400), 0.3);
  },
  black() {
    if (!ac) return;
    const t = now(), d = out(0, 2600);
    tone(t, 1.2, "sawtooth", 130, 20, 0.35, d, 0.01);
    hiss(t, 0.2, "highpass", 3000, 1, 0.4, d);
  },
  win(ok) {
    if (!ac) return;
    const t = now(), d = out(0, 5000);
    const notes = ok ? [262, 330, 392, 523] : [110, 104, 98, 73];
    notes.forEach((f, i) => tone(t + i * (ok ? 0.16 : 0.4), ok ? 1.4 : 2, ok ? "triangle" : "sawtooth", f, f, ok ? 0.22 : 0.18, d, 0.03));
  },
  ui() {
    if (!ac) return;
    hiss(now(), 0.025, "bandpass", 1800, 3, 0.25, out(0));
  },
  creak() {
    // ときどき、どこかで建物がきしむ
    if (!ac) return;
    const t = now(), d = out(Math.random() * 1.8 - 0.9, 700 + Math.random() * 900);
    const k = Math.random();
    if (k < 0.4) tone(t, 0.9, "sawtooth", 130 + Math.random() * 60, 90, 0.06, d, 0.3);
    else if (k < 0.7) {
      hiss(t, 0.06, "lowpass", 500, 1, 0.3, d);
      hiss(t + 0.28, 0.06, "lowpass", 420, 1, 0.2, d);
    } else hiss(t, 1.8, "bandpass", 420, 2, 0.1, d, 0.9);
  },
};

// ── 流しつづける音（低いうなり・追いかけの緊張） ──
let bed = null;
export function startBed() {
  if (!ac || bed) return;
  const g = ac.createGain();
  g.gain.value = 0;
  g.gain.setTargetAtTime(0.5, now(), 1.5);
  g.connect(comp);
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 150;
  const ng = ac.createGain();
  ng.gain.value = 0.22;
  src.connect(f).connect(ng).connect(g);
  src.start();
  const os = [41, 41.6, 61.7].map(hz => {
    const o = ac.createOscillator();
    o.type = "sine";
    o.frequency.value = hz;
    const og = ac.createGain();
    og.gain.value = 0.09;
    o.connect(og).connect(g);
    o.start();
    return o;
  });
  // 追いかけ
  const cg = ac.createGain();
  cg.gain.value = 0;
  const cf = ac.createBiquadFilter();
  cf.type = "lowpass";
  cf.frequency.value = 900;
  cf.connect(cg).connect(comp);
  const cs = [73.4, 77.8, 110, 116.5].map((hz, i) => {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = hz;
    const og = ac.createGain();
    og.gain.value = 0.05;
    // 拍のように強弱を付ける
    const l = ac.createOscillator();
    l.frequency.value = 2.6 + i * 0.02;
    const lg = ac.createGain();
    lg.gain.value = 0.04;
    l.connect(lg).connect(og.gain);
    l.start();
    o.connect(og).connect(cf);
    o.start();
    return [o, l];
  }).flat();
  bed = { g, cg, cf, all: [src, ...os, ...cs] };
}
export function setChase(k) {
  if (!bed) return;
  bed.cg.gain.setTargetAtTime(k * 0.75, now(), k > 0 ? 0.3 : 0.9);
  bed.cf.frequency.setTargetAtTime(400 + k * 1300, now(), 0.4);
}
export function stopBed() {
  if (!bed) return;
  const b = bed;
  bed = null;
  b.g.gain.setTargetAtTime(0, now(), 0.4);
  b.cg.gain.setTargetAtTime(0, now(), 0.2);
  setTimeout(() => {
    for (const s of b.all) try {
      s.stop();
    } catch {}
    b.g.disconnect();
    b.cg.disconnect();
  }, 2500);
}

// ── 待合室の曲（audio/lobby.mp3・本物のピアノの録音で作った62秒。tools/lobby-music.mjs）──
//   スマホの人が「音が出ているか」を試合の前に確かめられるように（2026-12-23）。大きさは設定の「待合室の曲」と「全体」
//   startMusic は何度呼んでもよい（読み込み中・音の部品がまだなら、用意ができたら鳴らす）。鳴っているかは body の data-music
const MUSIC_URL = new URL("../audio/lobby.mp3", import.meta.url).href;
const MUSIC_GAIN = 0.9;
let music = null;
let musicBuf = null;
let musicLoading = null;
let musicWant = false;
function loadMusic() {
  if (musicBuf || musicLoading || !ac) return;
  musicLoading = fetch(MUSIC_URL)
    .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("曲を読めませんでした"))))
    .then(b => new Promise((res, rej) => ac.decodeAudioData(b, res, rej)))
    .then(buf => {
      musicBuf = buf;
      if (musicWant) startMusic();
    })
    .catch(() => {})
    .finally(() => (musicLoading = null));
}
export function startMusic() {
  musicWant = true;
  if (!ac) return;
  if (ac.state === "suspended") ac.resume().catch(() => {});
  if (music) return;
  if (!musicBuf) return loadMusic();
  const g = ac.createGain();
  g.gain.value = 0;
  g.gain.setTargetAtTime(MUSIC_GAIN, now(), 0.8);
  g.connect(musicBus);
  const src = ac.createBufferSource();
  src.buffer = musicBuf;
  src.loop = true;
  src.connect(g);
  src.start();
  music = { src, g };
  document.body.dataset.music = "on";
}
export function stopMusic() {
  musicWant = false;
  if (!music) return;
  const m = music;
  music = null;
  document.body.dataset.music = "off";
  m.g.gain.setTargetAtTime(0, now(), 0.5);
  setTimeout(() => {
    try {
      m.src.stop();
    } catch {}
    m.g.disconnect();
  }, 2500);
}
/** 音の部品ができた・止まっていたのが動いた → 待っていた曲を鳴らす */
export function wakeMusic() {
  if (musicWant) startMusic();
}
