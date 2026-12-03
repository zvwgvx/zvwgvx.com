import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIOT_SAVART_PHYSICS,
  BiotSavartSimulation,
  borisMagneticRotate,
  buildBiotSavartSegments,
  createFlowParticles,
  deformParticle,
  displaceFromPointer,
  evaluateBiotSavartField,
  evaluateCurlVelocity,
} from '../../src/scripts/particle-field.ts';

const point = (x, y, z, longitude, latitude, phase = 0) => ({ x, y, z, longitude, latitude, phase });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('flow particles are deterministic and form a bounded, evolving volume', () => {
  const particles = createFlowParticles(250);
  assert.equal(particles.length, 250);
  assert.deepEqual(particles, createFlowParticles(250));
  let moving = 0;
  for (const particle of particles) {
    const a = deformParticle(particle, 0);
    const b = deformParticle(particle, 2);
    if (distance(a, b) > 0.05) moving++;
    for (const t of [0, 2, 19, 1000]) {
      const out = {};
      assert.equal(deformParticle(particle, t, out), out);
      for (const value of Object.values(out)) assert.ok(Number.isFinite(value) && Math.abs(value) < 2);
    }
  }
  assert.ok(moving > particles.length * 0.9);
});

test('pointer projection supports in-place updates without invalidating depth', () => {
  const p = { x: 325, y: 305, z: 0.6, scale: 1.3 };
  assert.equal(displaceFromPointer(p, 310, 290, 1, p), p);
  assert.equal(p.z, 0.6);
  assert.equal(p.scale, 1.3);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('particle geometry expands and contracts rather than only rotating rigidly', () => {
  const p = point(1, 0.2, 0.3, 0.4, 1.2);
  const radii = Array.from({ length: 100 }, (_, i) => distance(deformParticle(p, i / 10), { x: 0, y: 0, z: 0 }));
  assert.ok(Math.max(...radii) - Math.min(...radii) > 0.15);
  const q = point(-0.6, 0.7, -0.3, 2.7, 0.5, 1.8);
  assert.ok(Math.abs(distance(deformParticle(p, 0), deformParticle(q, 0)) - distance(deformParticle(p, 1.5), deformParticle(q, 1.5))) > 0.02);
});

test('deformation remains finite, bounded and does not mutate source particles', () => {
  const p = Object.freeze(point(0.6, 1.1, -0.5, 2.8, 0.7, 12));
  for (const time of [0, 1, 10, 100, 10000]) {
    const result = deformParticle(p, time);
    for (const value of Object.values(result)) assert.ok(Number.isFinite(value) && Math.abs(value) < 2);
  }
  assert.equal(p.x, 0.6);
});

test('local pointer black-hole pulls near particles inward and swirls them, preserving distant particles', () => {
  const p = { x: 330, y: 290, z: 0.8, scale: 1.2 };
  assert.equal(displaceFromPointer(p, 310, 290, 0), p);
  assert.equal(displaceFromPointer(p, 10, 10, 1), p);
  const moved = displaceFromPointer(p, 310, 290, 1);
  assert.ok(moved.x < p.x, 'Expected inward gravitational pull toward pointer');
  assert.ok(moved.y > p.y, 'Expected tangential frame-dragging swirl');
  assert.equal(moved.scale, p.scale);
  assert.equal(moved.z, p.z);
});

test('incompressible curl velocity field satisfies div(u) = 0 everywhere', () => {
  const eps = 1e-5;
  const samples = [
    [0.2, -0.3, 0.4, 0],
    [-1.1, 0.7, -0.5, 2.5],
    [1.4, 0.2, 0.8, 9.1],
  ];
  for (const [x, y, z, t] of samples) {
    const dux = (evaluateCurlVelocity(x + eps, y, z, t).x - evaluateCurlVelocity(x - eps, y, z, t).x) / (2 * eps);
    const duy = (evaluateCurlVelocity(x, y + eps, z, t).y - evaluateCurlVelocity(x, y - eps, z, t).y) / (2 * eps);
    const duz = (evaluateCurlVelocity(x, y, z + eps, t).z - evaluateCurlVelocity(x, y, z - eps, t).z) / (2 * eps);
    assert.ok(Math.abs(dux + duy + duz) < 1e-8, `Expected divergence-free field, got ${dux + duy + duz}`);
  }
});

test('Boris magnetic rotation preserves kinetic energy |v+| === |v-|', () => {
  const vx = 0.42, vy = -0.31, vz = 0.58;
  const speedBefore = Math.hypot(vx, vy, vz);
  const rotated = borisMagneticRotate(vx, vy, vz, 0.9, -1.4, 0.75, 1.35, 0.03);
  const speedAfter = Math.hypot(rotated.x, rotated.y, rotated.z);
  assert.ok(Math.abs(speedAfter - speedBefore) < 1e-12);
});

test('regularized Biot-Savart magnetic field decays with distance from filaments', () => {
  const segments = buildBiotSavartSegments(0);
  const near = evaluateBiotSavartField(0.1, 0.1, 0.1, segments);
  const far = evaluateBiotSavartField(12, 12, 12, segments);
  const nearMag = Math.hypot(
    near.B.x - BIOT_SAVART_PHYSICS.guideField.x,
    near.B.y - BIOT_SAVART_PHYSICS.guideField.y,
    near.B.z - BIOT_SAVART_PHYSICS.guideField.z,
  );
  const farMag = Math.hypot(
    far.B.x - BIOT_SAVART_PHYSICS.guideField.x,
    far.B.y - BIOT_SAVART_PHYSICS.guideField.y,
    far.B.z - BIOT_SAVART_PHYSICS.guideField.z,
  );
  assert.ok(nearMag > 0.1);
  assert.ok(farMag < nearMag * 0.02);
});

test('BiotSavartSimulation steps deterministically with fixed central black-hole pull and shock activation', () => {
  const simA = new BiotSavartSimulation(40, 25);
  const simB = new BiotSavartSimulation(40, 25);
  const simC = new BiotSavartSimulation(40, 25);
  assert.equal(simA.count, 1000);

  const bh = BIOT_SAVART_PHYSICS.blackHoleCenter;
  const shiftedCenter = { active: true, x: -1.15, y: -0.35, z: 0.0, vx: 0, vy: 0, vz: 0, strength: 1 };
  for (let step = 0; step < 30; step++) {
    const t = step * 0.022;
    simA.step(t, 0.022);
    simB.step(t, 0.022, shiftedCenter);
    simC.step(t, 0.022);
  }

  let shifted = 0;
  let pulledCloser = 0;
  let coreExcited = 0;
  for (let i = 0; i < simA.count; i++) {
    assert.ok(Number.isFinite(simA.px[i]) && Math.abs(simA.px[i]) < 5.5);
    assert.ok(Number.isFinite(simA.py[i]) && Math.abs(simA.py[i]) < 3.5);
    assert.ok(Number.isFinite(simA.pz[i]) && Math.abs(simA.pz[i]) < 2.5);
    assert.equal(simA.px[i], simC.px[i]);
    assert.equal(simA.py[i], simC.py[i]);
    assert.equal(simA.pz[i], simC.pz[i]);
    assert.ok(Number.isFinite(simB.px[i]) && Number.isFinite(simB.py[i]) && Number.isFinite(simB.pz[i]));
    if (simA.shock[i] > 0.08 && Math.hypot(simA.px[i] - bh.x, simA.py[i] - bh.y) < BIOT_SAVART_PHYSICS.blackHoleRadius) {
      coreExcited++;
    }
    if (Math.hypot(simA.px[i] - simB.px[i], simA.py[i] - simB.py[i], simA.pz[i] - simB.pz[i]) > 0.02) {
      shifted++;
      const dA = Math.hypot(simA.px[i] - shiftedCenter.x, simA.py[i] - shiftedCenter.y);
      const dB = Math.hypot(simB.px[i] - shiftedCenter.x, simB.py[i] - shiftedCenter.y);
      if (dB < dA) pulledCloser++;
    }
  }
  assert.ok(coreExcited > 60, `Expected fixed black-hole core to excite particles continuously, coreExcited=${coreExcited}`);
  assert.ok(shifted > 80, `Expected relocated black hole to perturb particles, shifted=${shifted}`);
  assert.ok(pulledCloser > shifted * 0.45, `Expected inward gravitational pull toward active singularity, pulledCloser=${pulledCloser}/${shifted}`);
});
