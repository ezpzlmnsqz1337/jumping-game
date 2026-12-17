import * as BABYLON from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPRING_ARM_CONFIG,
  SpringArm,
  damp,
  followAlphaForYaw,
  orbitDirection,
  shortestAngleDelta,
  targetYawFromQuaternion,
} from './camera-rig';

const wallPlaneProbe = (wallZ: number) => (direction: BABYLON.Vector3, maxDistance: number) => {
  if (direction.z <= 0) return null;
  const distance = wallZ / direction.z;
  return distance > 0 && distance <= maxDistance ? distance : null;
};

const runFrames = (
  arm: SpringArm,
  frames: number,
  dt: number,
  probe: (direction: BABYLON.Vector3, maxDistance: number) => number | null,
  alpha = Math.PI / 2,
  beta = 1.1,
  radius = 5
) => {
  for (let i = 0; i < frames; i++) {
    arm.update({ alpha, beta, radius, dt, probe });
  }
  return { beta: arm.beta, radius: arm.radius };
};

describe('camera rig math', () => {
  it('damp_isFrameRateIndependent', () => {
    const at60 = Math.pow(1 - damp(1 / 60, 0.2), 60);
    const at144 = Math.pow(1 - damp(1 / 144, 0.2), 144);
    expect(at144).toBeCloseTo(at60, 2);
  });

  it('shortestAngleDelta_wrapsAcrossZero', () => {
    expect(shortestAngleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2, 5);
  });

  it('followAlphaForYaw_placesCameraBehindTarget', () => {
    const alpha = followAlphaForYaw(0);
    const direction = orbitDirection(alpha, Math.PI / 2);
    expect(direction.x).toBeCloseTo(0, 5);
    expect(direction.z).toBeCloseTo(1, 5);
  });

  it('targetYawFromQuaternion_matchesRotationYaw', () => {
    const rotation = BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, Math.PI / 2);
    expect(targetYawFromQuaternion(rotation)).toBeCloseTo(Math.PI / 2, 4);
  });
});

describe('SpringArm obstruction handling', () => {
  it('midDistanceWall_settlesWithoutOscillating', () => {
    const arm = new SpringArm(DEFAULT_SPRING_ARM_CONFIG, 1.1, 5);
    const probe = wallPlaneProbe(2.5);
    const radii: number[] = [];
    for (let i = 0; i < 240; i++) {
      arm.update({ alpha: Math.PI / 2, beta: 1.1, radius: 5, dt: 1 / 60, probe });
      radii.push(arm.radius);
    }
    const tail = radii.slice(-60);
    const spread = Math.max(...tail) - Math.min(...tail);
    expect(spread).toBeLessThan(0.01);
  });

  it('nearWall_tiltsTowardTopDownInsteadOfGoingThrough', () => {
    const arm = new SpringArm(DEFAULT_SPRING_ARM_CONFIG, 1.1, 5);
    const probe = wallPlaneProbe(1.0);
    const pose = runFrames(arm, 180, 1 / 60, probe);
    expect(pose.beta).toBeLessThan(1.1);
    expect(pose.beta).toBeGreaterThanOrEqual(DEFAULT_SPRING_ARM_CONFIG.minBeta);
    expect(pose.radius).toBeGreaterThanOrEqual(DEFAULT_SPRING_ARM_CONFIG.minRadius);
  });

  it('wallClears_easesOutOnlyAfterDwellDelay', () => {
    const arm = new SpringArm(DEFAULT_SPRING_ARM_CONFIG, 1.1, 5);
    const wallProbe = wallPlaneProbe(2.5);
    runFrames(arm, 120, 1 / 60, wallProbe);
    const collapsed = arm.radius;
    const clearProbe = () => null;

    runFrames(arm, 4, 1 / 60, clearProbe);
    expect(arm.radius).toBeCloseTo(collapsed, 4);

    runFrames(arm, 120, 1 / 60, clearProbe);
    expect(arm.radius).toBeGreaterThan(collapsed + 0.5);
  });

  it('zoomChange_withClearPath_tracksImmediately', () => {
    const arm = new SpringArm(DEFAULT_SPRING_ARM_CONFIG, 1.1, 5);
    const clearProbe = () => null;
    arm.update({ alpha: 0, beta: 1.1, radius: 7, dt: 1 / 60, probe: clearProbe });
    expect(arm.radius).toBe(7);
  });
});
