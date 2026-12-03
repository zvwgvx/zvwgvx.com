export type Particle = {
  x: number;
  y: number;
  z: number;
  longitude: number;
  latitude: number;
  phase: number;
  stream?: number;
  lane?: number;
  layer?: number;
  speed?: number;
};

export type Position = { x: number; y: number; z: number };

export interface PointerForceState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  strength: number;
}

type FilamentSegment = {
  mx: number;
  my: number;
  mz: number;
  dlx: number;
  dly: number;
  dlz: number;
  tx: number;
  ty: number;
  tz: number;
  current: number;
  sign: number;
};

const TAU = Math.PI * 2;

/**
 * Physical constants governing the full-landing 3D Biot-Savart + Boris-Lorentz
 * magnetohydrodynamic field with a fixed central Paczynski-Wiita black-hole singularity.
 */
export const BIOT_SAVART_PHYSICS = {
  mu0Over4Pi: 0.36,
  coreRadiusSq: 0.38 * 0.38,
  confinement: { x: 0.08, y: 0.14, z: 0.24 },
  fluidDragGamma: 3.0,
  fluxRestoreKappa: 4.9,
  guideField: { x: 0.24, y: -0.05, z: 0.08 },
  filamentCurrents: [1.45, -1.32, 1.16, -1.08, 0.98] as const,
  segmentsPerFilament: 10,
  maxSpeed: 5.0,
  blackHoleCenter: { x: 0.28, y: 0.06, z: 0.0 } as const,
  blackHoleRadius: 2.45,
  blackHoleHorizon: 0.16,
  blackHoleGravityG: 7.4,
  blackHoleSwirl: 2.95,
  blackHoleAccretionDrag: 1.35,
  blackHoleTurbulence: 3.1,
  blackHoleDipoleB: 6.8,
  shockDecayRate: 0.45,
} as const;

const GRID_X = 16;
const GRID_Y = 12;
const GRID_Z = 8;
const GRID_STRIDE = 9; // Bx, By, Bz, Ex, Ey, Ez, Ux, Uy, Uz
const DOMAIN_MIN = { x: -4.6, y: -2.4, z: -1.8 };
const DOMAIN_MAX = { x: 4.6, y: 2.4, z: 1.8 };
const SPLINE_SAMPLES = 64;
const SPLINE_STRIDE = 13; // cx, cy, cz, tx, ty, tz, nx, ny, bx, by, bz, tipTaper, s

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash01(a: number, b: number): number {
  let x = (a * 374761393 + b * 668265263) ^ 0x5bd1e995;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * Evaluates a point along one of five full-landing 3D Biot-Savart current filaments.
 */
export function evaluateFilamentPoint(
  filamentIndex: number,
  s: number,
  time: number,
  out: Position = { x: 0, y: 0, z: 0 },
): Position {
  const k = ((filamentIndex % 5) + 5) % 5;
  if (k === 0) {
    out.x = 3.65 * s + 0.24 * Math.sin(2.0 * s - 0.14 * time);
    out.y = -0.82 * s + 0.58 * Math.sin(2.4 * s + 0.17 * time) + 0.18 * Math.cos(1.4 * s - 0.12 * time);
    out.z = 0.62 * Math.cos(2.3 * s - 0.16 * time) + 0.20 * Math.sin(3.8 * s + 0.10 * time);
  } else if (k === 1) {
    out.x = 3.55 * s - 0.25 * Math.sin(2.3 * s + 0.13 * time);
    out.y = 0.80 * s - 0.56 * Math.cos(2.1 * s - 0.16 * time) + 0.20 * Math.sin(3.3 * s + 0.12 * time);
    out.z = -0.58 * Math.sin(2.5 * s + 0.15 * time) + 0.24 * Math.cos(3.2 * s - 0.11 * time);
  } else if (k === 2) {
    out.x = 3.45 * s + 0.26 * Math.cos(1.8 * s - 0.11 * time);
    out.y = -0.78 + 0.56 * Math.sin(2.7 * s + 0.15 * time) - 0.14 * s * s;
    out.z = 0.68 * Math.sin(2.0 * s - 0.18 * time) - 0.14 * Math.cos(3.9 * s + 0.10 * time);
  } else if (k === 3) {
    out.x = 3.60 * s - 0.20 * Math.cos(2.5 * s + 0.10 * time);
    out.y = 0.78 + 0.50 * Math.sin(2.2 * s - 0.14 * time) + 0.20 * Math.cos(3.5 * s + 0.11 * time);
    out.z = -0.60 * Math.cos(1.8 * s + 0.13 * time) - 0.16 * s;
  } else {
    out.x = 3.05 * s + 0.36 * Math.sin(2.7 * s + 0.14 * time);
    out.y = -0.14 * s + 0.84 * Math.cos(2.1 * s - 0.15 * time);
    out.z = 0.50 * Math.sin(3.2 * s + 0.16 * time);
  }
  return out;
}

/**
 * Discretizes the current filaments into oriented Biot-Savart current elements at `time`.
 */
export function buildBiotSavartSegments(time: number): FilamentSegment[] {
  const segments: FilamentSegment[] = [];
  const count = BIOT_SAVART_PHYSICS.segmentsPerFilament;
  const currents = BIOT_SAVART_PHYSICS.filamentCurrents;
  const prev = { x: 0, y: 0, z: 0 };
  const cur = { x: 0, y: 0, z: 0 };

  for (let k = 0; k < currents.length; k++) {
    const current = currents[k];
    const sign = current > 0 ? 1 : -1;
    evaluateFilamentPoint(k, -1.05, time, prev);
    for (let j = 1; j <= count; j++) {
      const s = -1.05 + (2.10 * j) / count;
      evaluateFilamentPoint(k, s, time, cur);
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dz = cur.z - prev.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      segments.push({
        mx: 0.5 * (cur.x + prev.x),
        my: 0.5 * (cur.y + prev.y),
        mz: 0.5 * (cur.z + prev.z),
        dlx: dx,
        dly: dy,
        dlz: dz,
        tx: dx / len,
        ty: dy / len,
        tz: dz / len,
        current,
        sign,
      });
      prev.x = cur.x;
      prev.y = cur.y;
      prev.z = cur.z;
    }
  }
  return segments;
}

/**
 * Evaluates the regularized Biot-Savart magnetic field B(r, t) and
 * electromotive + harmonic confinement field E(r, t) at world point (x, y, z).
 */
export function evaluateBiotSavartField(
  x: number,
  y: number,
  z: number,
  segments: readonly FilamentSegment[],
  outB: Position = { x: 0, y: 0, z: 0 },
  outE: Position = { x: 0, y: 0, z: 0 },
): { B: Position; E: Position } {
  const { mu0Over4Pi, coreRadiusSq, confinement, guideField } = BIOT_SAVART_PHYSICS;
  let bx = guideField.x;
  let by = guideField.y;
  let bz = guideField.z;
  let ex = 0;
  let ey = 0;
  let ez = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const rx = x - seg.mx;
    const ry = y - seg.my;
    const rz = z - seg.mz;
    const r2 = rx * rx + ry * ry + rz * rz;
    const denom = r2 + coreRadiusSq;
    const inv32 = (mu0Over4Pi * seg.current) / (denom * Math.sqrt(denom));

    bx += (seg.dly * rz - seg.dlz * ry) * inv32;
    by += (seg.dlz * rx - seg.dlx * rz) * inv32;
    bz += (seg.dlx * ry - seg.dly * rx) * inv32;

    const driveWeight = (0.095 * seg.sign) / (r2 + 0.42);
    ex += seg.tx * driveWeight;
    ey += seg.ty * driveWeight;
    ez += seg.tz * driveWeight;
  }

  outB.x = bx;
  outB.y = by;
  outB.z = bz;
  outE.x = ex - confinement.x * x;
  outE.y = ey - confinement.y * y;
  outE.z = ez - confinement.z * z;
  return { B: outB, E: outE };
}

/**
 * Evaluates an exact incompressible carrier velocity field u = curl(Psi),
 * analytically guaranteeing div(u) === 0 everywhere in 3D space.
 */
export function evaluateCurlVelocity(
  x: number,
  y: number,
  z: number,
  time: number,
  out: Position = { x: 0, y: 0, z: 0 },
): Position {
  const a1 = 0.09;
  const a2 = 0.03;
  const k1 = 0.9;
  const k2 = 0.85;
  const k3 = 1.95;
  const w1 = 0.24;
  const w2 = 0.34;

  const dPsizDy = a1 * Math.sin(k1 * x + 0.4 * w1 * time) * (-k2 * Math.sin(k2 * y + 0.32 * z))
    + a2 * Math.cos(k3 * x - w2 * time) * (k3 * Math.cos(k3 * y));
  const dPsiyDz = a1 * (k1 * Math.cos(k1 * z - w2 * time)) * Math.cos(k2 * x + 0.24 * y)
    + a2 * (-k3 * Math.sin(k3 * z + w1 * time)) * Math.sin(k3 * x);

  const dPsixDz = a1 * Math.sin(k1 * y + w1 * time) * (-k2 * Math.sin(k2 * z - 0.28 * x))
    + a2 * Math.cos(k3 * y - w2 * time) * (k3 * Math.cos(k3 * z));
  const dPsizDx = a1 * (k1 * Math.cos(k1 * x + 0.4 * w1 * time)) * Math.cos(k2 * y + 0.32 * z)
    + a2 * (-k3 * Math.sin(k3 * x - w2 * time)) * Math.sin(k3 * y);

  const dPsiyDx = a1 * Math.sin(k1 * z - w2 * time) * (-k2 * Math.sin(k2 * x + 0.24 * y))
    + a2 * Math.cos(k3 * z + w1 * time) * (k3 * Math.cos(k3 * x));
  const dPsixDy = a1 * (k1 * Math.cos(k1 * y + w1 * time)) * Math.cos(k2 * z - 0.28 * x)
    + a2 * (-k3 * Math.sin(k3 * y - w2 * time)) * Math.sin(k3 * z);

  out.x = dPsizDy - dPsiyDz;
  out.y = dPsixDz - dPsizDx;
  out.z = dPsiyDx - dPsixDy;
  return out;
}

/**
 * Exact energy-conserving Boris magnetic rotation step for Lorentz force (v x B).
 * Preserves |v+| === |v-| to floating-point precision via Cayley rotation.
 */
export function borisMagneticRotate(
  vx: number,
  vy: number,
  vz: number,
  bx: number,
  by: number,
  bz: number,
  eta: number,
  dt: number,
  out: Position = { x: 0, y: 0, z: 0 },
): Position {
  const halfEtaDt = 0.5 * eta * dt;
  const tx = halfEtaDt * bx;
  const ty = halfEtaDt * by;
  const tz = halfEtaDt * bz;
  const sScale = 2 / (1 + tx * tx + ty * ty + tz * tz);
  const sx = tx * sScale;
  const sy = ty * sScale;
  const sz = tz * sScale;

  const vpx = vx + (vy * tz - vz * ty);
  const vpy = vy + (vz * tx - vx * tz);
  const vpz = vz + (vx * ty - vy * tx);

  out.x = vx + (vpy * sz - vpz * sy);
  out.y = vy + (vpz * sx - vpx * sz);
  out.z = vz + (vpx * sy - vpy * sx);
  return out;
}

type SheetMeta = {
  eta: number;
  size: number;
  bright: number;
  strandKind: number;
};

function evaluateSheetAnchorDirect(
  laneId: number,
  laneCount: number,
  tau: number,
  particleIdx: number,
  time: number,
  outPos: Position,
  outTan: Position,
  meta: SheetMeta | null,
): void {
  const currents = BIOT_SAVART_PHYSICS.filamentCurrents;
  const k = laneId % currents.length;
  const groupSize = Math.max(2, Math.floor(laneCount / currents.length));
  const localLane = Math.floor(laneId / currents.length);
  const h1 = hash01(laneId, particleIdx);
  const uRaw = clamp(((localLane + (h1 - 0.5) * 0.65) / (groupSize - 1)) * 2 - 1, -1, 1);
  const edgeBias = Math.sin(uRaw * Math.PI * 0.5);
  const isBraided = localLane % 6 === 0;
  const subLayer = (localLane % 3) - 1;
  const sign = currents[k] > 0 ? 1 : -1;

  const s = sign > 0 ? -1.05 + tau * 2.10 : 1.05 - tau * 2.10;
  const tipTaper = Math.pow(Math.max(0.05, Math.cos(clamp(s, -1, 1) * Math.PI * 0.48)), 0.78);

  const eps = 0.005;
  const c0 = evaluateFilamentPoint(k, s, time, { x: 0, y: 0, z: 0 });
  const c1 = evaluateFilamentPoint(k, s + eps, time, { x: 0, y: 0, z: 0 });
  let tx = (c1.x - c0.x) / eps;
  let ty = (c1.y - c0.y) / eps;
  let tz = (c1.z - c0.z) / eps;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  let nx = -ty;
  let ny = tx;
  const nLen = Math.hypot(nx, ny) || 1;
  nx /= nLen;
  ny /= nLen;
  const bx = -tz * ny;
  const by = tz * nx;
  const bz = tx * ny - ty * nx;

  const twist = s * (isBraided ? 4.4 : 2.6) + Math.sin(s * 2.9 + time * 0.16) * 0.85 + k * 0.85 + subLayer * 0.22;
  const ct = Math.cos(twist);
  const st = Math.sin(twist);

  const widthScale = (isBraided ? 0.16 : 0.60) * tipTaper;
  const waveMod = 0.68 + 0.36 * Math.cos(s * 2.5 - time * 0.18 + uRaw * 1.6);
  const pleat = Math.sin(uRaw * Math.PI * 5 + s * 3.8) * 0.05 * tipTaper;
  const w = edgeBias * widthScale * waveMod + pleat;
  const h = (subLayer * 0.05 + Math.cos(uRaw * Math.PI * 3 - s * 4.0) * 0.036) * tipTaper;

  const offN = w * ct - h * st;
  const offB = w * st + h * ct;
  outPos.x = c0.x + nx * offN + bx * offB;
  outPos.y = c0.y + ny * offN + by * offB;
  outPos.z = c0.z + bz * offB;

  const streamSpeed = isBraided ? 0.64 : 0.50;
  outTan.x = tx * sign * streamSpeed;
  outTan.y = ty * sign * streamSpeed;
  outTan.z = tz * sign * streamSpeed;

  if (meta) {
    meta.eta = isBraided ? 1.45 + 0.45 * Math.abs(uRaw) : 0.82 + 0.42 * Math.abs(uRaw);
    meta.size = isBraided ? 1.05 : 0.68 + 0.72 * Math.pow(Math.abs(edgeBias), 1.4);
    meta.bright = (isBraided ? 0.98 : 0.58 + 0.42 * Math.pow(Math.abs(edgeBias), 1.3)) * (0.30 + 0.70 * tipTaper);
    meta.strandKind = isBraided ? 1 : 0;
  }
}

/**
 * Lightweight 3D Eulerian-Lagrangian PIC simulation with a fixed central
 * Paczynski-Wiita black-hole singularity baked into the flow topology.
 */
export class BiotSavartSimulation {
  readonly count: number;
  readonly lanes: number;
  readonly perLane: number;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly pz: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly tau: Float32Array;
  readonly rate: Float32Array;
  readonly eta: Float32Array;
  readonly size: Float32Array;
  readonly bright: Float32Array;
  readonly shock: Float32Array;
  readonly strandKind: Uint8Array;

  private readonly uRawArr: Float32Array;
  private readonly widthBaseArr: Float32Array;
  private readonly heightBaseArr: Float32Array;
  private readonly pleatAmpArr: Float32Array;
  private readonly subLayerOffsetArr: Float32Array;

  private readonly gridData = new Float32Array(GRID_X * GRID_Y * GRID_Z * GRID_STRIDE);
  private readonly splineTable = new Float32Array(5 * (SPLINE_SAMPLES + 1) * SPLINE_STRIDE);
  private gridTick = 0;

  private readonly tmpB: Position = { x: 0, y: 0, z: 0 };
  private readonly tmpE: Position = { x: 0, y: 0, z: 0 };
  private readonly tmpU: Position = { x: 0, y: 0, z: 0 };
  private readonly tmpC0: Position = { x: 0, y: 0, z: 0 };
  private readonly tmpC1: Position = { x: 0, y: 0, z: 0 };

  constructor(lanes = 50, perLane = 56) {
    this.lanes = lanes;
    this.perLane = perLane;
    this.count = lanes * perLane;
    this.px = new Float32Array(this.count);
    this.py = new Float32Array(this.count);
    this.pz = new Float32Array(this.count);
    this.vx = new Float32Array(this.count);
    this.vy = new Float32Array(this.count);
    this.vz = new Float32Array(this.count);
    this.tau = new Float32Array(this.count);
    this.rate = new Float32Array(this.count);
    this.eta = new Float32Array(this.count);
    this.size = new Float32Array(this.count);
    this.bright = new Float32Array(this.count);
    this.shock = new Float32Array(this.count);
    this.strandKind = new Uint8Array(this.count);

    this.uRawArr = new Float32Array(this.count);
    this.widthBaseArr = new Float32Array(this.count);
    this.heightBaseArr = new Float32Array(this.count);
    this.pleatAmpArr = new Float32Array(this.count);
    this.subLayerOffsetArr = new Float32Array(this.count);
    this.initialize(0);
  }

  private updateTables(time: number): void {
    const segments = buildBiotSavartSegments(time);
    for (let iz = 0; iz < GRID_Z; iz++) {
      const z = DOMAIN_MIN.z + (iz / (GRID_Z - 1)) * (DOMAIN_MAX.z - DOMAIN_MIN.z);
      for (let iy = 0; iy < GRID_Y; iy++) {
        const y = DOMAIN_MIN.y + (iy / (GRID_Y - 1)) * (DOMAIN_MAX.y - DOMAIN_MIN.y);
        for (let ix = 0; ix < GRID_X; ix++) {
          const x = DOMAIN_MIN.x + (ix / (GRID_X - 1)) * (DOMAIN_MAX.x - DOMAIN_MIN.x);
          evaluateBiotSavartField(x, y, z, segments, this.tmpB, this.tmpE);
          evaluateCurlVelocity(x, y, z, time, this.tmpU);
          const idx = ((iz * GRID_Y + iy) * GRID_X + ix) * GRID_STRIDE;
          this.gridData[idx] = this.tmpB.x;
          this.gridData[idx + 1] = this.tmpB.y;
          this.gridData[idx + 2] = this.tmpB.z;
          this.gridData[idx + 3] = this.tmpE.x;
          this.gridData[idx + 4] = this.tmpE.y;
          this.gridData[idx + 5] = this.tmpE.z;
          this.gridData[idx + 6] = this.tmpU.x;
          this.gridData[idx + 7] = this.tmpU.y;
          this.gridData[idx + 8] = this.tmpU.z;
        }
      }
    }

    const eps = 0.005;
    for (let k = 0; k < 5; k++) {
      const baseK = k * (SPLINE_SAMPLES + 1) * SPLINE_STRIDE;
      for (let j = 0; j <= SPLINE_SAMPLES; j++) {
        const s = -1.05 + (j / SPLINE_SAMPLES) * 2.10;
        evaluateFilamentPoint(k, s, time, this.tmpC0);
        evaluateFilamentPoint(k, s + eps, time, this.tmpC1);
        let tx = (this.tmpC1.x - this.tmpC0.x) / eps;
        let ty = (this.tmpC1.y - this.tmpC0.y) / eps;
        let tz = (this.tmpC1.z - this.tmpC0.z) / eps;
        const tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen;
        ty /= tLen;
        tz /= tLen;

        let nx = -ty;
        let ny = tx;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen;
        ny /= nLen;
        const bx = -tz * ny;
        const by = tz * nx;
        const bz = tx * ny - ty * nx;
        const tipTaper = Math.pow(Math.max(0.05, Math.cos(clamp(s, -1, 1) * Math.PI * 0.48)), 0.78);

        const off = baseK + j * SPLINE_STRIDE;
        this.splineTable[off] = this.tmpC0.x;
        this.splineTable[off + 1] = this.tmpC0.y;
        this.splineTable[off + 2] = this.tmpC0.z;
        this.splineTable[off + 3] = tx;
        this.splineTable[off + 4] = ty;
        this.splineTable[off + 5] = tz;
        this.splineTable[off + 6] = nx;
        this.splineTable[off + 7] = ny;
        this.splineTable[off + 8] = bx;
        this.splineTable[off + 9] = by;
        this.splineTable[off + 10] = bz;
        this.splineTable[off + 11] = tipTaper;
        this.splineTable[off + 12] = s;
      }
    }
  }

  private initialize(time: number): void {
    this.updateTables(time);
    const currents = BIOT_SAVART_PHYSICS.filamentCurrents;
    const groupSize = Math.max(2, Math.floor(this.lanes / currents.length));
    const bh = BIOT_SAVART_PHYSICS.blackHoleCenter;
    const bhR = BIOT_SAVART_PHYSICS.blackHoleRadius;
    const bhH = BIOT_SAVART_PHYSICS.blackHoleHorizon;

    for (let l = 0; l < this.lanes; l++) {
      const k = l % currents.length;
      const localLane = Math.floor(l / currents.length);
      const isBraided = localLane % 6 === 0;
      const subLayer = (localLane % 3) - 1;
      const transit = 7.5 + ((l * 0.6180339887) % 1) * 3.0;
      const laneRate = 1 / transit;
      const laneOff = ((l * 0.6180339887) % 1) / this.perLane;

      for (let p = 0; p < this.perLane; p++) {
        const i = l * this.perLane + p;
        const h1 = hash01(l, i);
        const uRaw = clamp(((localLane + (h1 - 0.5) * 0.65) / (groupSize - 1)) * 2 - 1, -1, 1);
        const edgeBias = Math.sin(uRaw * Math.PI * 0.5);
        const streamTau = (p / this.perLane + laneOff) % 1;

        this.uRawArr[i] = uRaw;
        this.widthBaseArr[i] = edgeBias * (isBraided ? 0.16 : 0.60);
        this.heightBaseArr[i] = subLayer * 0.05;
        this.pleatAmpArr[i] = Math.sin(uRaw * Math.PI * 5);
        this.subLayerOffsetArr[i] = k * 0.85 + subLayer * 0.22;

        this.tau[i] = streamTau;
        this.rate[i] = laneRate;
        this.eta[i] = isBraided ? 1.45 + 0.45 * Math.abs(uRaw) : 0.82 + 0.42 * Math.abs(uRaw);
        this.size[i] = isBraided ? 1.05 : 0.68 + 0.72 * Math.pow(Math.abs(edgeBias), 1.4);
        this.bright[i] = isBraided ? 0.98 : 0.58 + 0.42 * Math.pow(Math.abs(edgeBias), 1.3);
        this.shock[i] = 0;
        this.strandKind[i] = isBraided ? 1 : 0;

        const pos = { x: 0, y: 0, z: 0 };
        const tan = { x: 0, y: 0, z: 0 };
        this.sampleSheetFast(i, l, streamTau, time, pos, tan);

        // Pre-curve particles inside the fixed black-hole capture radius along an analytical spiral
        // so the vortex exists at Frame 0 with zero startup hitch!
        const dx = pos.x - bh.x;
        const dy = pos.y - bh.y;
        const dist = Math.hypot(dx, dy);
        if (dist < bhR) {
          const w = Math.pow(1 - dist / bhR, 1.4);
          const pull = clamp(w * 0.55, 0, 0.72);
          const rNew = Math.max(bhH + 0.04, dist * (1 - pull));
          const twistAngle = w * 2.15;
          const angle = Math.atan2(dy, dx) + twistAngle;
          pos.x = bh.x + Math.cos(angle) * rNew;
          pos.y = bh.y + Math.sin(angle) * rNew;
          pos.z *= 1 - w * 0.4;
          const swirlSpd = 1.65 * w;
          tan.x = -Math.sin(angle) * swirlSpd + tan.x * (1 - w * 0.7);
          tan.y = Math.cos(angle) * swirlSpd + tan.y * (1 - w * 0.7);
          this.shock[i] = clamp(w * 1.9, 0, 1);
        }

        this.px[i] = pos.x;
        this.py[i] = pos.y;
        this.pz[i] = pos.z;
        this.vx[i] = tan.x;
        this.vy[i] = tan.y;
        this.vz[i] = tan.z;
      }
    }

    // Light 6-step relaxation (~3ms) settles initial accretion turbulence cleanly
    for (let s = 0; s < 6; s++) {
      this.step(s * 0.032, 0.032);
    }
  }

  private sampleSheetFast(
    i: number,
    laneId: number,
    tau: number,
    time: number,
    outAnchor: Position,
    outTan: Position,
  ): void {
    const currents = BIOT_SAVART_PHYSICS.filamentCurrents;
    const k = laneId % currents.length;
    const sign = currents[k] > 0 ? 1 : -1;
    const uFrac = sign > 0 ? tau : 1 - tau;
    const fIdx = clamp(uFrac * SPLINE_SAMPLES, 0, SPLINE_SAMPLES - 0.0001);
    const j = fIdx | 0;
    const t = fIdx - j;
    const off0 = k * (SPLINE_SAMPLES + 1) * SPLINE_STRIDE + j * SPLINE_STRIDE;
    const off1 = off0 + SPLINE_STRIDE;
    const tbl = this.splineTable;
    const w0 = 1 - t;

    const c0x = tbl[off0] * w0 + tbl[off1] * t;
    const c0y = tbl[off0 + 1] * w0 + tbl[off1 + 1] * t;
    const c0z = tbl[off0 + 2] * w0 + tbl[off1 + 2] * t;
    const tx = tbl[off0 + 3] * w0 + tbl[off1 + 3] * t;
    const ty = tbl[off0 + 4] * w0 + tbl[off1 + 4] * t;
    const tz = tbl[off0 + 5] * w0 + tbl[off1 + 5] * t;
    const nx = tbl[off0 + 6] * w0 + tbl[off1 + 6] * t;
    const ny = tbl[off0 + 7] * w0 + tbl[off1 + 7] * t;
    const bx = tbl[off0 + 8] * w0 + tbl[off1 + 8] * t;
    const by = tbl[off0 + 9] * w0 + tbl[off1 + 9] * t;
    const bz = tbl[off0 + 10] * w0 + tbl[off1 + 10] * t;
    const tipTaper = tbl[off0 + 11] * w0 + tbl[off1 + 11] * t;
    const s = tbl[off0 + 12] * w0 + tbl[off1 + 12] * t;

    const isBraided = this.strandKind[i] === 1;
    const twist = s * (isBraided ? 4.4 : 2.6) + Math.sin(s * 2.9 + time * 0.16) * 0.85 + this.subLayerOffsetArr[i];
    const ct = Math.cos(twist);
    const st = Math.sin(twist);

    const uRaw = this.uRawArr[i];
    const waveMod = 0.68 + 0.36 * Math.cos(s * 2.5 - time * 0.18 + uRaw * 1.6);
    const w = (this.widthBaseArr[i] * waveMod + this.pleatAmpArr[i] * 0.045) * tipTaper;
    const h = (this.heightBaseArr[i] + Math.cos(uRaw * Math.PI * 3 - s * 4.0) * 0.036) * tipTaper;

    const offN = w * ct - h * st;
    const offB = w * st + h * ct;
    outAnchor.x = c0x + nx * offN + bx * offB;
    outAnchor.y = c0y + ny * offN + by * offB;
    outAnchor.z = c0z + bz * offB;

    const streamSpeed = isBraided ? 0.64 : 0.50;
    outTan.x = tx * sign * streamSpeed;
    outTan.y = ty * sign * streamSpeed;
    outTan.z = tz * sign * streamSpeed;
  }

  /**
   * Advances particles continuously along the Biot-Savart flux manifolds around
   * the fixed central black-hole singularity (with optional test override `pointer`).
   */
  step(time: number, dt: number, pointer?: PointerForceState): void {
    const safeDt = clamp(dt, 0.001, 0.045);
    if ((this.gridTick++ & 3) === 0) {
      this.updateTables(time);
    }

    const useOverride = Boolean(pointer && pointer.active && pointer.strength > 0.005);
    const bhCenter = BIOT_SAVART_PHYSICS.blackHoleCenter;
    const bhX = useOverride && pointer ? pointer.x : bhCenter.x;
    const bhY = useOverride && pointer ? pointer.y : bhCenter.y;
    const bhZ = useOverride && pointer ? pointer.z : bhCenter.z;
    const bhStr = useOverride && pointer ? pointer.strength : 1.0;

    const bhRadius = BIOT_SAVART_PHYSICS.blackHoleRadius;
    const bhRadiusSq = bhRadius * bhRadius;
    const bhHorizon = BIOT_SAVART_PHYSICS.blackHoleHorizon;

    const grid = this.gridData;
    const gxScale = (GRID_X - 1) / (DOMAIN_MAX.x - DOMAIN_MIN.x);
    const gyScale = (GRID_Y - 1) / (DOMAIN_MAX.y - DOMAIN_MIN.y);
    const gzScale = (GRID_Z - 1) / (DOMAIN_MAX.z - DOMAIN_MIN.z);
    const s1 = GRID_STRIDE;
    const s2 = GRID_X * GRID_STRIDE;
    const s3 = GRID_X * GRID_Y * GRID_STRIDE;

    const anchor = { x: 0, y: 0, z: 0 };
    const tan = { x: 0, y: 0, z: 0 };
    const half = 0.5 * safeDt;
    const maxSpd = BIOT_SAVART_PHYSICS.maxSpeed;
    const maxSpdSq = maxSpd * maxSpd;

    for (let i = 0; i < this.count; i++) {
      const l = (i / this.perLane) | 0;
      let nextTau = this.tau[i] + this.rate[i] * safeDt;
      if (nextTau >= 1) {
        nextTau -= 1;
        this.tau[i] = nextTau;
        this.sampleSheetFast(i, l, nextTau, time, anchor, tan);
        this.px[i] = anchor.x;
        this.py[i] = anchor.y;
        this.pz[i] = anchor.z;
        this.vx[i] = tan.x;
        this.vy[i] = tan.y;
        this.vz[i] = tan.z;
        this.shock[i] = 0;
        continue;
      }

      this.tau[i] = nextTau;
      this.sampleSheetFast(i, l, nextTau, time, anchor, tan);

      let x = this.px[i];
      let y = this.py[i];
      let z = this.pz[i];
      let cvx = this.vx[i];
      let cvy = this.vy[i];
      let cvz = this.vz[i];

      const fx = clamp((x - DOMAIN_MIN.x) * gxScale, 0, GRID_X - 1.001);
      const fy = clamp((y - DOMAIN_MIN.y) * gyScale, 0, GRID_Y - 1.001);
      const fz = clamp((z - DOMAIN_MIN.z) * gzScale, 0, GRID_Z - 1.001);
      const ix = fx | 0;
      const iy = fy | 0;
      const iz = fz | 0;
      const tx = fx - ix;
      const ty = fy - iy;
      const tz = fz - iz;
      const wx0 = 1 - tx;
      const wy0 = 1 - ty;
      const wz0 = 1 - tz;

      const w000 = wx0 * wy0 * wz0;
      const w100 = tx * wy0 * wz0;
      const w010 = wx0 * ty * wz0;
      const w110 = tx * ty * wz0;
      const w001 = wx0 * wy0 * tz;
      const w101 = tx * wy0 * tz;
      const w011 = wx0 * ty * tz;
      const w111 = tx * ty * tz;

      const i000 = iz * s3 + iy * s2 + ix * s1;
      const i100 = i000 + s1;
      const i010 = i000 + s2;
      const i110 = i010 + s1;
      const i001 = i000 + s3;
      const i101 = i100 + s3;
      const i011 = i010 + s3;
      const i111 = i110 + s3;

      let bx = grid[i000] * w000 + grid[i100] * w100 + grid[i010] * w010 + grid[i110] * w110
        + grid[i001] * w001 + grid[i101] * w101 + grid[i011] * w011 + grid[i111] * w111;
      let by = grid[i000 + 1] * w000 + grid[i100 + 1] * w100 + grid[i010 + 1] * w010 + grid[i110 + 1] * w110
        + grid[i001 + 1] * w001 + grid[i101 + 1] * w101 + grid[i011 + 1] * w011 + grid[i111 + 1] * w111;
      let bz = grid[i000 + 2] * w000 + grid[i100 + 2] * w100 + grid[i010 + 2] * w010 + grid[i110 + 2] * w110
        + grid[i001 + 2] * w001 + grid[i101 + 2] * w101 + grid[i011 + 2] * w011 + grid[i111 + 2] * w111;

      const ex = grid[i000 + 3] * w000 + grid[i100 + 3] * w100 + grid[i010 + 3] * w010 + grid[i110 + 3] * w110
        + grid[i001 + 3] * w001 + grid[i101 + 3] * w101 + grid[i011 + 3] * w011 + grid[i111 + 3] * w111;
      const ey = grid[i000 + 4] * w000 + grid[i100 + 4] * w100 + grid[i010 + 4] * w010 + grid[i110 + 4] * w110
        + grid[i001 + 4] * w001 + grid[i101 + 4] * w101 + grid[i011 + 4] * w011 + grid[i111 + 4] * w111;
      const ez = grid[i000 + 5] * w000 + grid[i100 + 5] * w100 + grid[i010 + 5] * w010 + grid[i110 + 5] * w110
        + grid[i001 + 5] * w001 + grid[i101 + 5] * w101 + grid[i011 + 5] * w011 + grid[i111 + 5] * w111;

      const ux = grid[i000 + 6] * w000 + grid[i100 + 6] * w100 + grid[i010 + 6] * w010 + grid[i110 + 6] * w110
        + grid[i001 + 6] * w001 + grid[i101 + 6] * w101 + grid[i011 + 6] * w011 + grid[i111 + 6] * w111;
      const uy = grid[i000 + 7] * w000 + grid[i100 + 7] * w100 + grid[i010 + 7] * w010 + grid[i110 + 7] * w110
        + grid[i001 + 7] * w001 + grid[i101 + 7] * w101 + grid[i011 + 7] * w011 + grid[i111 + 7] * w111;
      const uz = grid[i000 + 8] * w000 + grid[i100 + 8] * w100 + grid[i010 + 8] * w010 + grid[i110 + 8] * w110
        + grid[i001 + 8] * w001 + grid[i101 + 8] * w101 + grid[i011 + 8] * w011 + grid[i111 + 8] * w111;

      let particleShock = this.shock[i] - safeDt * BIOT_SAVART_PHYSICS.shockDecayRate;
      if (particleShock < 0) particleShock = 0;

      let localInfluence = 0;
      let bhAx = 0;
      let bhAy = 0;
      let bhAz = 0;

      const dx = x - bhX;
      const dy = y - bhY;
      const dz = (z - bhZ) * 0.42;
      const d2 = dx * dx + dy * dy + dz * dz;

      if (d2 < bhRadiusSq) {
        const dist = Math.sqrt(d2);
        const norm = 1 - dist / bhRadius;
        const w = norm * Math.sqrt(norm) * bhStr;
        localInfluence = w * 2.3;
        if (localInfluence > 1) localInfluence = 1;
        if (localInfluence > particleShock) particleShock = localInfluence;

        const invR = 1 / (dist + 0.05);
        const rEff = (dist > bhHorizon + 0.01 ? dist : bhHorizon + 0.01) - 0.06;
        const gravMag = (BIOT_SAVART_PHYSICS.blackHoleGravityG * w) / (rEff * rEff + 0.14);
        const eyePush = dist < bhHorizon ? ((bhHorizon - dist) / bhHorizon) * 5.0 * bhStr : 0;

        bhAx += -dx * invR * gravMag + dx * invR * eyePush;
        bhAy += -dy * invR * gravMag + dy * invR * eyePush;
        bhAz += -dz * invR * gravMag * 0.45;

        const swirlMag = (BIOT_SAVART_PHYSICS.blackHoleSwirl * w) / (dist + 0.24);
        const accretionDrag = BIOT_SAVART_PHYSICS.blackHoleAccretionDrag * w;
        bhAx += -dy * swirlMag - cvx * accretionDrag;
        bhAy += dx * swirlMag - cvy * accretionDrag;
        bhAz -= cvz * accretionDrag;

        if (dist < 1.85) {
          const innerTurb = (1 - dist / 1.85) * bhStr;
          const turbAmp = BIOT_SAVART_PHYSICS.blackHoleTurbulence * innerTurb;
          bhAx += turbAmp * (Math.sin(7.8 * dy + 7.2 * time) * Math.cos(6.4 * dz - 5.2 * time));
          bhAy += turbAmp * (Math.sin(7.8 * dz - 6.8 * time) * Math.cos(6.4 * dx + 5.8 * time));
          bhAz += turbAmp * 0.65 * (Math.cos(7.2 * dx + 6.1 * time) * Math.sin(6.8 * dy - 4.8 * time));
        }

        bz += BIOT_SAVART_PHYSICS.blackHoleDipoleB * w;
      }

      this.shock[i] = particleShock;
      const release = localInfluence > particleShock * 0.92 ? localInfluence : particleShock * 0.92;
      const restoreFactor = 1 - release;
      const fluxRestore = BIOT_SAVART_PHYSICS.fluxRestoreKappa * (restoreFactor > 0.02 ? restoreFactor : 0.02);
      const dragFactor = 1 - release * 0.86;
      const drag = BIOT_SAVART_PHYSICS.fluidDragGamma * (dragFactor > 0.14 ? dragFactor : 0.14);

      const eta = this.eta[i];
      const ax = eta * (ex * 0.25) + bhAx + fluxRestore * (anchor.x - x) + drag * (tan.x + ux * 0.65 - cvx);
      const ay = eta * (ey * 0.25) + bhAy + fluxRestore * (anchor.y - y) + drag * (tan.y + uy * 0.65 - cvy);
      const az = eta * (ez * 0.25) + bhAz + fluxRestore * (anchor.z - z) + drag * (tan.z + uz * 0.65 - cvz);

      const vmx = cvx + half * ax;
      const vmy = cvy + half * ay;
      const vmz = cvz + half * az;

      const halfEta = half * eta * 0.45;
      const rtx = halfEta * bx;
      const rty = halfEta * by;
      const rtz = halfEta * bz;
      const sScale = 2 / (1 + rtx * rtx + rty * rty + rtz * rtz);
      const rsx = rtx * sScale;
      const rsy = rty * sScale;
      const rsz = rtz * sScale;

      const vpx = vmx + (vmy * rtz - vmz * rty);
      const vpy = vmy + (vmz * rtx - vmx * rtz);
      const vpz = vmz + (vmx * rty - vmy * rtx);

      cvx = vmx + (vpy * rsz - vpz * rsy) + half * ax;
      cvy = vmy + (vpz * rsx - vpx * rsz) + half * ay;
      cvz = vmz + (vpx * rsy - vpy * rsx) + half * az;

      const spdSq = cvx * cvx + cvy * cvy + cvz * cvz;
      if (spdSq > maxSpdSq) {
        const cap = maxSpd / Math.sqrt(spdSq);
        cvx *= cap;
        cvy *= cap;
        cvz *= cap;
      }

      x += cvx * safeDt;
      y += cvy * safeDt;
      z += cvz * safeDt;

      const rBoundSq = (x * x) / (4.6 * 4.6) + (y * y) / (2.4 * 2.4) + (z * z) / (1.8 * 1.8);
      if (rBoundSq > 1.1025) {
        const scaleBack = 1.05 / Math.sqrt(rBoundSq);
        x *= scaleBack;
        y *= scaleBack;
        z *= scaleBack;
      }

      this.px[i] = x;
      this.py[i] = y;
      this.pz[i] = z;
      this.vx[i] = cvx;
      this.vy[i] = cvy;
      this.vz[i] = cvz;
    }
  }
}

/**
 * Generates deterministic flow particle descriptors for SSR SVG fallback and unit verification.
 */
export function createFlowParticles(count: number): Particle[] {
  const currents = BIOT_SAVART_PHYSICS.filamentCurrents;
  const lanes = Math.max(currents.length * 4, Math.min(120, Math.round(Math.sqrt(count) * 2.0)));
  return Array.from({ length: count }, (_, index) => {
    const lane = index % lanes;
    const stepFrac = (Math.floor(index / lanes) + 0.5) / Math.max(1, Math.ceil(count / lanes));
    const stream = (stepFrac * 2 - 1) * 0.94 + (hash01(index, lane) - 0.5) * 0.015;
    const layer = (index * 0.754877666246693) % 1;
    const k = lane % currents.length;
    const pos = evaluateFilamentPoint(k, clamp(stream, -1, 1), 0, { x: 0, y: 0, z: 0 });
    return {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      longitude: ((lane / lanes) * TAU) % TAU,
      latitude: (stepFrac * TAU) % TAU,
      phase: index * 2.399963,
      stream,
      lane,
      layer,
      speed: 0.24 + layer * 0.14,
    };
  });
}

const staticSegmentsCache = new Map<number, FilamentSegment[]>();
function getSegmentsForTime(time: number): FilamentSegment[] {
  const quantized = Math.round(time * 20) / 20;
  let cached = staticSegmentsCache.get(quantized);
  if (!cached) {
    if (staticSegmentsCache.size > 32) staticSegmentsCache.clear();
    cached = buildBiotSavartSegments(quantized);
    staticSegmentsCache.set(quantized, cached);
  }
  return cached;
}

/**
 * Statelessly evaluates a particle's continuous 3D coordinate along the Biot-Savart + Boris-Lorentz
 * manifold with the fixed black-hole curve at `time`, normalized within |coord| < 2.
 */
export function deformParticle(
  particle: Particle,
  time: number,
  out: Position = { x: 0, y: 0, z: 0 },
): Position {
  const laneCount = 100;
  const laneId = Math.abs(Math.round(particle.lane ?? (particle.longitude / TAU) * laneCount)) % laneCount;
  const baseTau = particle.stream !== undefined
    ? clamp((particle.stream + 1.05) / 2.10, 0.01, 0.99)
    : clamp(particle.latitude / TAU, 0.01, 0.99);
  const idx = Math.abs(Math.round(particle.phase / 2.399963));
  const simTime = ((time % 120) + 120) % 120;
  const fieldTime = simTime * 0.65;

  const speed = particle.speed ?? 0.34;
  const rawTau = (baseTau + time * speed * 0.34) % 1;
  const streamTau = rawTau < 0 ? rawTau + 1 : rawTau;

  const pos: Position = { x: 0, y: 0, z: 0 };
  const tan: Position = { x: 0, y: 0, z: 0 };
  const meta: SheetMeta = { eta: 1, size: 1, bright: 1, strandKind: 0 };
  evaluateSheetAnchorDirect(laneId, laneCount, streamTau, idx, fieldTime, pos, tan, meta);

  const vel: Position = { x: tan.x, y: tan.y, z: tan.z };
  const anchor: Position = { x: pos.x, y: pos.y, z: pos.z };
  const segments = getSegmentsForTime(fieldTime);
  const B: Position = { x: 0, y: 0, z: 0 };
  const E: Position = { x: 0, y: 0, z: 0 };
  const U: Position = { x: 0, y: 0, z: 0 };
  const rot: Position = { x: 0, y: 0, z: 0 };

  const bh = BIOT_SAVART_PHYSICS.blackHoleCenter;
  const bhR = BIOT_SAVART_PHYSICS.blackHoleRadius;
  const dx = pos.x - bh.x;
  const dy = pos.y - bh.y;
  const dist = Math.hypot(dx, dy);
  if (dist < bhR) {
    const w = Math.pow(1 - dist / bhR, 1.4);
    const rNew = Math.max(BIOT_SAVART_PHYSICS.blackHoleHorizon + 0.04, dist * (1 - clamp(w * 0.55, 0, 0.72)));
    const angle = Math.atan2(dy, dx) + w * 2.15;
    pos.x = bh.x + Math.cos(angle) * rNew;
    pos.y = bh.y + Math.sin(angle) * rNew;
  }

  const steps = 3;
  const dt = 0.04;
  const half = 0.5 * dt;
  const restore = BIOT_SAVART_PHYSICS.fluxRestoreKappa;
  const drag = BIOT_SAVART_PHYSICS.fluidDragGamma;

  for (let s = 0; s < steps; s++) {
    evaluateBiotSavartField(pos.x, pos.y, pos.z, segments, B, E);
    evaluateCurlVelocity(pos.x, pos.y, pos.z, fieldTime, U);
    const ax = meta.eta * (E.x * 0.25) + restore * (anchor.x - pos.x) + drag * (tan.x + U.x * 0.65 - vel.x);
    const ay = meta.eta * (E.y * 0.25) + restore * (anchor.y - pos.y) + drag * (tan.y + U.y * 0.65 - vel.y);
    const az = meta.eta * (E.z * 0.25) + restore * (anchor.z - pos.z) + drag * (tan.z + U.z * 0.65 - vel.z);

    borisMagneticRotate(vel.x + half * ax, vel.y + half * ay, vel.z + half * az, B.x * 0.45, B.y * 0.45, B.z * 0.45, meta.eta, dt, rot);
    vel.x = rot.x + half * ax;
    vel.y = rot.y + half * ay;
    vel.z = rot.z + half * az;
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;
    pos.z += vel.z * dt;
  }

  const rBound = Math.hypot(pos.x / 4.2, pos.y / 2.2, pos.z / 1.6);
  if (rBound > 1) {
    pos.x /= rBound;
    pos.y /= rBound;
    pos.z /= rBound;
  }

  out.x = pos.x / 2.35;
  out.y = pos.y / 2.35;
  out.z = pos.z / 2.35;
  return out;
}

/**
 * Local projected black-hole perturbation helper.
 */
export function displaceFromPointer<T extends { x: number; y: number; z: number; scale: number }>(
  point: T,
  pointerX: number,
  pointerY: number,
  strength: number,
  out?: T,
): T {
  const dx = point.x - pointerX;
  const dy = point.y - pointerY;
  const squared = dx * dx + dy * dy;
  const radius = 320;
  if (squared >= radius * radius || strength <= 0) return point;

  const distance = Math.sqrt(squared);
  const falloff = 1 - distance / radius;
  const gravity = falloff * falloff * Math.exp(-distance / (radius * 0.85)) * strength;
  const depth = clamp((point.z + 1.5) / 3, 0.25, 1);
  const inward = Math.min(0.72, gravity * 0.52 * depth);
  const swirl = gravity * 0.85 * depth;
  const result = out ?? { ...point };
  result.x = point.x - dx * inward - dy * swirl;
  result.y = point.y - dy * inward + dx * swirl;
  result.z = point.z;
  result.scale = point.scale;
  if (distance < 0.01) result.x += gravity * 6;
  return result;
}
