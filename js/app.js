// 灯し鬼：画面のまとめ役（トップ・待合室・試合・結果）
import { $, $$, h, clear, toast, copyText } from "./dom.js?v=4ea60ee";
import * as store from "./store.js?v=4ea60ee";
import { createRoomClient } from "./net.js?v=4ea60ee";
import { createPlay } from "./play.js?v=4ea60ee";
import { icon } from "./icons.js?v=4ea60ee";
import { setVolume, soundState, sfx, initSound, startMusic, stopMusic } from "./sound.js?v=4ea60ee";
import { imgUrl } from "./world/tex.js?v=4ea60ee";
import { MAPS, EXIT_RULES, MAX_PLAYERS, FIXERS, COLORS, LIMITS, NEED, POWERS, KINDS, KIND_IDS } from "./shared/rules.js?v=4ea60ee";

// 音量: vol 全体・fxVol 試合の音・musicVol 待合室の曲（どれも 0〜1）
const settings = Object.assign({ sens: 1, vol: 0.8, fxVol: 1, musicVol: 1, quality: "auto", weak: false, music: true }, store.load("settings", {}));
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);

const net = createRoomClient({
  onState: render,
  onLeft: why => {
    play?.stop();
    show("home");
    if (why) toast(why);
  },
  onRt: f => play?.onRt(f),
  onEv: e => play?.onEv(e),
});
let play = null;
let view = null;
let shown = "";
let seenResult = 0;

function getPlay() {
  if (play) return play;
  play = createPlay({ net, settings, onMenu: openMenu });
  play.apply();
  if (LOCAL || navigator.webdriver) window.__play = play; // 試験だけ（手元と、自動操作のブラウザ。本番の試験 TARGET=… でも使う）
  return play;
}

function show(name) {
  if (shown === name) return;
  shown = name;
  // 待合室の曲: 待合室にいるあいだだけ（試合が始まったら止める）
  if (name === "lobby" && settings.music) startMusic();
  else stopMusic();
  if (name !== "game") lockLandscape(false);
  $("#front").hidden = name === "game";
  $("#home").hidden = name !== "home";
  $("#lobby").hidden = name !== "lobby";
  $("#game").hidden = name !== "game";
  document.body.dataset.screen = name;
  if (name !== "game") closeMenu();
}

// ── トップ ──
const invited = (new URLSearchParams(location.search).get("r") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
$("#name").value = store.load("name", "");
if (invited) {
  $("#code").value = invited;
  $("#invite").hidden = false;
  $("#invite b").textContent = invited;
  $("#create").classList.remove("main");
  $("#join").classList.add("main");
}
const nameOk = () => {
  const n = $("#name").value.trim();
  if (!n) {
    toast("名前を入れてね");
    $("#name").focus();
    return null;
  }
  store.save("name", n);
  return n;
};
async function enter(btn, fn) {
  const n = nameOk();
  if (!n || btn.disabled) return;
  goFull(); // 押した瞬間でないと全画面にできない（スマホだけ）
  btn.disabled = true;
  getPlay().initSound();
  const r = await fn(n);
  btn.disabled = false;
  if (!r.ok) toast(r.error || "うまくいきませんでした");
}
$("#create").addEventListener("click", e => enter(e.currentTarget, n => net.create(n)));
$("#random").addEventListener("click", e => enter(e.currentTarget, n => net.random(n)));

// トップの「だれかと遊ぶ」に、いま待っている人数（だれかと遊ぶ部屋で、試合が始まっていない人）
//   通信の住所は socket.io.js と同じ考え（本番の画面は meta の住所・手元は同じ場所）
const API = (() => {
  const m = document.querySelector('meta[name="cfio-endpoint"]')?.content?.replace(/\/$/, "") || "";
  return m && !LOCAL && m !== location.origin ? m : "";
})();
async function showWaiting() {
  if (shown !== "home" || document.visibilityState !== "visible") return;
  try {
    const r = await (await fetch(API + "/api/lobby", { cache: "no-store" })).json();
    $("#waiting-n").textContent = r.waiting > 0 ? `いま${r.waiting}人が待っています` : "";
  } catch {
    $("#waiting-n").textContent = "";
  }
}
$("#join").addEventListener("click", e => {
  const code = $("#code").value.trim().toUpperCase();
  if (code.length !== 4) return toast("合言葉は4文字です");
  enter(e.currentTarget, n => net.join(code, n));
});
for (const [a, b] of [["#name", invited ? "#join" : "#create"], ["#code", "#join"]]) $(a).addEventListener("keydown", e => e.key === "Enter" && !e.isComposing && $(b).click());
$("#weak-link").addEventListener("click", openMenu);

// ── スマホ: 全画面・横向き・曲（2026-12-23） ──
//   全画面は、部屋に入るボタンを押した瞬間にたのむ（押したときでないとブラウザが許さない）。Android の Chrome は全画面のあいだ
//   試合中だけ横向きに固定する。iPhone の Safari はページを全画面にできないので、「ホーム画面に追加」を案内する（manifest で全画面・横向き）
const TOUCH = matchMedia("(pointer: coarse)").matches;
const CAN_FULL = !!document.documentElement.requestFullscreen;
const STANDALONE = matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone === true;
function goFull() {
  if (!TOUCH || !CAN_FULL || STANDALONE || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
}
function lockLandscape(on) {
  try {
    if (on) screen.orientation?.lock?.("landscape")?.catch?.(() => {});
    else screen.orientation?.unlock?.();
  } catch {}
}
function syncPhone() {
  $("#full-btn").hidden = !TOUCH || !CAN_FULL || STANDALONE || !!document.fullscreenElement;
  $("#ios-full").hidden = !TOUCH || CAN_FULL || STANDALONE;
  $("#music-toggle").textContent = settings.music ? "曲を止める" : "曲を流す";
  $("#sound-note").classList.toggle("off", !settings.music);
}
$("#full-btn").addEventListener("click", goFull);
document.addEventListener("fullscreenchange", syncPhone);
$("#music-toggle").addEventListener("click", () => {
  initSound();
  settings.music = !settings.music;
  if (settings.music && settings.musicVol < 0.02) settings.musicVol = 0.6; // 曲の音量が0のまま「流す」を押した
  saveSettings();
  if (settings.music && shown === "lobby") startMusic();
  else stopMusic();
  syncPhone();
});
// 読み込み直したあと（まだ画面を押していない）は、ブラウザの決まりで音が出せない → 最初に押した・キーを打ったときに音を用意する
//   待合室でも試合中でも（2026-12-23: 試合中に F5 → 画面を押しても音が出ないままだった）。トップでは押しても何も鳴らない
for (const ev of ["pointerdown", "keydown", "touchend"]) document.addEventListener(ev, e => {
  if (shown !== "home" && e.key !== "Escape") initSound();
}, { capture: true });

// ── 試合のあいだ、ブラウザの近道キーを止める（2026-12-23）──
//   Ctrl＋F（ページ内を探す）・Ctrl＋S・Ctrl＋P・Ctrl＋＋/−（拡大）・F3・F7 など、ページから止められるものだけ。
//   Ctrl＋W・Ctrl＋T・Ctrl＋N・Alt＋F4 はページから止められない（ブラウザの決まり）→ ページを離れる前に確認を出す（beforeunload）
const inMatch = () => shown === "game" && view?.match && view.match.me >= 0 && view.match.phase !== "end";
const CTRL_KEYS = new Set(["KeyF", "KeyG", "KeyS", "KeyP", "KeyD", "KeyH", "KeyJ", "KeyU", "KeyO", "KeyE", "KeyK", "KeyL", "KeyB", "Equal", "Minus", "Semicolon", "Digit0", "NumpadAdd", "NumpadSubtract", "Numpad0"]);
const F_KEYS = new Set(["F1", "F3", "F6", "F7", "F10"]);
addEventListener("keydown", e => {
  if (!inMatch()) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if ((ctrl && !e.shiftKey && CTRL_KEYS.has(e.code)) || F_KEYS.has(e.code) || (e.altKey && !ctrl && /^Key[A-Z]$/.test(e.code))) e.preventDefault();
}, { capture: true });
addEventListener("wheel", e => {
  if (inMatch() && (e.ctrlKey || e.metaKey)) e.preventDefault(); // Ctrl＋ホイールの拡大
}, { passive: false });
addEventListener("beforeunload", e => {
  if (!inMatch()) return;
  e.preventDefault();
  e.returnValue = ""; // 「このサイトを離れますか？」（F5・Ctrl＋W・タブを閉じる・戻る）
});
syncPhone();

// ── 待合室 ──
const inviteUrl = () => location.origin + location.pathname.replace(/[^/]*$/, "") + "?r=" + view.code;
$("#copy").addEventListener("click", async () => toast((await copyText(inviteUrl())) ? "招待リンクをコピーしました" : inviteUrl()));
$("#leave").addEventListener("click", () => net.leave());
// 待合室から設定（音量）を開く。押したときに音の部品も用意する（曲の大きさを聞きながら変えられる）
for (const s of ["#lobby-menu", "#vol-link"]) $(s).addEventListener("click", () => {
  initSound();
  openMenu();
});
$("#start").addEventListener("click", e => {
  const b = e.currentTarget;
  b.disabled = true;
  getPlay().initSound();
  net.emitAck("game:start", {}, { onOk: () => (b.disabled = false), onFail: () => (b.disabled = false) });
});
$("#want-oni").addEventListener("change", e => net.emitAck("room:oni", { on: e.target.checked }, { onFail: () => render(view) }));
$("#fill").addEventListener("change", e => option({ fill: e.target.checked }));
const option = o => net.emitAck("room:options", o, { onFail: () => render(view) });

function drawLobby() {
  const pub = !!view.pub;
  const host = !pub && view.hostId === view.you;
  $("#pub-tag").hidden = !pub;
  $("#pub-rules").hidden = !pub;
  $("#opts").hidden = pub;
  $("#room-code").textContent = view.code;
  $("#count").textContent = `${view.members.length} / ${MAX_PLAYERS}人`;
  const ul = $("#members");
  clear(ul);
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const m = view.members[i];
    if (!m) {
      ul.append(h("li", { class: "empty" }, view.fill ? "コンピュータ" : "空き"));
      continue;
    }
    ul.append(h("li", { class: m.away || !m.on ? "away" : "" },
      h("b", {}, m.name), m.id === view.you && h("small", {}, "あなた"), !pub && m.id === view.hostId && h("small", {}, "ホスト"), m.wantOni && h("small", { class: "want" }, "鬼をやりたい"), m.away && h("small", {}, "離席中"),
      host && m.id !== view.you && h("button", { type: "button", class: "link", onclick: () => net.emitAck("room:kick", { id: m.id }) }, "外す")));
  }
  $("#want-oni").checked = !!view.members.find(m => m.id === view.you)?.wantOni;
  const maps = $("#maps");
  clear(maps);
  for (const m of [...MAPS, { id: "random", name: "おまかせ", desc: "どちらかをくじで" }]) {
    maps.append(h("button", { type: "button", class: "map-card " + m.id + (view.map === m.id ? " on" : ""), disabled: !host, "aria-pressed": view.map === m.id, onclick: () => option({ map: m.id }) }, h("b", {}, m.name), h("span", {}, m.desc)));
  }
  seg($("#rules"), EXIT_RULES, view.exitRule, host, id => option({ exitRule: id }));
  seg($("#limits"), LIMITS.map(n => ({ id: n, name: `${n}回` })), view.limit, host, id => option({ limit: id }));
  $("#fill").checked = view.fill;
  $("#fill").disabled = !host;
  if (pub) {
    // だれかと遊ぶ部屋: 時間になると始まる。ほかに人がいないときだけ「すぐ始める」
    const alone = view.members.filter(m => !m.away).length <= 1;
    $("#start").hidden = !alone;
    $("#start").textContent = "コンピュータとすぐ始める";
    $("#wait").hidden = false;
    $("#wait").classList.add("pub-count");
    tickLobby();
    return;
  }
  $("#wait").classList.remove("pub-count");
  $("#start").textContent = "はじめる";
  $("#start").hidden = !host;
  $("#wait").hidden = host;
  $("#wait").textContent = `${view.members.find(m => m.id === view.hostId)?.name || "ホスト"} さんが始めるのを待っています`;
}
// だれかと遊ぶ部屋の、始まるまで・待合室へ戻るまでの秒（サーバーの時計とのずれを引く）
let skew = 0;
const leftSec = at => Math.max(0, Math.ceil((at - (Date.now() + skew)) / 1000));
function tickLobby() {
  if (!view?.pub) return;
  if (shown === "lobby" && !view.match) {
    const n = view.members.filter(m => !m.away).length;
    $("#wait").textContent = view.startAt ? `あと ${leftSec(view.startAt)} 秒で始まります（${n}人・足りない人数はコンピュータ）` : "まもなく始まります";
  }
  const back = $("#back-in");
  if (back && view.backAt) back.textContent = `${leftSec(view.backAt)} 秒で待合室に戻ります（同じ部屋で次の試合）`;
}
setInterval(tickLobby, 250);
function seg(el, list, cur, on, pick) {
  clear(el);
  for (const o of list) el.append(h("button", { type: "button", class: cur === o.id ? "on" : "", disabled: !on, "aria-pressed": cur === o.id, onclick: () => pick(o.id) }, o.name));
}

// ── 部屋の様子が変わるたび ──
function render(v) {
  if (!v) return;
  if (view && !view.match && v.match && v.match.me >= 0) window.kazoe?.("play"); // 遊ばれた回数（待合室から始まったとき・読みなおしでは増えない）
  view = v;
  if (v.now) skew = v.now - Date.now();
  try {
    const want = "?r=" + v.code;
    if (location.search !== want) history.replaceState(null, "", location.pathname + want);
  } catch {}
  const g = v.match;
  if (!g) {
    play?.stop();
    show("lobby");
    drawLobby();
    return;
  }
  if (g.me < 0) {
    // 試合のとちゅうで来た人
    show("game");
    document.body.dataset.phase = "watch"; // 見ているだけ（縦のままでもよい）
    $("#role").hidden = $("#result").hidden = true;
    $("#hud").hidden = true;
    $("#waiting").hidden = false;
    clear($("#waiting")).append(h("div", { class: "box" }, h("h2", {}, g.phase === "end" ? "もうすぐ次の試合" : "いま試合中です"), h("p", {}, `直した明かり ${g.fixed} / ${NEED}　つかまった ${g.caught} / ${g.limit}`), h("p", {}, "終わったら、待合室に入れます。"), h("button", { type: "button", class: "btn quiet", onclick: () => net.leave() }, "部屋を出る")));
    return;
  }
  $("#waiting").hidden = true;
  $("#hud").hidden = false;
  const fresh = shown !== "game";
  show("game");
  // 読み込み直して、本番のとちゅうに戻った → 押してもらう（音を出すのと、パソコンはマウスで見回すのに、押すのがいる）
  if (fresh && g.phase === "play" && $("#menu").hidden) $("#resume").hidden = false;
  document.body.dataset.phase = g.phase;
  lockLandscape(g.phase !== "end"); // 配役の発表と本番は横向き（全画面のときだけ効く）
  const p = getPlay();
  p.start();
  p.setMatch(g);
  drawRole(g);
  drawResult(g);
}

// ── 配役の発表 ──
let roleNo = 0;
function drawRole(g) {
  const el = $("#role");
  if (g.phase !== "intro") {
    if (!el.hidden) {
      el.hidden = true;
      if (!play.input.st.touch && !play.input.locked()) {
        play.lock();
        setTimeout(() => {
          if (view?.match?.phase === "play" && !play.input.locked() && $("#menu").hidden) $("#resume").hidden = false;
        }, 500);
      }
    }
    return;
  }
  const me = g.players[g.me];
  const oni = me.role === "oni";
  if (roleNo === g.no && !el.hidden) {
    if (oni) markKind(g.kind);
    return;
  }
  roleNo = g.no;
  const mates = g.players.filter(p => p.role !== "oni");
  const boss = g.players.find(p => p.role === "oni");
  clear(el);
  el.className = oni ? "oni" : "fix";
  el.hidden = false;
  $("#resume").hidden = true;
  el.append(h("div", { class: "role-box" },
    h("p", { class: "you" }, `${MAPS.find(m => m.id === g.map).name}　あなたは`),
    h("h2", {}, oni ? "鬼" : "修理する人"),
    h("ul", {}, (oni
      ? [`合計 ${g.limit} 回つかまえれば勝ち。触れればつかまえられる`, "追いはじめは遅い。追いつづけるほど速くなる。ライトで照らされると鈍る"]
      : [`消えた明かりを ${NEED} つ直すと、出口が開く`, g.exitRule === "all" ? "生きのこった全員が外へ出れば勝ち" : "だれか1人でも外へ出れば勝ち", `みんなで合計 ${g.limit} 回つかまると負け`, "修理中は後ろが見えない。鬼はライトで照らすと足が鈍る"]
    ).map(t => h("li", {}, t))),
    oni && h("div", { class: "kinds" }, KIND_IDS.map(k => h("button", { type: "button", "data-kind": k, onclick: () => net.emitAck("game:kind", { id: k }) },
      h("img", { src: imgUrl(`oni-${k}.webp`), alt: "" }), h("b", {}, KINDS[k].name), h("small", {}, KINDS[k].yomi), h("span", {}, KINDS[k].desc)))),
    h("div", { class: "cast" }, mates.map(p => h("span", { style: `--c:${COLORS[p.color]}`, class: p.i === g.me ? "me" : "" }, p.name)), h("span", { class: "boss" }, "鬼：" + boss.name)),
    h("p", { class: "keys" }, play.input.st.touch ? "左をなぞって歩く・右をなぞって見回す・「設定」で音量" : oni ? "WASD 歩く　マウスで見回す　クリックで技　M 地図　Esc 設定（音量）" : "WASD 歩く　マウスで見回す　E 直す　F ライト　Shift しのび足　M 地図　Esc 設定（音量）"),
    h("div", { class: "count" }, h("i", { style: `animation-duration:${g.introLeft}s` })),
    !play.input.st.touch && h("button", { type: "button", class: "btn", id: "ready" }, "ここを押して準備（マウスで見回せるようになる）"),
  ));
  if (oni) markKind(g.kind);
}
function markKind(k) {
  for (const b of $$("#role .kinds button")) b.classList.toggle("on", b.dataset.kind === k);
}
$("#role").addEventListener("click", e => {
  play?.initSound();
  if (e.target.closest(".kinds")) return; // 鬼をえらんでいるあいだは、カーソルを消さない
  play?.lock();
});
document.addEventListener("pointerlockchange", () => {
  const b = $("#ready");
  if (b && document.pointerLockElement) {
    b.textContent = "準備OK。そのまま待ってね";
    b.disabled = true;
  }
});
$("#resume").addEventListener("click", () => {
  $("#resume").hidden = true;
  play?.initSound();
  play?.lock();
});

// ── 結果 ──
function drawResult(g) {
  const el = $("#result");
  if (g.phase !== "end") {
    el.hidden = true;
    return;
  }
  $("#resume").hidden = true;
  closeMenu();
  const r = g.result;
  const me = g.players[g.me];
  const won = (r.win === "oni") === (me.role === "oni");
  const pub = !!view.pub;
  const host = !pub && view.hostId === view.you;
  const key = g.no + ":" + host;
  if (seenResult === key && !el.hidden) return;
  seenResult = key;
  clear(el);
  el.hidden = false;
  el.className = r.win;
  const fix = r.players.filter(p => p.role !== "oni").sort((a, b) => b.lamps - a.lamps || b.fixSec - a.fixSec);
  const oni = r.players.find(p => p.role === "oni");
  el.append(h("div", { class: "box" },
    h("p", { class: "you" }, won ? "あなたの勝ち" : "あなたの負け"),
    h("h2", {}, r.win === "oni" ? "鬼の勝ち" : "修理側の勝ち"),
    h("p", { class: "sum" }, r.win === "oni" ? (r.why === "time" ? "時間切れ。朝は来なかった" : `${r.limit}回つかまえた`) : "明かりを直して、外へ逃げきった", `　${Math.floor(r.sec / 60)}分${r.sec % 60}秒`),
    h("table", {},
      h("thead", {}, h("tr", {}, ["名前", "直した", "修理", "追われた", "照らした", "つかまった"].map(t => h("th", {}, t)))),
      h("tbody", {}, fix.map(p => h("tr", { class: p.i === g.me ? "me" : "" }, h("td", {}, h("i", { class: "dot", style: `--c:${COLORS[p.color]}` }), p.name, p.escaped && h("small", {}, "脱出")), h("td", {}, p.lamps + "個"), h("td", {}, p.fixSec + "秒"), h("td", {}, p.chaseSec + "秒"), h("td", {}, p.litSec + "秒"), h("td", {}, p.caught + "回"))))),
    h("p", { class: "boss" }, `鬼：${oni.name}（${KINDS[r.kind].name}）　つかまえた ${oni.catches}回`),
    h("div", { class: "pws" }, Object.entries(r.powers).map(([k, lv]) => h("span", {}, icon(POWERS[k].icon), POWERS[k].name + (lv > 1 ? "ⅠⅡⅢ"[lv - 1] : "")))),
    h("div", { class: "row" },
      pub ? h("p", { class: "hint", id: "back-in" }, "") : host ? h("button", { type: "button", class: "btn main", id: "again", onclick: () => net.emitAck("game:lobby", {}) }, "待合室へ（もう一度）") : h("p", { class: "hint" }, "ホストが待合室に戻すのを待っています"),
      h("button", { type: "button", class: "btn quiet", onclick: () => net.leave() }, "部屋を出る")),
  ));
}

// ── 設定 ──
function openMenu() {
  if (!$("#menu").hidden) return;
  $("#menu").hidden = false;
  $("#menu-quit").hidden = shown !== "game";
  $("#resume").hidden = true;
  play?.input.unlock();
  play?.input.enable(false);
  seg($("#set-q"), [{ id: "auto", name: "自動" }, { id: "low", name: "軽い" }, { id: "high", name: "きれい" }], settings.quality, true, id => {
    settings.quality = id;
    saveSettings();
    $$("#set-q button").forEach((b, i) => b.classList.toggle("on", ["auto", "low", "high"][i] === id));
  });
  $("#set-sens").value = settings.sens;
  for (const [id, k] of VOLS) $(`#set-${id}`).value = settings[k];
  showVols();
  $("#set-weak").checked = settings.weak;
}
// 音量の3つ: [画面の id, settings の名前]
const VOLS = [["vol", "vol"], ["fx", "fxVol"], ["music", "musicVol"]];
function showVols() {
  for (const [id, k] of VOLS) {
    const o = $(`#out-${id}`);
    o.textContent = Math.round(settings[k] * 100) + "%";
    o.classList.toggle("zero", settings[k] < 0.01);
  }
}
const applyVolume = () => setVolume({ all: settings.vol, fx: settings.fxVol, music: settings.musicVol });
function closeMenu() {
  if ($("#menu").hidden) return;
  $("#menu").hidden = true;
  if (shown === "game" && view?.match?.phase === "play") {
    play.input.enable(true);
    play.lock();
  }
}
function saveSettings() {
  store.save("settings", settings);
  applyVolume();
  play?.apply();
}
$("#menu-close").addEventListener("click", closeMenu);
$("#menu-quit").addEventListener("click", () => {
  closeMenu();
  net.leave();
});
$("#set-sens").addEventListener("input", e => {
  settings.sens = Number(e.target.value);
  saveSettings();
});
for (const [id, k] of VOLS) $(`#set-${id}`).addEventListener("input", e => {
  initSound();
  settings[k] = Number(e.target.value);
  // 曲を止めていた人が「待合室の曲」を動かした → 聞きながら合わせられるように流す
  if (k === "musicVol" && settings.musicVol > 0 && !settings.music) {
    settings.music = true;
    if (shown === "lobby") startMusic();
    syncPhone();
  }
  saveSettings();
  showVols();
});
// 手をはなしたら、試しに心音を1回（試合の本番のあいだは鳴らさない: 鬼が近いのとまちがえる）
for (const id of ["vol", "fx"]) $(`#set-${id}`).addEventListener("change", () => {
  if (view?.match?.phase !== "play") sfx.heart(0.8);
});
$("#set-weak").addEventListener("change", e => {
  settings.weak = e.target.checked;
  saveSettings();
});
applyVolume();
if (LOCAL || navigator.webdriver) window.__sound = soundState; // 試験だけ

// ── はじまり ──
show("home");
showWaiting();
setInterval(showWaiting, 20000);
if (net.seat) {
  if (invited && invited !== net.seat.code) net.forget();
  else net.resume();
}
