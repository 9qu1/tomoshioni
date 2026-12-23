// 灯し鬼：暗闇の描き方（明かり10個＋出口2つ＋懐中電灯5本＋月あかり）
//   明かりの「見える・見えない」は bake.js が塗った表から読む。懐中電灯の影は、壁までの距離の表をたどって出す
import * as THREE from "./three.js?v=93d102f";
import { SDF_MAX } from "./bake.js?v=93d102f";

export const N_LIGHT = 12;
export const N_FLASH = 4;

/** 全部の材料で共有する値（この { value } をそのまま使い回す） */
export function makeShared() {
  const v3 = n => Array.from({ length: n }, () => new THREE.Vector3());
  return {
    uSize: { value: new THREE.Vector2(1, 1) },
    tA: { value: null },
    tB: { value: null },
    tC: { value: null },
    tD: { value: null },
    uLPos: { value: v3(N_LIGHT) },
    uLCol: { value: v3(N_LIGHT) },
    uLR: { value: 12 },
    uFPos: { value: v3(N_FLASH) },
    uFDir: { value: v3(N_FLASH) },
    uFPow: { value: new Array(N_FLASH).fill(0) },
    uFRange: { value: 17 },
    uFCone: { value: new THREE.Vector2(0.83, 0.965) },
    uAmb: { value: new THREE.Vector3(0.01, 0.012, 0.016) },
    uMoon: { value: new THREE.Vector3(0.05, 0.07, 0.1) },
    uEye: { value: new THREE.Vector4(0, 0, 0, 10) }, // 鬼の目（色・届く距離）
    uCam: { value: new THREE.Vector3() },
    uTime: { value: 0 },
  };
}

const LIGHT = /* glsl */ `
precision highp float;
precision highp sampler2D;
#define NL ${N_LIGHT}
#define NF ${N_FLASH}
uniform vec2 uSize;
uniform sampler2D tA, tB, tC, tD;
uniform vec3 uLPos[NL];
uniform vec3 uLCol[NL];
uniform float uLR;
uniform vec3 uFPos[NF];
uniform vec3 uFDir[NF];
uniform float uFPow[NF];
uniform float uFRange;
uniform vec2 uFCone;
uniform vec3 uAmb, uMoon, uCam;
uniform vec4 uEye;
uniform float uTime;

float flashShadow(vec2 p, vec2 l) {
  vec2 d = l - p;
  float len = length(d);
  d /= max(len, 0.001);
  float t = 0.16, s = 1.0;
  for (int i = 0; i < 14; i++) {
    if (t > len - 0.25) break;
    float h = texture(tD, (p + d * t) / uSize).b * ${SDF_MAX.toFixed(1)};
    s = min(s, 0.15 + h * 9.0);
    if (h < 0.02) return 0.0;
    t += max(0.07, h);
  }
  return clamp(s, 0.0, 1.0);
}

vec3 lightAt(vec3 P, vec3 N, vec3 V, float gloss, float ao) {
  vec2 q = P.xz + N.xz * 0.2;
  vec2 uv = q / uSize;
  float vis[NL];
  vec4 a = texture(tA, uv), b = texture(tB, uv), c = texture(tC, uv), d = texture(tD, uv);
  vis[0] = a.r; vis[1] = a.g; vis[2] = a.b; vis[3] = a.a;
  vis[4] = b.r; vis[5] = b.g; vis[6] = b.b; vis[7] = b.a;
  vis[8] = c.r; vis[9] = c.g; vis[10] = c.b; vis[11] = c.a;
  float up = N.y * 0.5 + 0.5;
  vec3 sum = uAmb * ao * (0.55 + 0.45 * up) + uMoon * d.r * (0.25 + 0.75 * max(N.y, 0.0)) * ao;
  for (int i = 0; i < NL; i++) {
    float v = vis[i];
    if (v < 0.004 || dot(uLCol[i], vec3(1.0)) < 0.002) continue;
    vec3 L = uLPos[i] - P;
    float r = length(L);
    L /= r;
    float at = v / (1.0 + r * r * 0.085) * smoothstep(uLR, uLR * 0.3, r);
    float nl = max(dot(N, L), 0.0);
    float sp = gloss > 0.0 ? pow(max(dot(N, normalize(L + V)), 0.0), 42.0) * gloss : 0.0;
    sum += uLCol[i] * at * (nl * 0.75 + 0.36 * ao + sp);
  }
  for (int i = 0; i < NF; i++) {
    if (uFPow[i] < 0.01) continue;
    vec3 L = uFPos[i] - P;
    float r = length(L);
    if (r > uFRange) continue;
    L /= max(r, 0.001);
    float k = dot(-L, uFDir[i]);
    float cone = smoothstep(uFCone.x, uFCone.y, k) * 0.8 + smoothstep(uFCone.y - 0.01, 0.998, k) * 0.45 + smoothstep(0.45, uFCone.x + 0.04, k) * 0.05;
    if (cone < 0.002) continue;
    // レンズのむら
    cone *= 0.96 + 0.04 * sin(k * 190.0);
    float at = cone / (1.0 + r * r * 0.045) * smoothstep(uFRange, uFRange * 0.25, r);
    float sh = i == 0 ? 1.0 : flashShadow(P.xz + N.xz * 0.12, uFPos[i].xz);
    float nl = max(dot(N, L), 0.0);
    float sp = gloss > 0.0 ? pow(max(dot(N, normalize(L + V)), 0.0), 60.0) * gloss * 1.6 : 0.0;
    sum += vec3(1.0, 0.94, 0.82) * uFPow[i] * at * sh * (nl * 0.92 + 0.06 + sp);
  }
  if (uEye.x + uEye.y + uEye.z > 0.0) {
    vec3 L = uCam - P;
    float r = length(L);
    sum += uEye.rgb * smoothstep(uEye.w, 0.0, r) * (0.35 + 0.65 * max(dot(N, L / max(r, 0.001)), 0.0));
  }
  return sum;
}
`;

const VERT = /* glsl */ `
invariant gl_Position;
attribute vec3 color;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vC;
varying float vE;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = mat3(modelMatrix) * normal;
  vUv = uv;
  // 色の緑に 2 を足したものは「自分で光る」（明るさは uGlow）
  vE = step(1.5, color.g);
  vC = vec3(color.r, color.g - vE * 2.0, color.b);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
${LIGHT}
uniform sampler2D map;
uniform float uBump, uGloss, uGlow;
uniform vec3 uTint;
uniform float uAlpha;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vC;
varying float vE;
void main() {
  // 透明の鬼: 画素をまばらに間引いて、ゆらぎのように見せる
  if (uAlpha < 0.995) {
    vec2 q = floor(gl_FragCoord.xy);
    float n = fract(sin(dot(q + floor(uTime * 24.0) * 7.31, vec2(12.9898, 78.233))) * 43758.5453);
    float w = 0.75 + 0.25 * sin(vW.y * 14.0 + uTime * 5.0);
    if (n > uAlpha * w) discard;
  }
  vec3 t = texture(map, vUv).rgb;
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  float lum = dot(t, vec3(0.333));
  if (uBump > 0.0) {
    // 絵の明るさを高さとみなして、でこぼこを付ける
    vec3 dpx = dFdx(vW), dpy = dFdy(vW);
    // 画素2つ組の差だとモザイクになるので、となりの絵を読み直して差を取る
    float hx = dot(texture(map, vUv + dFdx(vUv)).rgb, vec3(0.333)) - lum;
    float hy = dot(texture(map, vUv + dFdy(vUv)).rgb, vec3(0.333)) - lum;
    vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
    float det = dot(dpx, r1);
    vec3 g = sign(det) * (hx * r1 + hy * r2);
    float far = 1.0 / (1.0 + length(uCam - vW) * 0.25);
    N = normalize(abs(det) * N - g * uBump * far);
  }
  vec3 alb = t * vC * uTint;
  float ao = 1.0;
  if (vN.y > 0.8 && vW.y < 0.05) ao = texture(tD, vW.xz / uSize).g;
  else ao = 0.55 + 0.45 * smoothstep(0.0, 0.7, vW.y);
  vec3 c = alb * lightAt(vW, N, V, uGloss * (0.35 + lum), ao) * mix(1.0, ao, 0.5);
  c = mix(c, vC * uGlow, vE);
  gl_FragColor = vec4(c, 1.0);
}
`;

export function makeMaterial(shared, { map, bump = 0.05, gloss = 0, glow = 1, tint = 0xffffff, side = THREE.FrontSide } = {}) {
  const c = Array.isArray(tint) ? { r: tint[0], g: tint[1], b: tint[2] } : new THREE.Color(tint);
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: map }, uBump: { value: bump }, uGloss: { value: gloss }, uGlow: { value: glow }, uTint: { value: new THREE.Vector3(c.r, c.g, c.b) }, uAlpha: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side,
  });
}

/** 先に奥行きだけ塗る（重い計算を、見えているところだけにするため） */
export function makeDepthMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: "invariant gl_Position; void main(){ vec4 w = modelMatrix * vec4(position,1.0); gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "void main(){ gl_FragColor = vec4(0.0); }",
    colorWrite: false,
  });
}

/** 光のにじみ・光のすじ（足し算で重ねる） */
export function makeGlowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Vector3(1, 1, 1) }, uPow: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        c.xy += position.xy * s;
        c.xyz *= 1.0 - min(0.3, 0.12 / max(0.2, -c.z)); // 壁や体にめりこまないよう、見る人のほうへ少し寄せる
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 uCol; uniform float uPow;
      varying vec2 vUv;
      void main() {
        float d = length(vUv);
        float g = pow(max(0.0, 1.0 - d), 2.6) + 0.5 * pow(max(0.0, 1.0 - d * 3.2), 2.0);
        gl_FragColor = vec4(uCol * uPow * g, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function makeBeamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uPow: { value: 1 } },
    vertexShader: `
      varying float vT; varying vec3 vN; varying vec3 vV;
      void main() {
        vT = uv.y;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        vV = -normalize(p.xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      precision highp float;
      uniform float uPow;
      varying float vT; varying vec3 vN; varying vec3 vV;
      void main() {
        float e = pow(abs(dot(normalize(vN), vV)), 1.6);
        gl_FragColor = vec4(vec3(1.0, 0.94, 0.82) * uPow * e * pow(vT, 2.2) * 0.16, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** 最後の仕上げ: 明るさの調整・ざらつき・四すみの暗さ・色ずれ・鬼が近いときの赤み */
export function makePost() {
  return new THREE.ShaderMaterial({
    uniforms: {
      tex: { value: null },
      uT: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uGrain: { value: 0.07 },
      uRed: { value: 0 },
      uHurt: { value: 0 },
      uTintOni: { value: 0 },
      uMist: { value: 0 },
      uExp: { value: 1 },
    },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      precision highp float;
      uniform sampler2D tex; uniform float uT, uGrain, uRed, uHurt, uTintOni, uExp, uMist; uniform vec2 uRes;
      varying vec2 vUv;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 tone(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        vec2 uv = vUv;
        if (uHurt > 0.0) uv.x += (hash(vec2(floor(vUv.y * 60.0), floor(uT * 30.0))) - 0.5) * 0.06 * uHurt;
        // 透明のあいだ: 世界が冷たくゆらぐ
        if (uMist > 0.0) uv += vec2(sin(vUv.y * 22.0 + uT * 2.2), cos(vUv.x * 17.0 + uT * 1.8)) * 0.0022 * uMist;
        vec2 ca = c * r2 * (0.012 + uRed * 0.02 + uHurt * 0.08);
        vec3 col = vec3(texture2D(tex, uv + ca).r, texture2D(tex, uv).g, texture2D(tex, uv - ca).b);
        col *= uExp;
        if (uTintOni > 0.0) {
          float l = dot(col, vec3(0.3, 0.59, 0.11));
          col = mix(col, vec3(l * 1.25, l * 0.62, l * 0.55), uTintOni);
        }
        // 色をくすませる（暗いところの赤・青がどぎつくならないように）
        col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 0.74);
        if (uMist > 0.0) {
          float l = dot(col, vec3(0.3, 0.59, 0.11));
          col = mix(col, vec3(l * 0.72, l * 0.92, l * 1.12) + vec3(0.004, 0.007, 0.01), uMist * 0.8);
        }
        col = tone(col * 1.15);
        col = pow(col, vec3(1.0 / 2.2));
        // ざらつき（暗いところほど目立つ）
        float n = hash(gl_FragCoord.xy + fract(uT * 7.13) * 917.0) - 0.5;
        float lum = dot(col, vec3(0.333));
        col += n * uGrain * (1.0 - lum * 0.6);
        col = max(col, 0.0);
        float vig = smoothstep(0.62, 0.12, r2 * 1.25);
        col *= mix(0.25, 1.0, vig);
        col = mix(col, vec3(0.32, 0.0, 0.0), clamp(uRed * smoothstep(0.1, 0.5, r2), 0.0, 0.8));
        gl_FragColor = vec4(col, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
}
