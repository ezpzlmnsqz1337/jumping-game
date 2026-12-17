import * as BABYLON from '@babylonjs/core';

export interface SpringArmConfig {
  /** Gap kept between the camera and an obstructing surface. */
  clearance: number;
  /** Closest the camera may get to the target before stopping (near-plane floor). */
  minRadius: number;
  /** Below this safe radius the arm starts tilting toward top-down. */
  comfortRadius: number;
  /** Most top-down beta the arm will tilt to. */
  minBeta: number;
  /** Maximum beta reduction applied when fully squeezed. */
  maxTilt: number;
  /** Damping time constant for the top-down tilt, in seconds. */
  betaTau: number;
  /** Damping time constant for easing the arm back out, in seconds. */
  pushOutTau: number;
  /** Continuous clearance time required before easing back out, in seconds. */
  pushOutDelay: number;
  /** Extra clearance needed before easing back out (prevents oscillation). */
  pushOutMargin: number;
}

export const DEFAULT_SPRING_ARM_CONFIG: SpringArmConfig = {
  clearance: 0.35,
  minRadius: 0.35,
  comfortRadius: 2.2,
  minBeta: 0.28,
  maxTilt: 0.9,
  betaTau: 0.09,
  pushOutTau: 0.25,
  pushOutDelay: 0.18,
  pushOutMargin: 0.12,
};

export interface SpringArmUpdateParams {
  alpha: number;
  beta: number;
  radius: number;
  dt: number;
  /**
   * Returns the distance to the first obstruction along `direction` within
   * `maxDistance`, or null when the path is clear.
   */
  probe: (direction: BABYLON.Vector3, maxDistance: number) => number | null;
}

export interface SpringArmPose {
  beta: number;
  radius: number;
}

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** Frame-rate independent exponential damping factor. */
export const damp = (dt: number, tau: number) =>
  1 - Math.exp(-Math.max(0, dt) / Math.max(tau, 1e-4));

export const shortestAngleDelta = (from: number, to: number) => {
  const twoPi = Math.PI * 2;
  let delta = (to - from) % twoPi;
  if (delta > Math.PI) delta -= twoPi;
  if (delta < -Math.PI) delta += twoPi;
  return delta;
};

/** Unit vector from the orbit target toward the camera pose. */
export const orbitDirection = (alpha: number, beta: number) => {
  const sinBeta = Math.sin(beta);
  return new BABYLON.Vector3(Math.cos(alpha) * sinBeta, Math.cos(beta), Math.sin(alpha) * sinBeta);
};

const yawMatrix = new BABYLON.Matrix();

/** Yaw of the player mesh, matching the old FollowCamera's convention. */
export const targetYawFromQuaternion = (rotation: BABYLON.Quaternion) => {
  rotation.toRotationMatrix(yawMatrix);
  return Math.atan2(yawMatrix.m[8], yawMatrix.m[10]);
};

/** ArcRotate alpha that places the camera directly behind a target with `yaw`. */
export const followAlphaForYaw = (yaw: number) => Math.PI / 2 - yaw;

export class SpringArm {
  private readonly config: SpringArmConfig;
  private effectiveBeta: number;
  private effectiveRadius: number;
  private clearTime = 0;
  private lastDesiredRadius: number;

  constructor(
    config: SpringArmConfig = DEFAULT_SPRING_ARM_CONFIG,
    initialBeta = 1.1,
    initialRadius = 5
  ) {
    this.config = config;
    this.effectiveBeta = initialBeta;
    this.effectiveRadius = initialRadius;
    this.lastDesiredRadius = initialRadius;
  }

  get beta() {
    return this.effectiveBeta;
  }

  get radius() {
    return this.effectiveRadius;
  }

  reset(beta: number, radius: number) {
    this.effectiveBeta = beta;
    this.effectiveRadius = radius;
    this.lastDesiredRadius = radius;
    this.clearTime = 0;
  }

  update({ alpha, beta, radius, dt, probe }: SpringArmUpdateParams): SpringArmPose {
    const safeDt = clamp(dt, 0, 0.1);
    const radiusChanged = Math.abs(radius - this.lastDesiredRadius) > 1e-4;
    this.lastDesiredRadius = radius;

    // 1. Probe along the desired pose to decide how squeezed we are.
    const desiredDirection = orbitDirection(alpha, beta);
    const desiredHit = probe(desiredDirection, radius);
    const desiredSafe =
      desiredHit === null
        ? radius
        : Math.max(0, Math.min(radius, desiredHit - this.config.clearance));

    let targetBeta = beta;
    if (desiredHit !== null && desiredSafe < this.config.comfortRadius) {
      const squeeze = clamp(
        (this.config.comfortRadius - desiredSafe) /
          Math.max(this.config.comfortRadius - this.config.minRadius, 1e-3),
        0,
        1
      );
      targetBeta = Math.max(this.config.minBeta, beta - this.config.maxTilt * squeeze);
      targetBeta = Math.min(targetBeta, beta);
    }

    const betaFloor = Math.min(this.config.minBeta, beta);
    this.effectiveBeta += (targetBeta - this.effectiveBeta) * damp(safeDt, this.config.betaTau);
    this.effectiveBeta = clamp(this.effectiveBeta, betaFloor, beta);

    // 2. Resolve the spring arm along the effective (possibly tilted) direction.
    const effectiveDirection = orbitDirection(alpha, this.effectiveBeta);
    const hit = probe(effectiveDirection, radius);
    const allowed =
      hit === null ? radius : Math.max(0, Math.min(radius, hit - this.config.clearance));
    const clampedAllowed = Math.max(this.config.minRadius, allowed);

    if (clampedAllowed < this.effectiveRadius) {
      // Pull in immediately: a frame of wall clipping is worse than a quick tuck.
      this.effectiveRadius = clampedAllowed;
      this.clearTime = 0;
    } else if (hit === null && radiusChanged) {
      // User zoomed; no obstruction, so track the new zoom immediately.
      this.effectiveRadius = radius;
      this.clearTime = 0;
    } else if (clampedAllowed > this.effectiveRadius + this.config.pushOutMargin) {
      this.clearTime += safeDt;
      if (this.clearTime >= this.config.pushOutDelay) {
        // Ease out slowly only after clearance has held (hysteresis).
        this.effectiveRadius +=
          (clampedAllowed - this.effectiveRadius) * damp(safeDt, this.config.pushOutTau);
      }
    } else {
      this.clearTime = 0;
    }

    this.effectiveRadius = clamp(
      this.effectiveRadius,
      Math.min(this.config.minRadius, radius),
      radius
    );

    return { beta: this.effectiveBeta, radius: this.effectiveRadius };
  }
}
