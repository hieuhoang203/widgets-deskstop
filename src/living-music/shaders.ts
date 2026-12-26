export const VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const SCENE_META = [
  { id: 1, name: 'Tinh vân', desc: 'Các lớp bụi xanh tím bao quanh lõi sao phát sáng' },
  { id: 2, name: 'Hệ Mặt Trời', desc: 'Bề mặt hành tinh, vệ tinh, vành đai và gió Mặt Trời' },
  { id: 3, name: 'Xoáy vũ trụ', desc: 'Các nhánh xoắn, dải bụi tối và vùng sáng ở tâm' },
  { id: 4, name: 'Gargantua', desc: 'Đĩa bồi tụ xanh và cam, trường sao bị bẻ cong và tám góc máy' },
  { id: 5, name: 'Siêu tốc', desc: 'Đường hầm với các vòng sáng chia đoạn theo dải tần' },
  { id: 6, name: 'Neon City', desc: 'Đèn đường và hai hàng cột phổ nhạc dọc trục đường' },
  { id: 7, name: 'Cực quang', desc: 'Dải sáng theo nhạc và mặt hồ phản chiếu' },
];

export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform int u_scene;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_bands[20];
uniform vec2 u_cam; // tilt, yaw for Gargantua

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

float getBand(float normIdx) {
  int idx = int(clamp(normIdx * 19.0, 0.0, 19.0));
  for (int i = 0; i < 20; i++) {
    if (i == idx) return u_bands[i];
  }
  return u_mid;
}

float starfield(vec2 uv, float density) {
  vec2 gv = floor(uv * density);
  vec2 lv = fract(uv * density) - 0.5;
  float h = hash(gv);
  if (h < 0.965) return 0.0;
  float d = length(lv);
  float twinkle = 0.55 + 0.45 * sin(u_time * 3.0 + h * 60.0);
  return smoothstep(0.18, 0.0, d) * twinkle;
}

// Scene 1: Nebula
vec3 sceneNebula(vec2 uv) {
  float t = u_time * 0.25;
  vec2 q = vec2(fbm(uv * 1.6 + t), fbm(uv * 1.6 - t * 0.8));
  float f = fbm(uv * 2.2 + q * (1.8 + u_bass * 0.7));
  float dist = length(uv);
  float core = exp(-dist * (2.6 - u_bass * 0.65));

  vec3 col = mix(vec3(0.03, 0.02, 0.10), vec3(0.16, 0.08, 0.42), f);
  col = mix(col, vec3(0.10, 0.72, 0.88), smoothstep(0.42, 0.82, f));
  col += vec3(0.85, 0.55, 1.0) * core * (1.2 + u_bass * 0.8);
  col += vec3(0.95, 0.98, 1.0) * exp(-dist * 9.0) * (1.4 + u_high);
  col += vec3(1.0) * starfield(uv + t * 0.05, 42.0);
  return col;
}

// Scene 2: Solar System
vec3 sceneSolar(vec2 uv) {
  vec3 col = vec3(0.01, 0.02, 0.06);
  col += vec3(0.9, 0.95, 1.0) * starfield(uv, 55.0);

  // Sun glow on left
  vec2 sunPos = vec2(-0.85, 0.28);
  float sunD = length(uv - sunPos);
  col += vec3(1.0, 0.62, 0.22) * exp(-sunD * 3.0) * (1.1 + u_bass * 0.5);
  col += vec3(1.0, 0.92, 0.75) * smoothstep(0.14, 0.06, sunD);

  // Solar wind ribbons
  float wind = sin(uv.y * 12.0 + uv.x * 4.0 - u_time * 2.2) * 0.5 + 0.5;
  col += vec3(0.25, 0.72, 0.95) * wind * exp(-abs(uv.y - 0.1) * 4.0) * 0.16 * (0.6 + u_mid);

  // Ringed Planet in center
  vec2 p = uv - vec2(0.08, -0.02);
  float r = length(p);
  float planetR = 0.28;

  // Back ring
  vec2 rp = vec2(p.x * 0.95 + p.y * 0.3, -p.x * 0.3 + p.y * 0.95);
  float ringDist = length(vec2(rp.x, rp.y * 3.4));
  float ringMask = smoothstep(0.38, 0.42, ringDist) * smoothstep(0.68, 0.62, ringDist);
  float ringStripes = 0.6 + 0.4 * sin(ringDist * 75.0 + u_mid * 6.0);
  vec3 ringCol = mix(vec3(0.35, 0.75, 0.95), vec3(0.95, 0.72, 0.45), ringStripes);

  if (rp.y > 0.0) {
    col = mix(col, ringCol, ringMask * 0.75);
  }

  if (r < planetR) {
    float z = sqrt(max(0.0, planetR * planetR - r * r));
    vec3 n = normalize(vec3(p, z));
    vec3 lightDir = normalize(vec3(sunPos - vec2(0.08, -0.02), 0.55));
    float diff = max(dot(n, lightDir), 0.05);
    float band = fbm(vec2(p.x * 4.0 + u_time * 0.12, p.y * 10.0));
    vec3 surf = mix(vec3(0.12, 0.45, 0.72), vec3(0.92, 0.68, 0.48), band);
    float rim = pow(1.0 - max(n.z, 0.0), 3.0);
    col = surf * diff + vec3(0.4, 0.85, 1.0) * rim * (0.7 + u_high * 0.5);
  } else {
    // Atmosphere halo
    col += vec3(0.28, 0.78, 1.0) * exp(-abs(r - planetR) * 18.0) * 0.5;
  }

  // Front ring
  if (rp.y <= 0.0) {
    col = mix(col, ringCol, ringMask * 0.88);
  }

  // Orbiting Moon
  vec2 moonPos = vec2(0.08 + cos(u_time * 0.7) * 0.58, -0.02 + sin(u_time * 0.7) * 0.22);
  float md = length(uv - moonPos);
  if (md < 0.045) {
    col = vec3(0.85, 0.88, 0.95);
  }
  return col;
}

// Scene 3: Cosmic Spiral Galaxy
vec3 sceneSpiral(vec2 uv) {
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  float twist = a + 4.8 * log(r + 0.08) - u_time * 0.45;
  float arms = pow(0.5 + 0.5 * cos(twist * 2.0), 2.5);
  float dust = fbm(vec2(r * 6.0, twist * 1.2));
  float glow = exp(-r * (2.2 - u_bass * 0.5)) * (0.65 + arms * 0.95);

  vec3 col = mix(vec3(0.02, 0.01, 0.06), vec3(0.22, 0.35, 0.88), glow * dust);
  col += vec3(0.92, 0.42, 0.78) * arms * exp(-r * 2.4) * (0.8 + u_mid * 0.7);
  col += vec3(1.0, 0.95, 0.85) * exp(-r * 7.5) * (1.5 + u_bass);
  col += vec3(1.0) * starfield(uv, 48.0);
  return col;
}

// Scene 4: Gargantua Black Hole
vec3 sceneGargantua(vec2 uv) {
  // Apply camera tilt & yaw from keyboard arrows / [ ] / V
  float c = cos(u_cam.y);
  float s = sin(u_cam.y);
  vec2 p = mat2(c, -s, s, c) * uv;
  p.y += u_cam.x * 0.25;

  float r = length(p);
  // Gravitational lensing warp of background stars
  vec2 warped = p * (1.0 + 0.14 / (r * r + 0.05));
  vec3 col = vec3(0.01, 0.01, 0.03) + vec3(0.85, 0.92, 1.0) * starfield(warped, 52.0);

  // Accretion disk (horizontal glowing plane + lensed top/bottom halo)
  float diskAngle = atan(p.y, p.x);
  float diskSwirl = fbm(vec2(r * 7.0 - u_time * 1.4, diskAngle * 2.0));
  float horizDisk = exp(-abs(p.y) * (18.0 - u_bass * 4.0)) * smoothstep(0.20, 0.32, r) * exp(-(r - 0.22) * 2.4);
  float lensedRing = exp(-abs(r - 0.27) * (22.0 - u_mid * 5.0)) * (0.6 + 0.4 * sin(diskAngle * 3.0 + u_time));

  vec3 orange = vec3(1.0, 0.56, 0.16);
  vec3 cyan = vec3(0.25, 0.75, 1.0);
  vec3 diskCol = mix(orange, cyan, smoothstep(0.35, 0.85, r + diskSwirl * 0.25));

  col += diskCol * (horizDisk * 2.2 + lensedRing * 1.35) * (0.85 + diskSwirl * 0.7 + u_bass * 0.55);

  // Photon sphere edge
  col += vec3(1.0, 0.92, 0.78) * exp(-abs(r - 0.215) * 60.0) * 1.3;

  // Event horizon shadow
  float shadow = smoothstep(0.205, 0.22, r);
  col *= shadow;
  return col;
}

// Scene 5: Hyperdrive Tunnel
vec3 sceneHyperdrive(vec2 uv) {
  float r = max(length(uv), 0.001);
  float a = atan(uv.y, uv.x);
  float z = 0.85 / r + u_time * (1.6 + u_bass * 1.2);
  float seg = floor(mod((a + 3.14159) / 6.28318 * 20.0, 20.0)) / 19.0;
  float band = getBand(seg);

  float rings = smoothstep(0.35, 0.92, sin(z * 5.0));
  float rays = smoothstep(0.55, 0.98, cos(a * 10.0 + u_time * 1.5));

  vec3 c1 = vec3(0.12, 0.92, 0.86);
  vec3 c2 = vec3(0.58, 0.32, 1.0);
  vec3 col = mix(c1, c2, 0.5 + 0.5 * sin(z * 0.6 + a));
  col *= (rings * 0.8 + rays * 0.6) * (0.4 + band * 1.6);
  col *= smoothstep(0.05, 0.42, r);
  col += vec3(0.85, 0.98, 1.0) * exp(-r * 6.0) * (0.9 + u_bass);
  return col;
}

// Scene 6: Neon City
vec3 sceneNeonCity(vec2 uv) {
  vec3 col = mix(vec3(0.06, 0.02, 0.16), vec3(0.26, 0.06, 0.34), smoothstep(-0.1, 0.65, uv.y));

  // Retro synthwave sun
  float sd = length(uv - vec2(0.0, 0.22));
  if (sd < 0.26) {
    float stripes = step(0.15, fract(uv.y * 28.0 - u_time * 0.4));
    vec3 sunCol = mix(vec3(1.0, 0.22, 0.55), vec3(1.0, 0.82, 0.25), (uv.y + 0.04) * 3.0);
    col = mix(col, sunCol, uv.y > 0.18 ? 1.0 : stripes);
  }

  // Spectrum towers along both sides of the highway
  if (uv.y > -0.05 && uv.y < 0.55) {
    float side = abs(uv.x);
    if (side > 0.14) {
      float idx = clamp((side - 0.14) / 0.85, 0.0, 1.0);
      float barH = 0.05 + getBand(idx) * 0.42;
      float colCell = fract(side * 16.0);
      if (colCell > 0.18 && colCell < 0.82 && uv.y < barH) {
        vec3 barCol = mix(vec3(0.08, 0.92, 0.95), vec3(1.0, 0.22, 0.72), uv.y / max(barH, 0.01));
        col = mix(col, barCol, 0.88);
      }
    }
  }

  // Perspective neon road grid below horizon
  if (uv.y <= -0.02) {
    float depth = -0.18 / (uv.y - 0.005);
    float gx = abs(fract(uv.x * depth * 0.55 + 0.5) - 0.5);
    float gz = abs(fract(depth * 0.7 - u_time * (2.5 + u_bass * 2.0)) - 0.5);
    float grid = smoothstep(0.05, 0.01, min(gx, gz));
    float roadMask = smoothstep(0.28, 0.12, abs(uv.x * depth * 0.22));
    vec3 roadCol = mix(vec3(0.04, 0.02, 0.10), vec3(0.12, 0.88, 1.0), grid);
    roadCol += vec3(1.0, 0.25, 0.72) * roadMask * 0.25;
    col = mix(roadCol, vec3(0.28, 0.08, 0.36), exp(-depth * 0.18));
  }

  return col;
}

// Scene 7: Aurora Borealis + Lake Reflection
vec3 sceneAurora(vec2 uv) {
  bool isWater = uv.y < -0.18;
  vec2 p = uv;
  if (isWater) {
    p.y = -0.36 - uv.y;
    p.x += sin(uv.y * 70.0 + u_time * 3.5) * 0.012;
  }

  // Deep arctic night sky
  vec3 col = mix(vec3(0.02, 0.14, 0.18), vec3(0.01, 0.04, 0.12), smoothstep(-0.2, 0.8, p.y));
  col += vec3(0.95, 0.98, 1.0) * starfield(p, 48.0) * smoothstep(-0.1, 0.4, p.y);

  // Flowing music-reactive aurora curtains
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float band = getBand(clamp((p.x + 1.0) * 0.5, 0.0, 1.0));
    float wave = sin(p.x * (2.4 + fi * 0.8) + u_time * (0.5 + fi * 0.18) + fi * 2.1) * 0.16;
    float curtainY = p.y - (0.14 + fi * 0.14 + wave);
    float curtain = exp(-abs(curtainY) * (6.5 - band * 2.5)) * smoothstep(-0.18, 0.08, p.y);
    float shimmer = 0.65 + 0.35 * fbm(vec2(p.x * 6.0 + u_time * 0.4, p.y * 3.0));
    vec3 aCol = i == 0
      ? vec3(0.15, 0.96, 0.72)
      : i == 1
      ? vec3(0.22, 0.75, 1.0)
      : vec3(0.68, 0.38, 1.0);
    col += aCol * curtain * shimmer * (0.55 + band * 0.95 + u_bass * 0.35);
  }

  // Mountain horizon silhouette
  float ridge = -0.18 + 0.08 * fbm(vec2(uv.x * 3.2 + 1.4, 2.0));
  if (!isWater && uv.y < ridge) {
    col = vec3(0.01, 0.04, 0.06);
  }
  if (isWater) {
    col *= 0.68;
    col += vec3(0.06, 0.22, 0.24) * smoothstep(-0.18, -0.6, uv.y) * 0.3;
  }
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec3 col = vec3(0.0);

  if (u_scene == 1) col = sceneNebula(uv);
  else if (u_scene == 2) col = sceneSolar(uv);
  else if (u_scene == 3) col = sceneSpiral(uv);
  else if (u_scene == 4) col = sceneGargantua(uv);
  else if (u_scene == 5) col = sceneHyperdrive(uv);
  else if (u_scene == 6) col = sceneNeonCity(uv);
  else col = sceneAurora(uv);

  // Subtle filmic tone mapping & vignette
  col = col / (1.0 + col * 0.45);
  float vig = 1.0 - dot(uv * 0.48, uv * 0.48);
  col *= clamp(vig, 0.55, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;
