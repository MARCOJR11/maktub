import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mulberry32,
  sampleHeartPoint,
  heartbeatPulse,
  heartbeatWaveProgress,
  computeHeartMorphState,
  computePhotoTimeline,
  computeSpiralOffset,
  computeOrbitPlacements,
  computePortraitFrameSize,
  getParticleCounts,
} from './heartMath';

test('getParticleCounts matches mobile and desktop spec', () => {
  assert.deepEqual(getParticleCounts(true), { heartCount: 3500, photoCount: 12000 });
  assert.deepEqual(getParticleCounts(false), { heartCount: 12000, photoCount: 30000 });
});

test('sampleHeartPoint produces finite bounded symmetric 3D heart coordinates', () => {
  const rand = mulberry32(42);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < 600; i++) {
    const p = sampleHeartPoint(rand, 1);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  assert.ok(maxX > 1.0 && minX < -1.0);
  assert.ok(maxY > 1.0 && minY < -1.0);
  assert.ok(Math.abs(maxX + minX) < 0.35, 'Heart should be balanced horizontally');
});

test('heartbeatPulse exhibits double-beat (lub-dub) followed by pause', () => {
  const lub = heartbeatPulse(0.14);
  const valley = heartbeatPulse(0.24);
  const dub = heartbeatPulse(0.33);
  const rest = heartbeatPulse(0.95);

  assert.ok(lub > 0.9, `Expected strong lub peak, got ${lub}`);
  assert.ok(dub > 0.65 && dub < lub, `Expected softer dub peak, got ${dub}`);
  assert.ok(valley < dub && valley < lub, 'Expected dip between lub and dub');
  assert.ok(rest < 0.05, `Expected calm pause between beats, got ${rest}`);

  const waveEarly = heartbeatWaveProgress(0.15);
  const waveLate = heartbeatWaveProgress(0.8);
  assert.ok(waveLate > waveEarly && waveLate <= 1);
});

test('computeHeartMorphState gathers in 3-4s, shows MAFTUNA, then returns to heart', () => {
  const start = computeHeartMorphState(0);
  assert.equal(start.mode, 'gather');
  assert.equal(start.scatterFactor, 1);

  const midGather = computeHeartMorphState(1.7);
  assert.equal(midGather.mode, 'gather');
  assert.ok(midGather.scatterFactor > 0 && midGather.scatterFactor < 0.5);

  const gathered = computeHeartMorphState(4.0);
  assert.equal(gathered.mode, 'heart');
  assert.equal(gathered.scatterFactor, 0);
  assert.equal(gathered.nameFactor, 0);

  const showingName = computeHeartMorphState(9.2);
  assert.equal(showingName.mode, 'name');
  assert.equal(showingName.nameFactor, 1);

  const backToHeart = computeHeartMorphState(14.0);
  assert.equal(backToHeart.mode, 'settled');
  assert.equal(backToHeart.nameFactor, 0);
});

test('computePhotoTimeline spins, spirals, reforms photo over 3s, and reveals frame', () => {
  const s1 = computePhotoTimeline(0.3);
  const s2 = computePhotoTimeline(1.8);
  assert.equal(s1.phase, 'spinning');
  assert.ok(s2.spinSpeed > s1.spinSpeed, 'Spin speed must accelerate');

  const sp = computePhotoTimeline(2.8);
  assert.equal(sp.phase, 'spiral');
  assert.ok(sp.spiralFactor > 0.5);

  const formingStart = computePhotoTimeline(3.5);
  const formingEnd = computePhotoTimeline(6.35);
  assert.equal(formingStart.phase, 'forming');
  assert.ok(formingEnd.photoFormFactor > 0.95);
  assert.equal(formingEnd.photoOverlayAlpha, 0);

  const revealed = computePhotoTimeline(8.0);
  assert.equal(revealed.phase, 'revealed');
  assert.equal(revealed.photoOverlayAlpha, 1);
  assert.equal(revealed.spiralFactor, 0);
});

test('computeSpiralOffset returns base point when spiralFactor is 0 and scatters when 1', () => {
  const p0 = computeSpiralOffset(1, 0.5, 0.2, 0.7, 0.5, 0, 1.0);
  assert.equal(p0.x, 1);
  assert.equal(p0.y, 0.5);
  assert.equal(p0.z, 0.2);

  const p1 = computeSpiralOffset(1, 0.5, 0.2, 0.7, 0.5, 1, 1.0);
  const d0 = Math.hypot(1, 0.5, 0.2);
  const d1 = Math.hypot(p1.x, p1.y, p1.z);
  assert.ok(d1 > d0 + 1.5, 'Spiral should scatter particles outward');
});

test('computeOrbitPlacements keeps all phrases strictly inside 360px viewport', () => {
  const placements = computeOrbitPlacements(8, 0.35, 360, 740);
  assert.equal(placements.length, 8);
  for (const p of placements) {
    assert.ok(Math.abs(p.x) <= 130, `Label x=${p.x} exceeds safe 360px margin`);
    assert.ok(p.opacity >= 0.2 && p.opacity <= 1);
    assert.ok(p.scale >= 0.7 && p.scale <= 1.0);
  }
});

test('computePortraitFrameSize preserves aspect ratio and fits 360px mobile screen', () => {
  const natW = 1080;
  const natH = 1920;
  const mobile = computePortraitFrameSize(natW, natH, 360, 740);
  const desktop = computePortraitFrameSize(natW, natH, 1440, 900);

  const targetRatio = natW / natH;
  assert.ok(Math.abs(mobile.width / mobile.height - targetRatio) < 0.02);
  assert.ok(Math.abs(desktop.width / desktop.height - targetRatio) < 0.02);
  assert.ok(mobile.width <= 308, 'Must leave horizontal frame & margin on 360px screen');
  assert.ok(mobile.height <= 460, 'Must fit vertically with caption on 740px screen');
});
