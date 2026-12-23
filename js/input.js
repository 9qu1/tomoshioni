// 灯し鬼：操作（パソコン: WASD・矢印＋マウス／スマホ: 左のスティック・右半分をなぞって見回す・ボタン）
import { $, h } from "./dom.js?v=4ea60ee";

export function createInput(canvas, { onKey, onLockChange }) {
  const keys = new Set();
  const st = { x: 0, z: 0, yaw: 0, pitch: 0, sneak: false, touch: matchMedia("(pointer: coarse)").matches, lock: null }; // lock: { yaw, r } 修理中に向ける範囲
  let enabled = false;
  let sens = 1;
  let stick = null; // { id, x0, y0, x, y }
  let look = null; // { id, x, y }
  let drag = null;
  const LOOK = 0.0022;

  const locked = () => document.pointerLockElement === canvas;
  function lock() {
    if (st.touch || locked()) return;
    try {
      const p = canvas.requestPointerLock();
      p?.catch?.(() => {});
    } catch {}
  }
  function turn(dx, dy, k) {
    st.yaw -= dx * LOOK * sens * k;
    st.pitch = Math.max(-1.35, Math.min(1.35, st.pitch - dy * LOOK * sens * k));
    if (st.lock) {
      let d = (st.yaw - st.lock.yaw) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      // 範囲の外から始まったときは、広がるほうへだけ止める（内側へは play.js がなめらかに寄せる）
      const was = d + dx * LOOK * sens * k;
      const lim = Math.max(st.lock.r, Math.min(Math.abs(was), Math.PI));
      st.yaw = st.lock.yaw + Math.max(-lim, Math.min(lim, d));
      st.pitch = Math.max(-0.5, Math.min(0.4, st.pitch));
    }
  }

  addEventListener("keydown", e => {
    if (!enabled || e.target instanceof HTMLInputElement) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(e.code)) e.preventDefault();
    // Ctrl・Alt・⌘ といっしょのときは、技やライトにしない（Ctrl＋F でライトが切りかわらない・2026-12-23）
    if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) onKey(e.code);
    keys.add(e.code);
  });
  addEventListener("keyup", e => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());

  canvas.addEventListener("mousedown", e => {
    if (!enabled || st.touch) return;
    if (locked()) {
      if (e.button === 0) onKey("Act"); // 鬼の技
      return;
    }
    drag = { x: e.clientX, y: e.clientY };
    lock();
  });
  addEventListener("mouseup", () => (drag = null));
  addEventListener("mousemove", e => {
    if (!enabled) return;
    if (locked()) {
      // まれに大きくとぶ値が来る
      if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) turn(e.movementX, e.movementY, 1);
    } else if (drag) {
      turn(e.clientX - drag.x, e.clientY - drag.y, 1.4);
      drag = { x: e.clientX, y: e.clientY };
    }
  });
  document.addEventListener("pointerlockchange", () => onLockChange(locked()));

  // ── 指 ──
  const ring = $("#stick");
  const nub = $("#stick i");
  const R = 52;
  canvas.addEventListener("touchstart", e => {
    if (!enabled) return;
    e.preventDefault();
    if (!st.touch) {
      st.touch = true;
      document.body.classList.add("touch");
    }
    for (const t of e.changedTouches) {
      if (!stick && t.clientX < innerWidth * 0.45) {
        stick = { id: t.identifier, x0: t.clientX, y0: t.clientY, x: 0, y: 0 };
        ring.style.left = t.clientX + "px";
        ring.style.top = t.clientY + "px";
        ring.classList.add("on");
        nub.style.transform = "";
      } else if (!look) look = { id: t.identifier, x: t.clientX, y: t.clientY };
    }
  }, { passive: false });
  addEventListener("touchmove", e => {
    if (!enabled) return;
    for (const t of e.changedTouches) {
      if (stick && t.identifier === stick.id) {
        let dx = t.clientX - stick.x0, dy = t.clientY - stick.y0;
        const d = Math.hypot(dx, dy);
        if (d > R) {
          dx *= R / d;
          dy *= R / d;
        }
        stick.x = dx / R;
        stick.y = dy / R;
        nub.style.transform = `translate(${dx}px, ${dy}px)`;
      } else if (look && t.identifier === look.id) {
        turn(t.clientX - look.x, t.clientY - look.y, 2.6);
        look.x = t.clientX;
        look.y = t.clientY;
      }
    }
  }, { passive: true });
  const end = e => {
    for (const t of e.changedTouches) {
      if (stick && t.identifier === stick.id) {
        stick = null;
        ring.classList.remove("on");
      }
      if (look && t.identifier === look.id) look = null;
    }
  };
  addEventListener("touchend", end);
  addEventListener("touchcancel", end);
  // 画面のボタン（押した瞬間に効く）
  for (const b of document.querySelectorAll("#touch-btns [data-key]")) {
    b.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (enabled) onKey(b.dataset.key);
    });
  }
  document.body.classList.toggle("touch", st.touch);

  return {
    st,
    lock,
    locked,
    unlock() {
      if (locked()) document.exitPointerLock();
    },
    get enabled() {
      return enabled;
    },
    setSens(v) {
      sens = v;
    },
    enable(v) {
      enabled = v;
      keys.clear();
      stick = look = drag = null;
      ring.classList.remove("on");
    },
    /** 進む向き（カメラから見て x=右 z=手前）。長さは1まで */
    move() {
      let x = 0, z = 0;
      if (keys.has("KeyW") || keys.has("ArrowUp")) z -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) z += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
      if (stick && Math.hypot(stick.x, stick.y) > 0.2) {
        x += stick.x;
        z += stick.y;
      }
      const d = Math.hypot(x, z);
      if (d > 1 || (d > 0 && d > 0.75)) {
        x /= d;
        z /= d;
      }
      return [x, z];
    },
    shift: () => keys.has("ShiftLeft") || keys.has("ShiftRight") || keys.has("ControlLeft"),
  };
}
