// 灯し鬼：小さな絵（自作・線だけ）
const P = {
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5.9 1.2.9 2V16h5.4v-.2c0-.8.3-1.5.9-2A6 6 0 0 0 12 3z"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 1 5-3.4l-2.6 2.6.4 2 2 .4 2.6-2.6a4 4 0 0 1-5.3 4.6L8 18.7a2 2 0 1 1-2.8-2.8l8.6-8.6"/>',
  run: '<circle cx="14.5" cy="4.5" r="1.8"/><path d="M7 11l3.5-3 3.5 1 2 3 3 .5M12.5 9.5L11 14l3 2.5V21M11 14l-2.5 3H4.5"/>',
  skull: '<path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z"/><circle cx="9" cy="11.5" r="1.6"/><circle cx="15" cy="11.5" r="1.6"/><path d="M10.5 20v-2M13.5 20v-2"/>',
  exit: '<path d="M13 4h6v16h-6M4 12h10M10.5 8.5L14 12l-3.5 3.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  quiet: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9l5 6M21 9l-5 6"/>',
  legs: '<path d="M13 3l-2 8 4 3v7M11 11l-4 4-3 5M15 14l5-1"/>',
  dark: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z"/>',
  rage: '<path d="M12 3c1 4 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.6 1 2.3 1.8 2.5C10 8.500 10.500 5.500 12 3z"/>',
  ear: '<path d="M7 10a5.500 5.500 0 0 1 11 0c0 3.500-3.500 4-3.500 7a3 3 0 0 1-5.500 1.500M10 10.500a2.500 2.500 0 0 1 5 0c0 1.500-2 1.800-2 3.500"/>',
  arm: '<path d="M3 17c4 0 6-2 8-5l6-6M17 6l-1-3M17 6l3-2M17 6l3.500 1M17 6l1.500 3.500"/>',
  curse: '<path d="M12 3l2 4 4.500.5-3.300 3 1 4.500L12 12.800 7.800 15l1-4.500-3.300-3L10 7zM7 20h10"/>',
  blackout: '<path d="M13 2L5 13.500h5.500L9.500 22 19 9.500h-6zM3 3l18 18"/>',
  mist: '<path d="M4 8c3-2 5 2 8 0s5 2 8 0M4 13c3-2 5 2 8 0s5 2 8 0M4 18c3-2 5 2 8 0s5 2 8 0"/>',
  links: '<rect x="3" y="9" width="9" height="6" rx="3"/><rect x="12" y="9" width="9" height="6" rx="3"/><path d="M9.5 12h5"/>',
  light: '<path d="M4 9h7l5-3v12l-5-3H4zM19 8l2-1M19.500 12H22M19 16l2 1"/>',
  sneak: '<path d="M5 19c3 1 6 0 7-2l3-6 3 1M9 5c2 0 3 2 2.500 4L9 14M3 21h18"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
export function icon(name) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", "ic");
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = P[name] || ""; // この上の決まった線だけ（外の文字は入らない）
  return s;
}
