import { BIOT_SAVART_PHYSICS, BiotSavartSimulation, smoothstep } from "./particle-field";

const VIEW_W = 1600;
const VIEW_H = 900;
const CAMERA_Z = 6.4;
const PROJ_SCALE = 238;

const instances = new Map<HTMLElement, () => void>();
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type ProgramLocations = {
  pos: number;
  meta: number;
  cam: WebGLUniformLocation | null;
  view: WebGLUniformLocation | null;
  bh: WebGLUniformLocation | null;
  theme: WebGLUniformLocation | null;
};

type WebGLState = {
  gl: WebGLRenderingContext;
  pointProgram: WebGLProgram;
  lineProgram: WebGLProgram;
  pointBuffer: WebGLBuffer;
  lineBuffer: WebGLBuffer;
  pointData: Float32Array;
  lineData: Float32Array;
  maxLines: number;
  pLoc: ProgramLocations;
  lLoc: ProgramLocations;
};

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext, vsSource: string, fsSource: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

const SHARED_PROJ_GLSL = `
  uniform vec3 uCam;   // pitch, yaw, roll
  uniform vec4 uView;  // width, height, unit, dpr
  uniform vec4 uBh;    // bhX, bhY, offsetX, offsetY
  uniform vec2 uTheme; // light (0/1), isNarrow (0/1)

  vec4 projectParticle(vec3 p, float boost, float baseAlpha, out float outProx) {
    float sx = sin(uCam.x), cx = cos(uCam.x);
    float sy = sin(uCam.y), cy = cos(uCam.y);
    float sz = sin(uCam.z), cz = cos(uCam.z);

    float rx = p.x * cy + p.z * sy;
    float rz = -p.x * sy + p.z * cy;
    float ry = p.y * cx - rz * sx;
    float depth = p.y * sx + rz * cx;

    float sc = ${CAMERA_Z.toFixed(1)} / (${CAMERA_Z.toFixed(1)} - depth);
    float sx2d = ${VIEW_W * 0.5}.0 + (rx * cz - ry * sz) * ${PROJ_SCALE}.0 * sc;
    float sy2d = ${VIEW_H * 0.5}.0 + (rx * sz + ry * cz) * ${PROJ_SCALE}.0 * sc;

    float vx = uBh.z + sx2d * uView.z;
    float vy = uBh.w + sy2d * uView.z;
    float ndcX = (vx / uView.x) * 2.0 - 1.0;
    float ndcY = 1.0 - (vy / uView.y) * 2.0;

    outProx = clamp((depth + 1.2) / 2.4, 0.0, 1.0);
    float copyDist = uTheme.y > 0.5
      ? length(vec2((sx2d - 800.0) / 420.0, (sy2d - 360.0) / 220.0))
      : length(vec2((sx2d - 340.0) / 380.0, (sy2d - 450.0) / 290.0));
    float copyMask = smoothstep(0.32, 1.38, copyDist);
    float readability = mix(0.54, 1.0, copyMask);
    float dHole = length(p.xy - uBh.xy);
    float holeFade = smoothstep(0.08, 0.25, dHole);

    float alpha = clamp((0.24 + outProx * 0.74 + boost * 0.36) * baseAlpha * readability * holeFade, 0.0, 0.98);
    return vec4(ndcX, ndcY, sc, alpha);
  }
`;

function initWebGL(canvas: HTMLCanvasElement, count: number): WebGLState | null {
  const attrs: WebGLContextAttributes = {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
  };
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = (canvas.getContext("webgl2", attrs) || canvas.getContext("webgl", attrs)) as WebGLRenderingContext | null;
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const pointVS = `
    attribute vec3 aPos;
    attribute vec3 aMeta; // baseAlpha, baseSize, boost
    varying vec4 vColor;
    ${SHARED_PROJ_GLSL}
    void main() {
      float prox;
      vec4 proj = projectParticle(aPos, aMeta.z, aMeta.x, prox);
      gl_Position = vec4(proj.xy, 0.0, 1.0);
      float rad = (0.62 + prox * 0.78 + aMeta.z * 0.48) * aMeta.y * proj.z * uView.z;
      gl_PointSize = clamp(rad * uView.w * 2.75, 1.5, 9.0);
      vec3 darkRgb = vec3(214.0 + prox * 38.0, 209.0 + prox * 40.0, 236.0 + prox * 18.0) / 255.0;
      vec3 lightRgb = vec3(55.0 - prox * 18.0, 48.0 - prox * 16.0, 74.0 - prox * 18.0) / 255.0;
      vec3 rgb = mix(darkRgb, lightRgb, uTheme.x);
      float a = proj.w * mix(1.0, 1.12, uTheme.x);
      vColor = vec4(rgb, a);
    }
  `;
  const pointFS = `
    precision mediump float;
    varying vec4 vColor;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float cov = smoothstep(0.5, 0.22, d);
      float a = clamp(vColor.a * cov, 0.0, 1.0);
      gl_FragColor = vec4(vColor.rgb * a, a);
    }
  `;

  const lineVS = `
    attribute vec3 aPos;
    attribute vec3 aMeta; // baseAlpha, boost, endFactor (0.25 tail, 1.0 head)
    varying vec4 vColor;
    ${SHARED_PROJ_GLSL}
    void main() {
      float prox;
      vec4 proj = projectParticle(aPos, aMeta.y, aMeta.x, prox);
      gl_Position = vec4(proj.xy, 0.0, 1.0);
      vec3 darkRgb = vec3(214.0 + prox * 38.0, 209.0 + prox * 40.0, 236.0 + prox * 18.0) / 255.0;
      vec3 lightRgb = vec3(55.0 - prox * 18.0, 48.0 - prox * 16.0, 74.0 - prox * 18.0) / 255.0;
      vec3 rgb = mix(darkRgb, lightRgb, uTheme.x);
      float a = proj.w * mix(0.32, 0.38, uTheme.x) * aMeta.z;
      vColor = vec4(rgb, a);
    }
  `;
  const lineFS = `
    precision mediump float;
    varying vec4 vColor;
    void main() {
      float a = clamp(vColor.a, 0.0, 1.0);
      gl_FragColor = vec4(vColor.rgb * a, a);
    }
  `;

  const pointProgram = createProgram(gl, pointVS, pointFS);
  const lineProgram = createProgram(gl, lineVS, lineFS);
  const pointBuffer = gl.createBuffer();
  const lineBuffer = gl.createBuffer();
  if (!pointProgram || !lineProgram || !pointBuffer || !lineBuffer) return null;

  const maxLines = Math.min(1600, Math.ceil(count * 0.35));
  return {
    gl,
    pointProgram,
    lineProgram,
    pointBuffer,
    lineBuffer,
    pointData: new Float32Array(count * 6),
    lineData: new Float32Array(maxLines * 2 * 6),
    maxLines,
    pLoc: {
      pos: gl.getAttribLocation(pointProgram, "aPos"),
      meta: gl.getAttribLocation(pointProgram, "aMeta"),
      cam: gl.getUniformLocation(pointProgram, "uCam")!,
      view: gl.getUniformLocation(pointProgram, "uView")!,
      bh: gl.getUniformLocation(pointProgram, "uBh")!,
      theme: gl.getUniformLocation(pointProgram, "uTheme")!,
    },
    lLoc: {
      pos: gl.getAttribLocation(lineProgram, "aPos"),
      meta: gl.getAttribLocation(lineProgram, "aMeta"),
      cam: gl.getUniformLocation(lineProgram, "uCam")!,
      view: gl.getUniformLocation(lineProgram, "uView")!,
      bh: gl.getUniformLocation(lineProgram, "uBh")!,
      theme: gl.getUniformLocation(lineProgram, "uTheme")!,
    },
  };
}

function mount(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>(".sculpture-canvas");
  const svg = root.querySelector<SVGSVGElement>(".sculpture-svg");
  if (!canvas || !svg) return () => {};

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(max-width: 800px)");
  const abort = new AbortController();
  const events = { passive: true, signal: abort.signal };

  let disposed = false;
  let failed = false;
  let ready = false;
  let intersecting = true;
  let request = 0;
  let initFrame = 0;
  let lastDraw = 0;
  let lastStatus = 0;
  let elapsed = 0;
  let frames = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let light = document.documentElement.dataset.theme === "light";

  let sim: BiotSavartSimulation;
  let webgl: WebGLState | null = null;
  let ctx2d: CanvasRenderingContext2D | null = null;

  function createParticles() {
    const lanes = compact.matches ? 40 : 50;
    const perLane = compact.matches ? 45 : 56;
    sim = new BiotSavartSimulation(lanes, perLane);
  }

  function initGraphics() {
    if (webgl) {
      webgl.maxLines = Math.min(1600, Math.ceil(sim.count * 0.35));
      webgl.pointData = new Float32Array(sim.count * 6);
      webgl.lineData = new Float32Array(webgl.maxLines * 2 * 6);
      return;
    }
    if (ctx2d) return;
    webgl = initWebGL(canvas!, sim.count);
    if (!webgl) {
      try {
        ctx2d = canvas!.getContext("2d", { alpha: true });
      } catch {
        ctx2d = null;
      }
    }
    if (!webgl && !ctx2d) {
      failed = true;
      fallback("paused");
    }
  }

  function fallback(state: "paused" | "reduced" = "paused") {
    root.dataset.renderer = "svg";
    root.dataset.motion = state;
  }

  function stop() {
    if (request) cancelAnimationFrame(request);
    request = 0;
    lastDraw = 0;
  }

  function computeStageTransform(w: number, h: number) {
    const cover = Math.max(w / VIEW_W, h / VIEW_H);
    const unit = w < h ? cover * 0.72 : cover;
    return {
      unit,
      offsetX: (w - unit * VIEW_W) * 0.5,
      offsetY: (h - unit * VIEW_H) * 0.5,
    };
  }

  function currentCameraAngles() {
    const portraitTilt = width > 0 && height > width ? clamp((1 - width / height) * -0.56, -0.54, 0) : 0;
    return {
      pitch: -0.10 + Math.sin(elapsed * 0.08) * 0.03,
      yaw: -0.14 + Math.sin(elapsed * 0.06) * 0.05,
      roll: -0.05 + Math.sin(elapsed * 0.1) * 0.02 + portraitTilt,
    };
  }

  function drawWebGL(state: WebGLState, unit: number, offsetX: number, offsetY: number) {
    const gl = state.gl;
    if (gl.isContextLost()) return;

    gl.viewport(0, 0, canvas!.width, canvas!.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const { px, py, pz, vx, vy, vz, tau, size, bright, shock, strandKind } = sim;
    const count = sim.count;
    const ptData = state.pointData;
    const lnData = state.lineData;
    let lnCount = 0;
    const maxLines = state.maxLines;

    for (let i = 0; i < count; i++) {
      const tVal = tau[i];
      const life = smoothstep(0, 0.10, tVal) * smoothstep(1, 0.90, tVal);
      const baseAlpha = life * bright[i];
      const sx = vx[i];
      const sy = vy[i];
      const sz = vz[i];
      const spdSq = sx * sx + sy * sy + sz * sz;
      const spd = spdSq > 0.56 ? Math.sqrt(spdSq) : 0;
      const spdBoost = spd > 0.75 ? Math.min(0.55, (spd - 0.75) / 2.6) : 0;
      const shBoost = shock[i] * 0.35;
      const boost = spdBoost > shBoost ? spdBoost : shBoost;

      const po = i * 6;
      const x = px[i];
      const y = py[i];
      const z = pz[i];
      ptData[po] = x;
      ptData[po + 1] = y;
      ptData[po + 2] = z;
      ptData[po + 3] = baseAlpha;
      ptData[po + 4] = size[i];
      ptData[po + 5] = boost;

      if (lnCount < maxLines && (shock[i] > 0.12 || strandKind[i] === 1 || (i & 3) === 0)) {
        const tailDt = shock[i] > 0.12 ? 0.085 : 0.055;
        const lo = lnCount * 12;
        lnData[lo] = x - sx * tailDt;
        lnData[lo + 1] = y - sy * tailDt;
        lnData[lo + 2] = z - sz * tailDt;
        lnData[lo + 3] = baseAlpha;
        lnData[lo + 4] = boost;
        lnData[lo + 5] = 0.22;
        lnData[lo + 6] = x;
        lnData[lo + 7] = y;
        lnData[lo + 8] = z;
        lnData[lo + 9] = baseAlpha;
        lnData[lo + 10] = boost;
        lnData[lo + 11] = 1.0;
        lnCount++;
      }
    }

    const { pitch, yaw, roll } = currentCameraAngles();
    const bh = BIOT_SAVART_PHYSICS.blackHoleCenter;
    const isLight = light ? 1 : 0;
    const isNarrow = width < 760 ? 1 : 0;

    if (lnCount > 0) {
      gl.useProgram(state.lineProgram);
      gl.uniform3f(state.lLoc.cam, pitch, yaw, roll);
      gl.uniform4f(state.lLoc.view, width, height, unit, dpr);
      gl.uniform4f(state.lLoc.bh, bh.x, bh.y, offsetX, offsetY);
      gl.uniform2f(state.lLoc.theme, isLight, isNarrow);

      gl.bindBuffer(gl.ARRAY_BUFFER, state.lineBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, lnData.subarray(0, lnCount * 12), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(state.lLoc.pos);
      gl.vertexAttribPointer(state.lLoc.pos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(state.lLoc.meta);
      gl.vertexAttribPointer(state.lLoc.meta, 3, gl.FLOAT, false, 24, 12);
      gl.drawArrays(gl.LINES, 0, lnCount * 2);
      gl.disableVertexAttribArray(state.lLoc.pos);
      gl.disableVertexAttribArray(state.lLoc.meta);
    }

    gl.useProgram(state.pointProgram);
    gl.uniform3f(state.pLoc.cam, pitch, yaw, roll);
    gl.uniform4f(state.pLoc.view, width, height, unit, dpr);
    gl.uniform4f(state.pLoc.bh, bh.x, bh.y, offsetX, offsetY);
    gl.uniform2f(state.pLoc.theme, isLight, isNarrow);

    gl.bindBuffer(gl.ARRAY_BUFFER, state.pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, ptData, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(state.pLoc.pos);
    gl.vertexAttribPointer(state.pLoc.pos, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(state.pLoc.meta);
    gl.vertexAttribPointer(state.pLoc.meta, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.disableVertexAttribArray(state.pLoc.pos);
    gl.disableVertexAttribArray(state.pLoc.meta);
  }

  function drawCanvas2D(ctx: CanvasRenderingContext2D, unit: number, offsetX: number, offsetY: number) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(offsetX, offsetY);
    ctx.scale(unit, unit);

    const { pitch, yaw, roll } = currentCameraAngles();
    const sx = Math.sin(pitch), cx = Math.cos(pitch);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const sz = Math.sin(roll), cz = Math.cos(roll);
    const bh = BIOT_SAVART_PHYSICS.blackHoleCenter;
    const { px, py, pz, tau, size, bright } = sim;
    const count = sim.count;
    const stride = count > 2600 ? 2 : 1;

    ctx.fillStyle = light ? "rgba(45,38,62,0.68)" : "rgba(228,223,246,0.72)";
    for (let i = 0; i < count; i += stride) {
      const x0 = px[i], y0 = py[i], z0 = pz[i];
      const rx = x0 * cy + z0 * sy;
      const rz = -x0 * sy + z0 * cy;
      const ry = y0 * cx - rz * sx;
      const depth = y0 * sx + rz * cx;
      const sc = CAMERA_Z / (CAMERA_Z - depth);
      const sx2d = VIEW_W * 0.5 + (rx * cz - ry * sz) * PROJ_SCALE * sc;
      const sy2d = VIEW_H * 0.5 + (rx * sz + ry * cz) * PROJ_SCALE * sc;
      const dHole = Math.hypot(x0 - bh.x, y0 - bh.y);
      if (dHole < 0.14) continue;
      const life = smoothstep(0, 0.10, tau[i]) * smoothstep(1, 0.90, tau[i]);
      const r = clamp((0.55 + ((depth + 1.2) / 2.4) * 0.65) * size[i] * sc, 0.45, 1.8) * life * bright[i];
      if (r > 0.25) ctx.fillRect(sx2d - r, sy2d - r, r * 2, r * 2);
    }
  }

  function draw() {
    if (!ready || !width || !height || disposed || failed || reduced.matches) return;
    try {
      const { unit, offsetX, offsetY } = computeStageTransform(width, height);
      if (webgl) {
        drawWebGL(webgl, unit, offsetX, offsetY);
      } else if (ctx2d) {
        drawCanvas2D(ctx2d, unit, offsetX, offsetY);
      }
      if (root.dataset.renderer !== "canvas") root.dataset.renderer = "canvas";
    } catch {
      failed = true;
      stop();
      fallback();
    }
  }

  function frame(now: number) {
    request = 0;
    if (!ready || disposed || failed) return;
    if (reduced.matches || document.hidden || !intersecting) {
      refresh();
      return;
    }
    const interval = 1000 / (compact.matches ? 28 : 36);
    if (!lastDraw) lastDraw = now - interval;
    const delta = now - lastDraw;
    if (delta >= interval - 0.5) {
      const dt = Math.min(delta / 1000, 0.045);
      lastDraw = now;
      elapsed += dt;
      sim.step(elapsed, dt);
      draw();

      frames++;
      if (now - lastStatus > 750) {
        root.dataset.frame = String(frames);
        lastStatus = now;
      }
    }
    if (!failed) request = requestAnimationFrame(frame);
  }

  function refresh() {
    stop();
    if (!ready || disposed || failed) return;
    if (reduced.matches) {
      fallback("reduced");
      return;
    }
    if (document.hidden || !intersecting || !width || !height) {
      root.dataset.motion = "paused";
      return;
    }
    root.dataset.motion = "active";
    draw();
    request = requestAnimationFrame(frame);
  }

  function resize() {
    if (!ready || disposed) return;
    const box = root.getBoundingClientRect();
    width = box.width;
    height = box.height;
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas!.width = Math.max(1, Math.round(width * dpr));
    canvas!.height = Math.max(1, Math.round(height * dpr));
    canvas!.style.width = `${width}px`;
    canvas!.style.height = `${height}px`;
    refresh();
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    stop();
    fallback("paused");
  }, { signal: abort.signal });

  canvas.addEventListener("webglcontextrestored", () => {
    webgl = null;
    if (ready) {
      initGraphics();
      refresh();
    }
  }, { signal: abort.signal });

  document.addEventListener("visibilitychange", refresh, { signal: abort.signal });
  reduced.addEventListener("change", refresh, { signal: abort.signal });
  compact.addEventListener("change", () => {
    if (!ready) return;
    createParticles();
    initGraphics();
    resize();
  }, { signal: abort.signal });
  window.addEventListener("resize", resize, events);

  const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  resizeObserver?.observe(root);

  const intersectionObserver = typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver((entries) => {
        intersecting = entries[0]?.isIntersecting ?? true;
        refresh();
      }, { threshold: 0.02 });
  intersectionObserver?.observe(root);

  const themeObserver = new MutationObserver(() => {
    light = document.documentElement.dataset.theme === "light";
    if (ready && !reduced.matches) draw();
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  // Stagger simulation allocation, shader compilation, and first paint across separate frames
  initFrame = requestAnimationFrame(() => {
    initFrame = 0;
    if (disposed || reduced.matches) {
      if (reduced.matches) fallback("reduced");
      return;
    }
    createParticles();
    initFrame = requestAnimationFrame(() => {
      initFrame = 0;
      if (disposed || reduced.matches) return;
      initGraphics();
      if (failed) return;
      initFrame = requestAnimationFrame(() => {
        initFrame = 0;
        if (disposed || reduced.matches) return;
        ready = true;
        resize();
      });
    });
  });

  return () => {
    disposed = true;
    if (initFrame) cancelAnimationFrame(initFrame);
    stop();
    abort.abort();
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    themeObserver.disconnect();
    fallback(reduced.matches ? "reduced" : "paused");
  };
}

function initialize() {
  document.querySelectorAll<HTMLElement>("[data-neural-sculpture]").forEach((root) => {
    if (!instances.has(root)) instances.set(root, mount(root));
  });
}

function cleanup() {
  instances.forEach((dispose) => dispose());
  instances.clear();
}

initialize();
document.addEventListener("astro:page-load", initialize);
document.addEventListener("astro:before-swap", cleanup);
window.addEventListener("pagehide", cleanup);
window.addEventListener("pageshow", initialize);
