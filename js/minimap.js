// 灯し鬼：小さな地図（上が北で固定）。修理する人には仲間の場所・追われている人・修理中の明かりが全部出る
import { getMap } from "./shared/maps.js?v=93d102f";
import { COLORS, ONI_COLOR, F } from "./shared/rules.js?v=93d102f";

const FILL = { hall: "#2c343a", yard: "#1c2a22", porch: "#10161a" };

export function createMinimap(canvas) {
  const g = canvas.getContext("2d");
  let map = null;
  let base = null;
  let lampIdx = [];
  let big = false;
  let k = 4; // 1m の大きさ（画素）
  let dpr = 1;

  function layout() {
    if (!map) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    const box = canvas.getBoundingClientRect();
    const w = Math.max(60, box.width);
    k = (w * dpr) / map.W;
    canvas.width = Math.round(map.W * k);
    canvas.height = Math.round(map.H * k);
    base = document.createElement("canvas");
    base.width = canvas.width;
    base.height = canvas.height;
    const b = base.getContext("2d");
    for (const r of map.regions) {
      if (!r.i) continue;
      b.fillStyle = FILL[r.kind] || "#1b2126";
      for (const [x0, z0, x1, z1] of r.rects) b.fillRect(x0 * k, z0 * k, (x1 - x0) * k, (z1 - z0) * k);
    }
    b.strokeStyle = "#8a979f";
    b.lineWidth = Math.max(1, k * 0.28);
    b.beginPath();
    for (const s of map.segs) {
      if (s.e - s.s < 0.05) continue;
      if (s.axis === "v") {
        b.moveTo(s.line * k, s.s * k);
        b.lineTo(s.line * k, s.e * k);
      } else {
        b.moveTo(s.s * k, s.line * k);
        b.lineTo(s.e * k, s.line * k);
      }
    }
    b.stroke();
    if (big) {
      b.fillStyle = "rgba(220,230,235,.72)";
      b.textAlign = "center";
      b.textBaseline = "middle";
      for (const r of map.regions) {
        if (!r.i || r.kind === "hall" || r.kind === "porch") continue;
        const [x0, z0, x1, z1] = r.rect;
        const size = Math.min(13 * dpr, ((x1 - x0) * k * 0.92) / r.name.length);
        b.font = `${size}px "Zen Kaku Gothic New","Yu Gothic","Hiragino Sans",sans-serif`;
        b.fillText(r.name, ((x0 + x1) / 2) * k, ((z0 + z1) / 2) * k);
      }
    }
  }

  const arrow = (x, z, yaw, r, col) => {
    g.save();
    g.translate(x * k, z * k);
    g.rotate(-yaw);
    g.fillStyle = col;
    g.strokeStyle = "#000";
    g.lineWidth = dpr;
    g.beginPath();
    g.moveTo(0, -r * 1.5);
    g.lineTo(r, r);
    g.lineTo(0, r * 0.5);
    g.lineTo(-r, r);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  };
  const ring = (x, z, r, col, w = 2, from = 0, to = 1) => {
    g.strokeStyle = col;
    g.lineWidth = w * dpr;
    g.beginPath();
    g.arc(x * k, z * k, r, -Math.PI / 2 + from * 6.2832, -Math.PI / 2 + to * 6.2832);
    g.stroke();
  };

  return {
    setMap(id, lamps) {
      map = getMap(id);
      lampIdx = lamps;
      layout();
    },
    layout,
    toggle(v = !big) {
      big = v;
      canvas.parentElement.classList.toggle("big", big);
      layout();
      return big;
    },
    get big() {
      return big;
    },
    /** d: { oni, me:{x,z,yaw,color}, mates:[{x,z,yaw,color,flags}], lamps:[0〜101], work, open }（鬼には、人の場所も修理中の印も出さない） */
    draw(d) {
      if (!map || !base) return;
      const t = performance.now() / 1000;
      const u = Math.max(2.4 * dpr, k * (big ? 0.62 : 0.85));
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(base, 0, 0);
      // 出口
      for (const e of map.exits) {
        const on = d.open;
        g.fillStyle = on ? `rgba(70,255,150,${0.6 + 0.4 * Math.sin(t * 6)})` : "#4d6a5a";
        const w = e.w * k, th = Math.max(3 * dpr, k * 0.8);
        if (e.axis === "h") g.fillRect((e.c - e.w / 2) * k, e.line * k - th / 2, w, th);
        else g.fillRect(e.line * k - th / 2, (e.c - e.w / 2) * k, th, w);
        if (on) ring(e.x, e.z, u * (1.6 + (t % 1) * 2.4), `rgba(70,255,150,${0.8 - (t % 1) * 0.8})`, 2);
      }
      // 明かり
      lampIdx.forEach((li, i) => {
        const l = map.lamps[li];
        const p = d.lamps[i] || 0;
        const x = l.x + l.fx * 0.9, z = l.z + l.fz * 0.9;
        if (p > 100) {
          const gr = g.createRadialGradient(x * k, z * k, 0, x * k, z * k, u * 3.6);
          gr.addColorStop(0, d.black ? "rgba(120,110,80,.4)" : "rgba(255,225,140,.75)");
          gr.addColorStop(1, "rgba(255,225,140,0)");
          g.fillStyle = gr;
          g.fillRect(x * k - u * 4, z * k - u * 4, u * 8, u * 8);
          g.fillStyle = d.black ? "#8d8468" : "#ffe9ad";
          g.beginPath();
          g.arc(x * k, z * k, u * 0.95, 0, 7);
          g.fill();
          return;
        }
        const work = d.work & (1 << i);
        g.fillStyle = "#0b0e10";
        g.beginPath();
        g.arc(x * k, z * k, u * 0.95, 0, 7);
        g.fill();
        ring(x, z, u * 0.95, work ? "#ffb347" : "#aab39a", 1.4);
        if (!d.oni && p > 0) ring(x, z, u * 1.5, "#ffb347", 2, 0, p / 100);
        if (work) ring(x, z, u * (1.6 + (t * 1.4) % 1), `rgba(255,179,71,${0.9 - ((t * 1.4) % 1) * 0.9})`, 1.6);
      });
      for (const m of d.mates) {
        if (m.flags & (F.GONE | F.OUT)) continue;
        if (m.flags & F.CHASED) {
          const q = 0.5 + 0.5 * Math.sin(t * 12);
          g.fillStyle = `rgba(255,40,30,${0.25 + 0.35 * q})`;
          g.beginPath();
          g.arc(m.x * k, m.z * k, u * 2.6, 0, 7);
          g.fill();
          ring(m.x, m.z, u * 2.6, "#ff3b30", 2);
        }
        arrow(m.x, m.z, m.yaw, u * 1.15, m.color);
      }
      if (d.me) arrow(d.me.x, d.me.z, d.me.yaw, u * 1.5, d.oni ? ONI_COLOR : "#ffffff");
      if (d.me && !d.oni) ring(d.me.x, d.me.z, u * 2.1, COLORS[d.me.color] || "#fff", 1.6);
    },
  };
}
