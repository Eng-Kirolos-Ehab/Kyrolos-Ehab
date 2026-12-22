// Living fire: the flames painted in the room photo are set in motion on a small WebGL canvas over the fireplace.
export const HEARTH = { 1: [505, 585, 635, 765], 2: [55, 560, 180, 730], 3: [150, 530, 300, 675], 4: [470, 525, 665, 705] };   // photo pixels

const VS = 'attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const FS = `precision mediump float; varying vec2 v; uniform sampler2D tex; uniform float t;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p){ return n(p) * .55 + n(p * 2.1) * .3 + n(p * 4.3) * .15; }
float hot(vec3 c){ return smoothstep(.62, .95, c.r) * smoothstep(.32, .75, c.g); }
void main(){
  vec2 uv = v;                                             // v.y = 0 at the bottom
  // how much flame is here or just below (flames may stretch upward into the brick)
  float m = max(hot(texture2D(tex, uv).rgb), max(hot(texture2D(tex, uv - vec2(0., .05)).rgb), .7 * hot(texture2D(tex, uv - vec2(0., .11)).rgb)));
  float a = fbm(vec2(uv.x * 9., uv.y * 6. - t * 3.1)) - .5, b = fbm(vec2(uv.x * 14. + 7., uv.y * 11. - t * 5.2)) - .5;
  float rise = smoothstep(.12, .55, uv.y);
  vec2 d = vec2(a * .09 + b * .045, -abs(b) * .2 - a * .08) * m * (.35 + rise);
  vec3 c = texture2D(tex, uv + d).rgb;
  // extra tongues of flame rising from the logs
  float cx = uv.x - .5 + (fbm(vec2(uv.y * 4. - t * 1.7, t * .4)) - .5) * .16;
  float body = (1. - smoothstep(.0, .26, abs(cx) + (uv.y - .2) * .34)) * smoothstep(.16, .3, uv.y);
  float tongue = smoothstep(.46, .82, fbm(vec2(uv.x * 11., uv.y * 5. - t * 3.8))) * body * (.25 + .75 * m);
  c += vec3(1., .52, .12) * tongue * .75;
  c *= 1. + m * (fbm(vec2(t * 6., 1.)) - .5) * .5 + (n(vec2(t * 9., 4.)) - .5) * .07;
  // sparks
  for (int i = 0; i < 9; i++) {
    float s = float(i), k = fract(t * (.28 + h(vec2(s, 1.)) * .35) + h(vec2(s, 2.)));
    vec2 q = vec2(.5 + (h(vec2(s, 3.)) - .5) * .42 + sin(k * 7. + s) * .05 * k, .24 + k * .68);
    c += vec3(1., .62, .2) * smoothstep(.014, .0, length((uv - q) * vec2(1., .8))) * (1. - k);
  }
  vec2 e = min(uv, 1. - uv);
  float alpha = smoothstep(0., .14, e.x) * smoothstep(0., .12, e.y);
  gl_FragColor = vec4(c * alpha, alpha);
}`;

export function createFire(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return { load() { }, frame() { } };
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(), time = gl.getUniformLocation(prog, 't');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  let ready = false, last = 0;
  return {
    load(img, room) {
      const [x0, y0, x1, y1] = HEARTH[room], c = document.createElement('canvas');
      c.width = canvas.width = x1 - x0; c.height = canvas.height = y1 - y0;
      c.getContext('2d').drawImage(img, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.viewport(0, 0, canvas.width, canvas.height);
      ready = true; last = 0;
    },
    frame(seconds) {
      if (!ready || seconds - last < 1 / 32) return;
      last = seconds; gl.uniform1f(time, seconds % 600); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
