'use strict';

let canvas = document.getElementById('gl');
const button = document.getElementById('reveal'),
  load = document.getElementById('loading');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let gl = null;
try {
  gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true
  });
} catch (e) {
  console.warn(e);
}
const VS = `attribute vec3 p;attribute vec3 n;attribute vec2 extra;uniform vec2 res;uniform float zoom,offset,angle,pitch,assembly,scan,reveal,time,ringSize;uniform vec2 mouse;uniform sampler2D portrait;varying mediump vec3 col;varying mediump float alpha;varying mediump float seed;
vec3 rot(vec3 a,float t){float c=cos(t),s=sin(t);return vec3(a.x*c+a.z*s,a.y,-a.x*s+a.z*c);}void main(){float r=extra.x,b=extra.y;seed=r;float y=.5-p.y;float head=smoothstep(-.40,-.12,p.y);float theta=angle*mix(.24,1.,head);vec3 q=rot(p-vec3(0.,-.17,0.),theta)+vec3(0.,-.17,0.);q.y+=pitch*q.z*head;vec3 nn=rot(n,theta);float band=1.-smoothstep(-.055,.055,y-reveal);if(reveal<=0.)band=0.;if(reveal>=1.15)band=1.;float flatten=smoothstep(0.,.75,band);q=mix(q,vec3(p.xy,0.),flatten);float a=r*6.2831853+time*.10;vec3 ring=vec3(cos(a),sin(a),0.)*ringSize;ring.xy+=vec2(sin(r*500.)*.007,cos(r*800.)*.007);float flight=smoothstep(r*.24, .76+r*.24,assembly);q=mix(ring,q,flight);vec2 xy=vec2(q.x*zoom*res.y/res.x,(q.y+offset)*zoom)*2.;gl_Position=vec4(xy,0.,1.);float front=nn.z;float key=max(dot(nn,normalize(vec3(-.6,.7,1.))),0.);float rim=pow(1.-abs(front),2.);float lamp=exp(-length(xy-mouse)*2.5)*.8*(.3+.7*max(front,0.));float sweep=exp(-pow((y-scan)/.038,2.))*1.5;float revlight=exp(-pow((y-reveal)/.033,2.))*.9;float detail=pow(clamp((b-.18)/.78,0.,1.),1.65);float lum=(.55+.55*key+.32*rim+lamp+sweep+revlight)*(.18+1.65*detail);vec3 red=vec3(1.,.13,.045)*min(lum*1.2,1.);vec2 uv=vec2(p.x/(16./9.)+.5,p.y+.5);vec4 pic=texture2D(portrait,uv);col=mix(red,pic.rgb*1.05,flatten);alpha=(.28+.65*b)*mix(.025,1.,smoothstep(-.15,.26,front))*(1.-smoothstep(.42,1.,band));alpha=mix(.14,alpha,flight);gl_PointSize=clamp((1.1+.75*r)*res.y/850.,1.15,3.1)*(1.+.15*sweep);}`;
const FS = `precision mediump float;varying mediump vec3 col;varying mediump float alpha;varying mediump float seed;void main(){float d=length(gl_PointCoord-.5)*2.;float core=1.-smoothstep(.55,.95,d);gl_FragColor=vec4(col,alpha*core);}`;
const QVS = `attribute vec2 xy;varying vec2 v;void main(){v=xy;gl_Position=vec4(xy,0.,1.);}`;
const QFS = `precision highp float;varying vec2 v;uniform vec2 res;uniform float zoom,offset,reveal;uniform sampler2D portrait;void main(){vec2 w=vec2(v.x*res.x/res.y,v.y)/(2.*zoom)-vec2(0.,offset);vec2 uv=vec2(w.x/(16./9.)+.5,w.y+.5);if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)discard;float y=1.-uv.y;float f=smoothstep(-.05,.11,reveal-y);vec2 cell=fract(gl_FragCoord.xy/max(4.,res.y/155.))-.5;float r=f*.78;float holes=1.-smoothstep(r-.065,r+.065,length(cell));vec4 c=texture2D(portrait,uv);float a=c.a*holes;if(reveal>=1.15)a=c.a;if(reveal<=0.)a=0.;gl_FragColor=vec4(c.rgb,a);}`;
const DVS = `attribute vec3 d;uniform float time;uniform vec2 res;void main(){vec2 p=d.xy+vec2(sin(time*.12+d.z*20.)*.045,cos(time*.09+d.z*16.)*.04);gl_Position=vec4(p,0.,1.);gl_PointSize=1.+d.z*1.1;}`;
const DFS = `precision mediump float;void main(){float a=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(.45,.16,.2,a*.2);}`;
function shader(type, src) {
  let s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
  return s;
}
function program(v, f) {
  let p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, v));
  gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  return p;
}
function U(p, k, ...v) {
  let l = gl.getUniformLocation(p, k);
  if (l !== null) {
    if (v.length === 2) gl.uniform2f(l, ...v);else gl.uniform1f(l, v[0]);
  }
}
function buffer(data) {
  let b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return b;
}
function attr(p, k, size, stride, offset) {
  let l = gl.getAttribLocation(p, k);
  if (l < 0) return;
  gl.enableVertexAttribArray(l);
  gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, offset);
}
function clearAttrs() {
  for (let i = 0; i < gl.getParameter(gl.MAX_VERTEX_ATTRIBS); i++) gl.disableVertexAttribArray(i);
}
const next = () => new Promise(resolve => requestAnimationFrame(resolve));
const photoEl = document.getElementById('photoOverlay');
const photoWindow = document.getElementById('photoWindow');
const PARTICLES_URL = 'assets/particles.bin';
function report(type) {
  parent.postMessage({
    type
  }, '*');
}
function setProgress(p) {
  document.getElementById('percent').textContent = p + '%';
  document.getElementById('progress').setAttribute('stroke-dashoffset', 295.31 * (1 - p / 100));
}
async function loadAssets() {
  const response = await fetch(PARTICLES_URL);
  if (!response.ok) throw Error('Particle data could not be loaded.');
  const size = Number(response.headers.get('content-length'));
  let dots;
  if (size > 0 && response.body && !response.headers.get('content-encoding')) {
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
      const {
        done,
        value
      } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      setProgress(Math.min(61, Math.floor(61 * received / size)));
    }
    dots = await new Blob(chunks).arrayBuffer();
  } else {
    dots = await response.arrayBuffer();
  }
  if (!dots.byteLength || dots.byteLength % 32) throw Error('Incomplete particle records.');
  setProgress(61);
  await photoEl.decode();
  setProgress(100);
  return dots;
}
function updatePortrait(progress, zoom, offset) {
  const show = clamp(progress / 1.12, 0, 1);
  const height = innerHeight * zoom;
  photoWindow.style.setProperty('--photo-height', height + 'px');
  photoWindow.style.top = innerHeight / 2 - height * (0.5 + offset) + 'px';
  photoWindow.style.height = height * show + 'px';
  photoWindow.style.opacity = String(show);
}
function firstPaint() {
  if (load.classList.contains('hide')) return;
  load.classList.add('hide');
  report('p1-hero-ready');
}
let mouse = [0, 0],
  moved = false,
  inside = false,
  angle = 0,
  pitch = 0,
  progress = 0,
  mode = 'dots',
  started = 0,
  transition = 0,
  from = 0,
  to = 0,
  turnStart = 0,
  turnFrom = 0;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = x => x * x * (3 - 2 * x);
window.addEventListener('pointermove', e => {
  mouse = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  moved = true;
  inside = true;
});
document.documentElement.addEventListener('pointerleave', () => inside = false);
window.addEventListener('blur', () => inside = false);
async function main(dots) {
  if (!gl) throw Error('WebGL is disabled on this device.');
  let tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photoEl);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let pp = program(VS, FS),
    qp = program(QVS, QFS),
    dp = program(DVS, DFS);
  let dotsbuf = buffer(new Float32Array(dots)),
    quad = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  let dust = [];
  let rng = 123;
  function rand() {
    rng = rng * 1664525 + 1013904223 >>> 0;
    return rng / 4294967296;
  }
  for (let i = 0; i < 150; i++) dust.push(rand() * 2 - 1, rand() * 2 - 1, rand());
  let db = buffer(new Float32Array(dust));
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);
  await next();
  started = performance.now();
  let last = started;
  button.onclick = () => {
    if (mode === 'dots') {
      try {
        parent.postMessage({
          type: 'p1-reveal-click'
        }, '*');
      } catch (e) {}
      mode = 'centering';
      turnStart = performance.now();
      turnFrom = angle;
      button.disabled = true;
    } else if (mode === 'photo') {
      try {
        parent.postMessage({
          type: 'p1-back'
        }, '*');
      } catch (e) {}
      mode = 'revealing';
      transition = performance.now();
      from = 1.15;
      to = 0;
      button.disabled = true;
    }
  };
  function frame(now) {
    let time = (now - started) / 1000,
      dt = Math.min(.05, (now - last) / 1000);
    last = now;
    let dpr = Math.min(devicePixelRatio, 1.6),
      w = Math.round(innerWidth * dpr),
      h = Math.round(innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    let zoom = Math.min(.73, w / h / 1.45),
      offset = -.115;
    let assembly = reduce ? 1 : clamp(time / 1.2, 0, 1),
      scan = reduce ? -2 : time < 1.2 || time > 2.35 ? -2 : (time - 1.2) / 1.15;
    if (time > 3.15 || reduce) {
      button.classList.add('ready');
      if (mode === 'dots' || mode === 'photo') button.disabled = false;
    }
    if (mode === 'dots') {
      let target = reduce ? 0 : moved ? inside ? mouse[0] * .52 : 0 : Math.sin(time * .5) * .055;
      angle += (target - angle) * (1 - Math.exp(-dt * 5));
      pitch += ((moved && inside && !reduce ? mouse[1] * .08 : 0) - pitch) * (1 - Math.exp(-dt * 5));
    } else if (mode === 'centering') {
      let u = clamp((now - turnStart) / 650, 0, 1);
      angle = turnFrom * (1 - ease(u));
      pitch *= Math.exp(-dt * 12);
      if (u === 1) {
        angle = 0;
        pitch = 0;
        mode = 'revealing';
        from = 0;
        to = 1.15;
        transition = now;
      }
    } else if (mode === 'revealing') {
      let u = clamp((now - transition) / (reduce ? 120 : 2400), 0, 1);
      progress = from + (to - from) * u;
      if (u === 1) {
        mode = to > 0 ? 'photo' : 'dots';
        button.textContent = to > 0 ? 'Back to dots' : 'Reveal';
        button.disabled = false;
        if (to > 0) {
          try {
            parent.postMessage({
              type: 'p1-reveal-done'
            }, '*');
          } catch (e) {}
        }
      }
    } else {
      angle = 0;
      pitch = 0;
    }
    let mix = clamp(progress / 1.05, 0, 1);
    document.getElementById('a').setAttribute('stop-color', `rgb(${Math.round(65 + 75 * mix)},${Math.round(64 - 42 * mix)},${Math.round(68 - 35 * mix)})`);
    document.getElementById('b').setAttribute('stop-color', `rgb(${Math.round(16 + 6 * mix)},${Math.round(16 - 6 * mix)},${Math.round(20 - 5 * mix)})`);
    updatePortrait(progress, zoom, offset);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (mode !== 'photo') {
      gl.useProgram(dp);
      clearAttrs();
      gl.bindBuffer(gl.ARRAY_BUFFER, db);
      attr(dp, 'd', 3, 12, 0);
      U(dp, 'time', time);
      gl.drawArrays(gl.POINTS, 0, 150);
    }
    if (progress < 1.15) {
      gl.useProgram(pp);
      clearAttrs();
      gl.bindBuffer(gl.ARRAY_BUFFER, dotsbuf);
      attr(pp, 'p', 3, 32, 0);
      attr(pp, 'n', 3, 32, 12);
      attr(pp, 'extra', 2, 32, 24);
      U(pp, 'res', w, h);
      U(pp, 'zoom', zoom);
      U(pp, 'offset', offset);
      U(pp, 'angle', angle);
      U(pp, 'pitch', pitch);
      U(pp, 'assembly', assembly);
      U(pp, 'scan', scan);
      U(pp, 'reveal', progress);
      U(pp, 'time', time);
      U(pp, 'ringSize', .065);
      U(pp, 'mouse', ...(mode === 'dots' && inside && moved ? mouse : [20, 20]));
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, dots.byteLength / 32);
    }
    firstPaint();
    window.__pluto = {
      mode,
      progress,
      angle,
      count: dots.byteLength / 32
    };
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
async function fallback(dots) {
  const c = canvas.getContext('2d', {
    alpha: true
  });
  if (!c) throw Error('Canvas rendering is disabled on this device.');
  let arr = new Float32Array(dots),
    N = arr.length / 8;
  const pc = document.createElement('canvas'),
    ctx = pc.getContext('2d', {
      willReadFrequently: true
    });
  pc.width = photoEl.naturalWidth;
  pc.height = photoEl.naturalHeight;
  ctx.drawImage(photoEl, 0, 0);
  let rgba = ctx.getImageData(0, 0, pc.width, pc.height).data;
  const layer = document.createElement('canvas'),
    lc = layer.getContext('2d'),
    mask = document.createElement('canvas'),
    mc = mask.getContext('2d');
  let pixels,
    iw,
    ih,
    scale,
    zoom,
    offset,
    last = performance.now(),
    angle = 0,
    pitch = 0,
    mode = 'dots',
    progress = 0,
    turnStart = 0,
    turnFrom = 0,
    transition = 0,
    from = 0,
    to = 0;
  let start = last;
  let lastRender = 0,
    stillDrawn = false;
  function resize() {
    stillDrawn = false;
    iw = Math.round(Math.min(innerWidth * Math.min(devicePixelRatio, 1.5), 1920));
    ih = Math.round(iw * innerHeight / innerWidth);
    if (ih > 1440) {
      iw = Math.round(iw * 1440 / ih);
      ih = 1440;
    }
    canvas.width = layer.width = mask.width = iw;
    canvas.height = layer.height = mask.height = ih;
    zoom = Math.min(.73, iw / ih / 1.45);
    offset = -.115;
    scale = ih * zoom;
    pixels = lc.createImageData(iw, ih);
  }
  resize();
  addEventListener('resize', resize);
  await next();
  start = performance.now();
  last = start;
  button.onclick = () => {
    if (mode === 'dots') {
      try {
        parent.postMessage({
          type: 'p1-reveal-click'
        }, '*');
      } catch (e) {}
      mode = 'centering';
      turnStart = performance.now();
      turnFrom = angle;
      button.disabled = true;
    } else if (mode === 'photo') {
      try {
        parent.postMessage({
          type: 'p1-back'
        }, '*');
      } catch (e) {}
      mode = 'revealing';
      transition = performance.now();
      from = 1.15;
      to = 0;
      button.disabled = true;
    }
  };
  const smooth = (a, b, x) => {
    x = clamp((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
  function splat(buf, x, y, r, g, b, a) {
    if (x < 1 || x >= iw - 1 || y < 1 || y >= ih - 1) return;
    let k = (y * iw + x) * 4;
    buf[k] = Math.min(255, buf[k] + r * a);
    buf[k + 1] = Math.min(255, buf[k + 1] + g * a);
    buf[k + 2] = Math.min(255, buf[k + 2] + b * a);
    buf[k + 3] = Math.min(255, Math.max(buf[k + 3] + 255 * a, buf[k], buf[k + 1], buf[k + 2]));
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - lastRender < 29) return;
    lastRender = now;
    if (mode === 'photo' && stillDrawn) return;
    let time = (now - start) / 1000,
      dt = Math.min(.08, (now - last) / 1000);
    last = now;
    let assembly = reduce ? 1 : clamp(time / 1.2, 0, 1),
      scan = reduce ? -2 : time < 1.2 || time > 2.35 ? -2 : (time - 1.2) / 1.15;
    if (time > 3.15 || reduce) {
      button.classList.add('ready');
      if (mode === 'dots' || mode === 'photo') button.disabled = false;
    }
    if (mode === 'dots') {
      let target = reduce ? 0 : moved ? inside ? mouse[0] * .52 : 0 : Math.sin(time * .5) * .055;
      angle += (target - angle) * (1 - Math.exp(-dt * 5));
      pitch += ((moved && inside && !reduce ? mouse[1] * .08 : 0) - pitch) * (1 - Math.exp(-dt * 5));
    } else if (mode === 'centering') {
      let u = clamp((now - turnStart) / 650, 0, 1);
      angle = turnFrom * (1 - ease(u));
      pitch *= Math.exp(-dt * 12);
      if (u === 1) {
        angle = 0;
        pitch = 0;
        mode = 'revealing';
        from = 0;
        to = 1.15;
        transition = now;
      }
    } else if (mode === 'revealing') {
      let u = clamp((now - transition) / (reduce ? 120 : 2400), 0, 1);
      progress = from + (to - from) * u;
      if (u === 1) {
        mode = to > 0 ? 'photo' : 'dots';
        button.textContent = to > 0 ? 'Back to dots' : 'Reveal';
        button.disabled = false;
        if (to > 0) {
          try {
            parent.postMessage({
              type: 'p1-reveal-done'
            }, '*');
          } catch (e) {}
        }
      }
    } else {
      angle = 0;
      pitch = 0;
    }
    let mix = clamp(progress / 1.05, 0, 1);
    document.getElementById('a').setAttribute('stop-color', `rgb(${Math.round(65 + 75 * mix)},${Math.round(64 - 42 * mix)},${Math.round(68 - 35 * mix)})`);
    document.getElementById('b').setAttribute('stop-color', `rgb(${Math.round(16 + 6 * mix)},${Math.round(16 - 6 * mix)},${Math.round(20 - 5 * mix)})`);
    updatePortrait(progress, zoom, offset);
    c.clearRect(0, 0, iw, ih);
    if (mode !== 'photo') {
      c.fillStyle = '#75344735';
      for (let j = 0; j < 90; j++) {
        let x = (Math.sin(j * 137.34) * .5 + .5) * iw + Math.sin(time * .15 + j) * 9,
          y = (Math.cos(j * 46.23) * .5 + .5) * ih + Math.cos(time * .12 + j) * 8;
        c.fillRect(x, y, 1, 1);
      }
    }
    let left = iw / 2 - scale * 8 / 9,
      top = ih / 2 - scale * (.5 + offset),
      pw = scale * 16 / 9,
      ph = scale;
    if (progress < 1.15) {
      let buf = pixels.data;
      buf.fill(0);
      let mx = mouse[0],
        my = mouse[1],
        lampOn = mode === 'dots' && inside && moved;
      for (let i = 0; i < arr.length; i += 8) {
        let x = arr[i],
          y = arr[i + 1],
          z = arr[i + 2],
          nx = arr[i + 3],
          ny = arr[i + 4],
          nz = arr[i + 5],
          r = arr[i + 6],
          b = arr[i + 7];
        let sy = .5 - y;
        let theta = angle * (.24 + .76 * smooth(-.40, -.12, y)),
          co = Math.cos(theta),
          si = Math.sin(theta),
          qx = x * co + z * si,
          qz = -x * si + z * co,
          qy = y + pitch * qz * smooth(-.40, -.12, y),
          nnx = nx * co + nz * si,
          nnz = -nx * si + nz * co;
        let band = progress <= 0 ? 0 : 1 - smooth(-.055, .055, sy - progress),
          flat = smooth(0, .75, band);
        qx = qx * (1 - flat) + x * flat;
        qy = qy * (1 - flat) + y * flat;
        let flight = smooth(r * .24, .76 + r * .24, assembly);
        if (flight < 1) {
          let a = r * 6.2831853 + time * .1;
          qx = qx * flight + Math.cos(a) * .065 * (1 - flight);
          qy = qy * flight + Math.sin(a) * .065 * (1 - flight);
        }
        let sx = iw / 2 + qx * scale,
          py = ih / 2 - (qy + offset) * scale;
        let key = Math.max(0, (-.6 * nnx + .7 * ny + nnz) / 1.36),
          rim = (1 - Math.abs(nnz)) ** 2,
          lamp = lampOn ? Math.exp(-Math.hypot(sx / iw * 2 - 1 - mx, 1 - py / ih * 2 - my) * 2.5) * .8 : 0,
          sweep = Math.exp(-(((sy - scan) / .038) ** 2)) * 1.5,
          revlight = progress > 0 ? Math.exp(-(((sy - progress) / .033) ** 2)) * .9 : 0;
        let detail = Math.pow(clamp((b - .18) / .78, 0, 1), 1.65);
        let lum = (.55 + .55 * key + .32 * rim + lamp + sweep + revlight) * (.18 + 1.65 * detail);
        let alpha = (.28 + .65 * b) * (.025 + .975 * smooth(-.15, .26, nnz)) * (1 - smooth(.42, 1, band));
        let cr = 255 * Math.min(lum * 1.2, 1),
          cg = 33 * Math.min(lum * 1.2, 1),
          cb = 12 * Math.min(lum * 1.2, 1);
        if (flat > 0) {
          let ix = clamp(Math.round((x / (16 / 9) + .5) * (pc.width - 1)), 0, pc.width - 1),
            iy = clamp(Math.round((.5 - y) * (pc.height - 1)), 0, pc.height - 1),
            j = (iy * pc.width + ix) * 4;
          cr = cr * (1 - flat) + rgba[j] * flat;
          cg = cg * (1 - flat) + rgba[j + 1] * flat;
          cb = cb * (1 - flat) + rgba[j + 2] * flat;
        }
        let xx = Math.round(sx),
          yy = Math.round(py);
        splat(buf, xx, yy, cr, cg, cb, alpha);
        if (r > .83) {
          splat(buf, xx + 1, yy, cr, cg, cb, alpha * .24);
          splat(buf, xx, yy + 1, cr, cg, cb, alpha * .24);
        }
      }
      // Data is accumulated premultiplied; convert to straight alpha for canvas compositing.
      for (let k = 0; k < buf.length; k += 4) {
        let a = buf[k + 3];
        if (a && a < 255) {
          let t = 255 / a;
          buf[k] *= t;
          buf[k + 1] *= t;
          buf[k + 2] *= t;
        }
      }
      lc.putImageData(pixels, 0, 0);
      c.globalCompositeOperation = 'lighter';
      c.drawImage(layer, 0, 0);
      c.globalCompositeOperation = 'source-over';
    }
    stillDrawn = mode === 'photo';
    firstPaint();
    window.__pluto = {
      mode,
      progress,
      angle,
      count: N,
      renderer: 'canvas2d'
    };
  }
  requestAnimationFrame(frame);
}
async function launch() {
  // The iframe now has its own loader. The parent can release its matching cover.
  await next();
  report('p1-hero-loading');
  try {
    const dots = await loadAssets();
    if (gl) {
      try {
        await main(dots);
        return;
      } catch (error) {
        console.warn('Switching to the Canvas renderer.', error);
        const fresh = canvas.cloneNode(false);
        canvas.replaceWith(fresh);
        canvas = fresh;
        gl = null;
      }
    }
    await fallback(dots);
  } catch (error) {
    console.warn('Using the static portrait.', error);
    report('p1-hero-failed');
  }
}
canvas.addEventListener('webglcontextlost', () => report('p1-hero-failed'));
launch();
window.addEventListener('wheel', function (e) {
  if (window.__pluto && window.__pluto.mode !== 'dots') {
    parent.postMessage({
      type: 'p1-wheel',
      delta: e.deltaY
    }, '*');
  }
}, {
  passive: true
});
