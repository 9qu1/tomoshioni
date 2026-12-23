// 灯し鬼：壁・床の絵を読む（絵が読めないときは、その場で描いた簡単な絵で代わりをする）
import * as THREE from "./three.js?v=93d102f";
import { KIND_IDS } from "../shared/rules.js?v=93d102f";

const V = new URL(import.meta.url).search; // 版の印（?v=…）を絵にも付ける
export const imgUrl = name => new URL(`../../img/${name}`, import.meta.url).href + V;

function canvasTex(draw, w = 256, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  return setup(new THREE.CanvasTexture(c));
}
function setup(t, aniso = 4) {
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; // 鏡のようにくり返すと、つなぎ目が見えない
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
const noise = (g, w, h, base, amp, n = 9000) => {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * amp})`;
    const s = 1 + Math.random() * 3;
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
};

const FALLBACK = {
  wall: (g, w, h) => noise(g, w, h, "#c9c3b4", 0.08),
  wains: (g, w, h) => {
    noise(g, w, h, "#5a3b28", 0.08);
    g.fillStyle = "rgba(0,0,0,.6)";
    for (let i = 0; i < 8; i++) g.fillRect((i * w) / 8, 0, 2, h);
  },
  tile: (g, w, h) => {
    noise(g, w, h, "#c6c6bd", 0.06);
    g.fillStyle = "rgba(60,50,40,.8)";
    for (let i = 0; i < 8; i++) {
      g.fillRect((i * w) / 8, 0, 2, h);
      g.fillRect(0, (i * h) / 8, w, 2);
    }
  },
  floor: (g, w, h) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = (i + j) % 2 ? "#77796c" : "#5c6660";
      g.fillRect((i * w) / 4, (j * h) / 4, w / 4, h / 4);
    }
    for (let i = 0; i < 7000; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = "rgba(0,0,0,.5)";
    for (let i = 0; i < 4; i++) {
      g.strokeRect((i * w) / 4, -2, w / 4, h + 4);
      g.strokeRect(-2, (i * h) / 4, w + 4, h / 4);
    }
  },
  wood: (g, w, h) => {
    for (let i = 0; i < 12; i++) {
      const k = 60 + Math.random() * 26;
      g.fillStyle = `rgb(${k + 30},${k},${k - 26})`;
      g.fillRect(0, (i * h) / 12, w, h / 12);
      g.fillStyle = "rgba(0,0,0,.65)";
      g.fillRect(0, (i * h) / 12, w, 2);
      g.fillRect(((i * 0.37) % 1) * w, (i * h) / 12, 2, h / 12);
      for (let k2 = 0; k2 < 26; k2++) {
        g.fillStyle = `rgba(20,10,4,${Math.random() * 0.18})`;
        g.fillRect(Math.random() * w, (i * h) / 12 + Math.random() * (h / 12), 20 + Math.random() * 80, 1);
      }
    }
  },
  ceil: (g, w, h) => {
    noise(g, w, h, "#a8a698", 0.07);
    g.fillStyle = "rgba(30,30,28,.35)";
    for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 8) g.fillRect(x + 3, y + 3, 2, 2);
    g.fillStyle = "rgba(40,40,40,.8)";
    for (const k of [0, w / 2]) {
      g.fillRect(k, 0, 3, h);
      g.fillRect(0, k, w, 3);
    }
  },
  ground: (g, w, h) => {
    noise(g, w, h, "#3d3a30", 0.14, 14000);
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = `rgba(${90 + Math.random() * 50},${90 + Math.random() * 40},50,.4)`;
      const x = Math.random() * w, y = Math.random() * h;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.random() * 8 - 4, y - Math.random() * 9);
      g.stroke();
    }
  },
};

const loader = () => new THREE.TextureLoader();
const load = url => new Promise(res => loader().load(url, res, undefined, () => res(null)));

const FILES = {
  school: { wall: "wall_school.webp", wains: "wains.webp", tile: "tile_wall.webp", floor: "floor_school.webp", wood: "floor_wood.webp", ceil: "ceiling.webp", ground: "ground.webp" },
  hospital: { wall: "wall_hospital.webp", wains: "wains.webp", tile: "tile_wall.webp", floor: "floor_hospital.webp", wood: "floor_wood.webp", ceil: "ceiling.webp", ground: "ground.webp" },
};

const kept = new Map();
export async function loadTextures(mapId, aniso = 4) {
  const out = {};
  await Promise.all(
    Object.entries(FILES[mapId]).map(async ([k, f]) => {
      if (!kept.has(f)) {
        const t = await load(imgUrl(f));
        kept.set(f, t ? setup(t, aniso) : canvasTex(FALLBACK[k], 512));
      }
      out[k] = kept.get(f);
    }),
  );
  if (!kept.has("prop")) {
    kept.set(
      "prop",
      canvasTex((g, w, h) => {
        // 家具: 汚れとすり傷
        noise(g, w, h, "#d8d6d0", 0.12, 12000);
        for (let i = 0; i < 60; i++) {
          const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 46;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, `rgba(40,30,18,${Math.random() * 0.3})`);
          gr.addColorStop(1, "rgba(40,30,18,0)");
          g.fillStyle = gr;
          g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        for (let i = 0; i < 120; i++) {
          g.strokeStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${Math.random() * 0.25})`;
          g.beginPath();
          const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, l = 5 + Math.random() * 40;
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
          g.stroke();
        }
      }, 512),
    );
    const w = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    w.needsUpdate = true;
    kept.set("white", w);
    // 鬼5体の顔（読めないものは般若の顔で代わりをする）
    const faces = {};
    await Promise.all(
      KIND_IDS.map(async k => {
        const f = await load(imgUrl(`face-${k}.webp`));
        if (f) f.colorSpace = THREE.SRGBColorSpace;
        faces[k] = f;
      }),
    );
    kept.set("faces", faces);
  }
  out.prop = kept.get("prop");
  out.white = kept.get("white");
  out.faces = kept.get("faces");
  out.face = out.faces.hannya;
  return out;
}

/** 札・黒板の文字を1枚の絵にまとめる。signs に uv を書きこむ */
export function signAtlas(signs) {
  const W = 1024;
  const H = 1024;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  const seen = new Map();
  let x = 4, y = 4, row = 0;
  for (const s of signs) {
    const key = (s.kind || "room") + s.text;
    if (!seen.has(key)) {
      const h = s.kind === "chalk" ? 96 : s.kind === "exit" ? 96 : 60;
      const w = Math.min(W - 8, Math.round((h * s.w) / s.h));
      if (x + w + 4 > W) {
        x = 4;
        y += row + 6;
        row = 0;
      }
      if (s.kind === "exit") {
        g.fillStyle = "#0c8a4a";
        g.fillRect(x, y, w, h);
        g.fillStyle = "#f2fff6";
        g.font = `bold ${h * 0.62}px "Noto Sans JP","Yu Gothic","Hiragino Sans",sans-serif`;
      } else if (s.kind === "chalk") {
        g.fillStyle = "#17302a";
        g.fillRect(x, y, w, h);
        g.fillStyle = "rgba(226,226,214,.8)";
        g.font = `${h * 0.62}px "Yuji Boku","Yu Mincho","Hiragino Mincho ProN",serif`;
      } else {
        g.fillStyle = "#d9d3bf";
        g.fillRect(x, y, w, h);
        g.fillStyle = "rgba(90,60,30,.25)";
        for (let i = 0; i < 12; i++) g.fillRect(x + Math.random() * w, y + Math.random() * h, 2 + Math.random() * 16, 1 + Math.random() * 3);
        g.fillStyle = "#1d1a16";
        g.font = `bold ${h * 0.56}px "Noto Serif JP","Yu Mincho","Hiragino Mincho ProN",serif`;
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(s.text, x + w / 2, y + h * 0.53, w - 10);
      seen.set(key, [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H]);
      x += w + 6;
      row = Math.max(row, h);
    }
    s.uv = seen.get(key);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
