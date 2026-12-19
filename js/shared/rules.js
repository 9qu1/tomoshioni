// 灯し鬼：画面とサーバーの両方が使う決まり（数字はここだけを直す）

// ── 人数・勝ち負け（ユーザー指定: 修理4人＋鬼1人・明かり10個・5個直して外へ・合計12回つかまると負け） ──
export const MAX_PLAYERS = 5;
export const FIXERS = 4;
export const LAMPS = 10;
export const NEED = 5;
export const MAX_CAUGHT = 12; // ふつうの回数（ユーザー指定）
export const LIMITS = [6, 9, 12]; // 待合室で選べる「負けになる回数」

export const MAPS = [
  { id: "school", name: "廃校", desc: "中庭・体育館・プールをぐるりと回れる" },
  { id: "hospital", name: "廃病院", desc: "病室が並ぶ長い廊下・手術室・ボイラー室" },
];

// ── 動き（m・秒） ──
export const BODY_R = 0.3;
export const RUN = 4.0; // 修理する人の足
export const SNEAK = 1.9; // しのび足（足音が出ない）
export const BACK = 0.6; // 後ろ向きに下がるときの速さ（何倍か）。照らしながら下がりつづけられないように
// 鬼の足（修理する人の何倍か）: 追いはじめ 2/3 → 追いつづけると 1.15倍（12/16 夜 ユーザー「これがデフォ値で」）
export const ONI_BASE = 0.667;
export const ONI_TOP = 1.15;
export const HEAT_SEC = 5; // 追いはじめてから、いちばん速くなるまでの秒
export const HEAT_COOL = 5; // 見失ってから元の速さに戻るまでの秒
export const CHASE_SEE = 16; // 追いかけが始まる距離（見えているとき）
export const CHASE_KEEP = 24; // 追いかけが続く距離
export const CHASE_LOST = 2.2; // この秒数見えなければ見失う
export const CATCH_R = 1.2; // つかまえる距離（触れたら）

// ライトで照らすと鬼がひるむ（何人で照らしても同じ）
export const LIT_SLOW = 0.6; // 照らされているあいだの足（何倍か）
export const LIT_R = [9, 7.5, 6, 5]; // 届く距離（「闇を呼ぶ」の段ごと）
export const LIT_COS = 0.957; // 光のまんなか（約17度）に入れる

export const REPAIR_SEC = 90; // 1人で直すのにかかる秒
export const REPAIR_RATE = [0, 1, 1.75, 2.3, 2.7]; // 2人・3人・4人でいっしょに直すときの速さ
export const REPAIR_R = 1.5; // 直せる距離（立つ場所から）
export const FIX_LOOK = 0.42; // 修理中に見回せる角度（左右・ラジアン）。後ろは見えない

export const CAUGHT_SEC = 2.4; // つかまってから別の場所で目をさますまで
export const SAFE_SEC = 4; // 目をさましてから、つかまらない秒
export const STUN_SEC = 2.6; // つかまえた鬼が動けない秒
export const PICK_SEC = 15; // 鬼の力をえらぶ秒（すぎたらおまかせ）
export const WARP_MIN = 24; // とばされる場所は、鬼からこれ以上はなれたところ

export const HEART_R = 12; // 心音が聞こえる距離
export const STEP_R = 9; // 鬼の足音が聞こえる距離
export const EAR_R = 11; // 鬼に、修理の音が聞こえる距離（音だけ。地図には出さない）

// ── 鬼の種類（鬼になった人が、始まる前にえらぶ） ──
//   base・top: 足の速さ（追いはじめ → いちばん速いとき）／heart・step: 心音・足音の届く距離（何倍か）／reach: 手の長さに足す m
export const KINDS = {
  hannya: { name: "般若", yomi: "はんにゃ", tag: "くせのない鬼", base: ONI_BASE, top: ONI_TOP, heart: 1, step: 1, reach: 0, eye: 1.92, size: 1, desc: "特別な力はない。見つけて、追いつづけて、つかまえる", act: null },
  kasumi: { name: "霞", yomi: "かすみ", tag: "透明になれる鬼", base: 0.35, top: 0.35, cloak: 0.85, heart: 0.7, step: 0.5, reach: 0.35, eye: 1.85, size: 1, desc: "透明のまま歩き回れる。つかまえるには姿を現す。そのあいだは足がとても遅い", act: "cloak" },
  kagenui: { name: "影縫", yomi: "かげぬい", tag: "音のない鬼", base: 0.6, top: 1.05, heart: 0, step: 0, reach: 0, eye: 1.68, size: 0.92, desc: "足音も心音もしない。足は遅い。背中にしのび寄る", act: null, silent: true },
  goura: { name: "剛羅", yomi: "ごうら", tag: "大きくて速い鬼", base: 0.74, top: 1.25, heart: 1.7, step: 1.8, reach: 0.6, eye: 2.2, size: 1.16, desc: "足が速く、腕も長い。足音と心音は遠くまで響く", act: null },
  sabaku: { name: "鎖縛", yomi: "さばく", tag: "鎖で引き寄せる鬼", base: 0.65, top: 1.0, heart: 1, step: 1, reach: 0, eye: 1.92, size: 1, desc: "走りながら鎖を投げ、当たった人を手もとへ引き寄せてつかまえる。足は遅い", act: "chain" },
};
export const KIND_IDS = Object.keys(KINDS);
export const CLOAK = { mat: [0.9, 0.65, 0.45], fade: 0.5, seeR: 5.5 }; // 姿を現すまでの秒・消えるまでの秒・透明でもゆらぎが見える距離
// 鎖: ふりかぶる秒・飛ぶ速さ・届く距離・当たる太さ・引く速さ・はずしてたぐる秒（そのあいだの足）・次まで
//   ★走りながら投げられる（12/16 夜 ユーザー「鎖縛は弱かった。走りながら投げれるように」）。足が落ちるのは、はずしたときだけ
export const CHAIN = { wind: 0.35, speed: 20, range: [12, 14, 16, 18], hit: 0.9, pull: 10, back: 0.7, slow: 0.7, cool: [3, 2.7, 2.4, 2] };

export const TICK_MS = 66;
export const INTRO_SEC = 14;
export const CAP_SEC = 30 * 60; // ずっと終わらない試合の安全弁

// 直す明かり・出口の条件
export const EXIT_RULES = [
  { id: "one", name: "だれか1人が外に出たら勝ち" },
  { id: "all", name: "全員が外に出たら勝ち" },
];

// ── 鬼の力（つかまえるたびに3つ出て、1つえらぶ） ──
//   ★場所が分かる力は入れない（12/16 夜 ユーザー「場所がわかる鬼の能力は強すぎだった。そういう系はなしに」）
//   only: その鬼だけ／not: その鬼には出さない
export const POWERS = {
  quiet: { name: "しのびよる影", max: 3, icon: "quiet", not: ["kagenui"], desc: ["足音と心音が聞こえる距離が短くなる", "足音と心音がもっと小さくなる", "足音と心音がほとんど聞こえなくなる"] },
  legs: { name: "鬼の脚", max: 3, icon: "legs", desc: ["足が少し速くなる", "足がもっと速くなる", "足がとても速くなる"] },
  dark: { name: "闇を呼ぶ", max: 3, icon: "dark", desc: ["世界が暗くなり、懐中電灯が弱まる", "世界がもっと暗くなる", "ほとんど何も見えない闇になる"] },
  rage: { name: "執念", max: 3, icon: "rage", not: ["kasumi"], desc: ["追いかけているときの加速が早くなる", "加速がもっと早くなる", "加速がとても早く、見失っても冷めにくい"] },
  arm: { name: "長い腕", max: 2, icon: "arm", desc: ["少し離れていても、つかまえられる", "もっと離れていても、つかまえられる"] },
  curse: { name: "錆びの呪い", max: 3, icon: "curse", desc: ["修理にかかる時間が長くなる", "修理がもっと遅くなる", "修理がとても遅くなる"] },
  blackout: { name: "停電", max: 2, icon: "blackout", desc: ["つかまえるたび、直した明かりが12秒消える", "消えている時間が24秒になる"] },
  mist: { name: "霧散", max: 2, icon: "mist", only: ["kasumi"], desc: ["姿を現すまでが短くなる", "ほとんど一瞬で姿を現す"] },
  links: { name: "継ぎ鎖", max: 3, icon: "links", only: ["sabaku"], desc: ["鎖が遠くまで届き、次を早く投げられる", "もっと遠くまで届く", "とても遠くまで届く"] },
};
export const powersFor = kind => Object.keys(POWERS).filter(k => (!POWERS[k].only || POWERS[k].only.includes(kind)) && !POWERS[k].not?.includes(kind));

/** 鬼の種類と力の段から、そのときの数字を出す */
export function powerStats(p = {}, kind = "hannya") {
  const k = KINDS[kind] || KINDS.hannya;
  const lv = n => p[n] || 0;
  return {
    heartR: HEART_R * k.heart * [1, 0.72, 0.48, 0.26][lv("quiet")],
    stepR: STEP_R * k.step * [1, 0.7, 0.45, 0.22][lv("quiet")],
    base: k.base + 0.05 * lv("legs"),
    ramp: k.top - k.base,
    cloak: (k.cloak || 0) + 0.05 * lv("legs"),
    heatSec: HEAT_SEC / [1, 1.35, 1.75, 2.2][lv("rage")],
    coolSec: HEAT_COOL * [1, 1, 1.2, 1.8][lv("rage")],
    catchR: CATCH_R + k.reach + 0.35 * lv("arm"),
    repair: [1, 0.87, 0.76, 0.66][lv("curse")],
    blackout: [0, 12, 24][lv("blackout")],
    dark: lv("dark"),
    litR: LIT_R[lv("dark")],
    mat: CLOAK.mat[lv("mist")],
    range: CHAIN.range[lv("links")],
    cool: CHAIN.cool[lv("links")],
  };
}

export const fixerSpeed = sneak => (sneak ? SNEAK : RUN);
export const oniSpeed = (st, heat) => RUN * (st.base + st.ramp * heat);

// 修理する人の色（ヘルメット・地図・名前）
export const COLORS = ["#ffcc3d", "#58c4ff", "#86e27c", "#ff8fb4"];
export const ONI_COLOR = "#ff3b30";

// 位置の知らせの印（ビット）
export const F = { MOVE: 1, SNEAK: 2, LIGHT: 4, FIX: 8, CHASED: 16, OUT: 32, SAFE: 64, GONE: 128, CLOAK: 256, LIT: 512, ACT: 1024, HELD: 2048 };
// CLOAK=透明・LIT=鬼:照らされている／人:いま鬼を照らしている・ACT=姿を現す途中／鎖のふりかぶり・HELD=鎖で引かれている
