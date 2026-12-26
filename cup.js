/* The app's own cup, for the web.
   A port of Crema's shader (Crema/Look/CremaSurface.metal) and of the way a
   logged shot becomes a picture (Crema/Shared/CremaLook.swift). Keep them in
   step: the page says it is the same drawing. It shows what was logged,
   never a measurement. */
(() => {
  const FRAG = `#version 300 es
precision highp float; precision highp int;
out vec4 result;
uniform vec2 size;
uniform vec4 look, seed, motion, light;   // as in the Metal struct
uniform vec3 cLight, cMid, cDark, cCoffee;
uniform vec2 milk;
uniform float swirl;

uvec2 pcg(uvec2 v){
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  return v ^ (v >> 16u);
}
vec2 hash2(ivec2 p, uint salt){ return vec2(pcg(uvec2(p) + uvec2(salt, salt * 7919u))) * (1.0 / 4294967296.0); }
float noise(vec2 p, uint salt){
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 c = ivec2(i);
  float a = dot(hash2(c, salt) * 2.0 - 1.0, f);
  float b = dot(hash2(c + ivec2(1, 0), salt) * 2.0 - 1.0, f - vec2(1, 0));
  float d = dot(hash2(c + ivec2(0, 1), salt) * 2.0 - 1.0, f - vec2(0, 1));
  float e = dot(hash2(c + ivec2(1, 1), salt) * 2.0 - 1.0, f - vec2(1, 1));
  return mix(mix(a, b, u.x), mix(d, e, u.x), u.y);
}
float fbm(vec2 p, int octaves, uint salt){
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < octaves; i++) {
    sum += amp * noise(p, salt + uint(i));
    p = vec2(1.6 * p.x + 1.2 * p.y, -1.2 * p.x + 1.6 * p.y);
    amp *= 0.5;
  }
  return sum;
}
vec3 bubbles(vec2 p, float scale, float chance, float px, vec2 lightDir, uint salt){
  vec2 g = p * scale; ivec2 base = ivec2(floor(g));
  vec3 res = vec3(0); float soft = px * scale;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = base + ivec2(x, y);
    vec2 a = hash2(c, salt), b = hash2(c, salt + 101u);
    if (b.x > chance) continue;
    float radius = mix(0.10, 0.40, b.y * b.y);
    vec2 d = g - (vec2(c) + 0.5 + (a - 0.5) * 0.7);
    float r = length(d) / radius;
    if (r > 1.6) continue;
    float s = soft / radius;
    float inside = 1.0 - smoothstep(1.0 - s, 1.0 + s, r);
    float ring = smoothstep(0.55, 0.95, r) * (1.0 - smoothstep(1.0, 1.25 + s, r));
    float glint = 1.0 - smoothstep(0.10, 0.30 + s, length(d / radius - lightDir * 0.45));
    res = max(res, vec3(ring, glint * inside, inside));
  }
  return res;
}
float heart(vec2 p, float m){ p.y -= m * 0.62 * sqrt(abs(p.x) + 0.002); return length(p) - 1.0; }
float latteArt(vec2 p, float g, int kind){
  const float e = 0.022;
  if (kind == 0) {
    float R = 0.60 * smoothstep(0.0, 0.7, g), m = smoothstep(0.66, 1.0, g);
    if (R < 0.01) return 0.0;
    float d = heart((p - vec2(0, -0.06 - 0.06 * m)) / R, m) * R;
    float v = 1.0 - smoothstep(-e, e, d);
    for (int i = 0; i < 2; i++) {
      float c = -0.085 - 0.075 * float(i);
      v *= 1.0 - 0.75 * (1.0 - smoothstep(0.008, 0.022, abs(d - c))) * smoothstep(0.35, 0.6, g);
    }
    return v;
  }
  if (kind == 1) {
    float v = 0.0, pull = smoothstep(0.78, 1.0, g);
    for (int i = 0; i < 4; i++) {
      float f = float(i), grown = smoothstep(f * 0.18, f * 0.18 + 0.3, g);
      if (grown < 0.01) continue;
      float R = (0.50 - 0.085 * f) * grown, m = mix(0.28, 0.72, pull);
      vec2 q = p - vec2(0, -0.34 + 0.27 * f);
      v *= smoothstep(0.0, 0.03, heart(q / (R + 0.055), m) * (R + 0.055));
      v = max(v, 1.0 - smoothstep(-e, e, heart(q / R, m) * R));
    }
    return v;
  }
  float pull = smoothstep(0.72, 1.0, g), lay = g / 0.74, front = mix(1.2, -1.2, pull);
  float done = smoothstep(front - 0.15, front + 0.15, p.y), ax = abs(p.x);
  float ph = p.y - mix(-0.30 * ax * ax, 0.62 * pow(ax + 0.001, 0.8) - 0.10, done);
  float t = clamp((ph + 0.74) / 1.42, 0.0, 1.0), grown = smoothstep(t * 0.78, t * 0.78 + 0.22, lay);
  float width = 0.62 * sqrt(max(0.0, 1.0 - pow(abs((ph + 0.10) / 0.70), 2.0))) * grown * (0.86 + 0.14 * cos(ph * 36.0));
  float stripe = smoothstep(-0.30, 0.02, cos(ph * 36.0));
  float v = stripe * (1.0 - smoothstep(width - e, width + e, ax)) * smoothstep(0.03, 0.12, width);
  float top = 1.0 - smoothstep(-e, e, heart((p - vec2(0, 0.50)) / 0.17, 0.7 * pull) * 0.17);
  v = max(v, top * smoothstep(0.62, 0.74, g));
  float stem = (1.0 - smoothstep(0.008, 0.022, ax)) * done * step(-0.80, p.y) * step(p.y, 0.5) * pull;
  return max(v, stem);
}
vec4 cup(vec2 p){
  const float edge = 0.985, lip = 0.90, wall = 0.845;
  float px = max(light.w, 0.0005), r = length(p);
  if (r > edge + px * 1.5) return vec4(0);
  float film = look.x, even = look.y, bloom = clamp(motion.x, 0.0, 1.0);
  vec2 lightDir = normalize(vec2(-0.55, -0.83) + light.xy * 0.9);
  uint salt = uint(seed.w * 65535.0);
  vec2 shift = (seed.xy - 0.5) * 40.0;
  vec2 n = p / max(r, 1e-4);
  float facing = clamp(dot(n, lightDir), -1.0, 1.0);
  vec3 porcelain = mix(vec3(0.80, 0.75, 0.68), vec3(0.985, 0.97, 0.94), 0.62 + 0.38 * facing);
  vec3 inner = mix(vec3(0.62, 0.54, 0.45), vec3(0.93, 0.89, 0.83), 0.45 - 0.45 * facing);
  vec3 color = mix(inner, porcelain, smoothstep(lip - 0.012 - px, lip + px, r));
  if (r < wall) color = mix(vec3(0.90, 0.86, 0.79), inner, smoothstep(0.35, wall, r));
  float width = 0.011 + 0.55 * px;
  float line = 1.0 - smoothstep(width - px, width + px, abs(r - 0.938));
  vec3 copper = mix(vec3(0.50, 0.25, 0.12), vec3(0.95, 0.66, 0.42), pow(max(0.5 + 0.5 * facing, 0.0), 1.6));
  color = mix(color, copper, line * look.w);
  if (r < wall + px * 2.0) {
    vec2 at = p / wall, q = at; float qr = min(length(at), 1.0);
    float with_ = swirl * (1.12 - qr), cw = cos(with_), sw = sin(with_);
    vec2 qb = swirl == 0.0 ? q : vec2(cw * q.x - sw * q.y, sw * q.x + cw * q.y);
    float turn = (seed.z * 2.0 - 1.0) * 0.6 + sign(seed.z - 0.5) * (1.9 * (1.0 - qr) * (1.0 - qr) + 0.05 * motion.y * (1.3 - qr)) + with_;
    float cs = cos(turn), sn = sin(turn);
    vec2 s = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
    vec2 w1 = vec2(fbm(s * 1.5 + shift, 2, salt), fbm(s * 1.5 + shift + 5.2, 2, salt + 11u));
    vec2 w2 = vec2(fbm(s * 1.9 + 2.6 * w1 + shift + 1.7, 2, salt + 23u), fbm(s * 1.9 + 2.6 * w1 + shift + 9.2, 2, salt + 37u));
    float broad = fbm(s * 1.5 + 3.0 * w2 + shift, 3, salt + 41u);
    float vein = 1.0 - abs(fbm(s * 2.4 + 3.4 * w2 + shift + 3.1, 4, salt + 53u)) * 5.0;
    vein = clamp(vein, 0.0, 1.0); vein *= vein;
    float spread = mix(1.65, 0.85, even);
    float v = clamp(0.5 + broad * spread * 1.7, 0.0, 1.0);
    vec3 crema = v < 0.5 ? mix(cDark, cMid, v * 2.0) : mix(cMid, cLight, v * 2.0 - 1.0);
    crema = mix(crema, cDark, vein * mix(0.42, 0.55, film) * mix(0.75, 1.0, even));
    float fine = clamp(1.5 - px * 60.0, 0.0, 1.0);
    if (fine > 0.0) {
      float grain = noise(qb * 46.0 + shift, salt + 61u) + 0.6 * noise(qb * 92.0 + shift, salt + 67u);
      crema *= 1.0 + grain * fine * mix(0.10, 0.17, film);
    }
    float hole = fbm(s * 2.7 + 1.6 * w1 + shift + 7.7, 4, salt + 71u);
    float open = mix(0.17, 0.66, sqrt(even)) + 0.08 * (film - 0.5);
    float gap = smoothstep(open, open + 0.12, hole + 0.16);
    float thin = (1.0 - film) * (0.22 + 0.50 * (1.0 - smoothstep(-0.35, 0.1, broad)));
    float cover = (1.0 - gap * 0.90) * (1.0 - thin * 0.55);
    float reach = fbm(s * 2.2 + shift + 4.4, 3, salt + 83u);
    float grown = smoothstep(0.0, 0.13, bloom * 1.50 - 0.34 - 0.55 * qr + reach * 0.62);
    cover *= bloom >= 1.0 ? 1.0 : grown;
    vec3 coffee = cCoffee * (1.0 + 0.5 * broad) + vec3(0.10, 0.045, 0.015) * smoothstep(0.7, 1.0, qr);
    vec3 liquid = mix(coffee, crema, clamp(cover, 0.0, 1.0));
    vec2 f = s + 0.10 * w2; f = vec2(f.x * 0.8 + f.y * 0.6, (-f.x * 0.6 + f.y * 0.8) * 1.7);
    float speck = bubbles(f, 19.0, look.z * 0.42, px * 1.6 + 0.004, lightDir, salt + 97u).z;
    speck *= clamp(1.3 - px * 22.0, 0.0, 1.0) * smoothstep(-0.12, 0.12, reach);
    liquid = mix(liquid, cDark * 0.70, speck * 0.42 * cover);
    float wild = 1.0 - even;
    float byWall = smoothstep(0.45, 0.95, qr + 0.35 * reach);
    vec3 big = bubbles(qb + 0.03 * w1, 8.5, (0.03 + 0.42 * wild) * mix(0.35, 1.0, byWall), px / wall, lightDir, salt + 131u);
    vec3 small = bubbles(qb, 24.0, (0.05 + 0.55 * wild) * mix(0.3, 1.0, byWall), px / wall, lightDir, salt + 151u);
    vec3 b = max(big, small * vec3(0.75, 0.6, 0.75) * clamp(1.6 - px * 30.0, 0.0, 1.0));
    float mixed = smoothstep(0.0, 0.18, milk.x);
    if (milk.x > 0.0) b *= 1.0 - 0.85 * mixed;
    float seen = bloom >= 1.0 ? 1.0 : grown;
    liquid = mix(liquid, mix(liquid, cCoffee, 0.28), b.z * seen);
    liquid = mix(liquid, cDark * 0.55, b.x * 0.62 * seen);
    liquid += vec3(1.0, 0.93, 0.80) * b.y * 0.55 * seen;
    if (milk.x > 0.0) {
      liquid = mix(liquid, mix(cDark, cMid, 0.55) * (1.0 + 0.25 * broad), 0.72 * mixed);
      vec2 m = qb + w1 * (0.10 + 0.16 * wild) + w2 * 0.035;
      float white = latteArt(vec2(m.x, -m.y) * 1.02, milk.x, int(milk.y + 0.5));
      liquid = mix(liquid, vec3(0.972, 0.925, 0.85) * (1.0 + 0.05 * broad), white * 0.96);
    }
    if (motion.z > 0.0 && motion.z < 1.0) {
      float d = (qr - motion.z * 1.05) / 0.075;
      liquid += vec3(1.0, 0.86, 0.62) * exp(-d * d) * 0.26 * (1.0 - motion.z);
    }
    float shade = smoothstep(0.72, 1.0, qr);
    liquid *= 1.0 - shade * (0.30 + 0.24 * dot(n, lightDir));
    liquid = mix(liquid, cDark * 0.5, smoothstep(0.955, 1.0, qr) * 0.75);
    vec2 h = at - lightDir * 0.46;
    float sheen = exp(-dot(h, h) * 4.5) + 0.35 * exp(-dot(h, h) * 38.0);
    liquid += vec3(1.0, 0.95, 0.86) * sheen * mix(0.075, 0.13, 1.0 - film);
    float pool = bloom <= 0.0 ? -1.0 : (0.30 + 0.80 * smoothstep(0.0, 0.24, bloom)) * (1.0 + 0.16 * reach);
    float wet = bloom >= 1.0 ? 1.0 : 1.0 - smoothstep(pool - px * 2.0 - 0.01, pool + px * 2.0, qr);
    float inCup = 1.0 - smoothstep(wall - px, wall + px, r);
    color = mix(color, clamp(liquid, 0.0, 1.0), wet * inCup);
  }
  color *= 1.0 - 0.20 * smoothstep(edge - 0.035, edge, r);
  float alpha = 1.0 - smoothstep(edge - px, edge + px, r);
  return vec4(color * alpha, alpha);
}
void main(){
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  result = cup((at - size * 0.5) * 2.0 / min(size.x, size.y));
}`;
  const VERT = '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.0-1.0,0,1);}';

  /* ---- CremaLook: what was logged, as numbers ---- */
  const unit = (x) => Math.min(1, Math.max(0, x));
  const rgb = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const STOPS = [
    [0xF6E3B4, 0xE3C07A, 0xC39A52], [0xF0CE8C, 0xD5A050, 0xA66C2A], [0xE2AC64, 0xBC7631, 0x7B4218],
    [0xB5783D, 0x854A20, 0x4B240E], [0x80502C, 0x54290F, 0x2B1409]].map((s) => s.map(rgb));
  function uniformsOf(s) {
    // roast 0…1, balance and body −2…2, rating 1…10 or null, bloom 0…1
    const { roast = .25, balance = 0, body = 0, rating = null, bloom = 1, time = 0, ripple = 0, milk = 0, art = 0, rim } = s;
    const tone = unit(.36 + .24 * roast + .17 * balance), t = tone * 4, i = Math.min(Math.floor(t), 3), k = t - i;
    const pal = STOPS[i].map((c, j) => blend(c, STOPS[i + 1][j], k));
    return {
      look: [unit(.5 + .25 * body), rating == null ? .6 : unit((rating - 2) / 7.5), .2 + .6 * roast, rim ?? (rating == null ? 0 : 1)],
      seed: s.seed || [.31, .72, .18, .44], motion: [bloom, time, ripple, 0],
      cLight: pal[0], cMid: pal[1], cDark: pal[2], cCoffee: blend(rgb(0x5A3218), rgb(0x1C0C06), unit(tone * 1.25)), milk: [milk, art],
    };
  }

  /* ---- One cup on one canvas. draw(shot) draws once; nothing runs on its own. ---- */
  class CremaCup {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
      if (!gl) throw new Error('no webgl2');
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.prog = null; });
      canvas.addEventListener('webglcontextrestored', () => { this.build(); if (this.last) this.draw(this.last); });
      this.build();
    }
    build() {
      const gl = this.gl, prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('cup shader: ' + gl.getAttachedShaders(prog).map((s) => gl.getShaderInfoLog(s)).join(' '));
      this.at = {}; for (const n of ['size', 'look', 'seed', 'motion', 'light', 'cLight', 'cMid', 'cDark', 'cCoffee', 'milk', 'swirl']) this.at[n] = gl.getUniformLocation(prog, n);
      this.prog = prog;
    }
    draw(shot) {
      this.last = shot;
      const { gl, at, canvas } = this; if (!this.prog) return;
      const box = canvas.clientWidth, side = Math.round(Math.min(1100, box * Math.min(2, devicePixelRatio || 1)));
      if (!side) return;
      if (canvas.width !== side) canvas.width = canvas.height = side;
      const u = uniformsOf(shot);
      gl.viewport(0, 0, side, side); gl.useProgram(this.prog);
      gl.uniform2f(at.size, side, side);
      for (const n of ['look', 'seed', 'motion']) gl.uniform4fv(at[n], u[n]);
      for (const n of ['cLight', 'cMid', 'cDark', 'cCoffee']) gl.uniform3fv(at[n], u[n]);
      gl.uniform4f(at.light, ...(shot.light || [0, 0]), 0, 2 / side);
      gl.uniform2fv(at.milk, u.milk); gl.uniform1f(at.swirl, shot.swirl || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  window.CremaCup = CremaCup;
})();
