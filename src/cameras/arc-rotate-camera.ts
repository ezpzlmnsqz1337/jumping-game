import * as BABYLON from '@babylonjs/core';
import { AutomaticCamera } from './automatic-camera';
import {
  DEFAULT_SPRING_ARM_CONFIG,
  SpringArm,
  damp,
  followAlphaForYaw,
  shortestAngleDelta,
  targetYawFromQuaternion,
} from './camera-rig';

export interface ArcRotateCameraOptions {
  alpha: number;
  beta: number;
  radius: number;
  position: BABYLON.Vector3;
  lockedTarget?: BABYLON.AbstractMesh;
}

const FOLLOW_ALPHA_TAU = 0.13;
const AUTO_MOVE_TAU = 0.13;

export class MyArcRotateCamera extends BABYLON.ArcRotateCamera implements AutomaticCamera {
  movingToTarget: boolean = false;
  targetAlpha: number = 0;
  targetBeta: number = 0;
  targetRadius: number = 0;

  automaticCameraEnabled: boolean = true;
  followModeEnabled: boolean = false;
  followTargetMovingCheck?: () => boolean;

  private followSuspended = false;
  private editorMode = false;
  private readonly springArm = new SpringArm(DEFAULT_SPRING_ARM_CONFIG);
  private effectiveBeta: number;
  private effectiveRadius: number;
  private lastRenderedEffectiveBeta = Number.NaN;
  private lastRenderedEffectiveRadius = Number.NaN;

  constructor(name: string, opts: ArcRotateCameraOptions, scene: BABYLON.Scene) {
    super(name, opts.alpha, opts.beta, opts.radius, opts.position, scene);
    this.useAutoRotationBehavior = true;
    this.wheelDeltaPercentage = 0.004;
    this.speed = 0.1;
    this.angularSensibilityX = 2200;
    this.angularSensibilityY = 2200;
    this.allowUpsideDown = false;
    this.lowerRadiusLimit = 2;
    this.upperRadiusLimit = 100;
    this.lowerBetaLimit = 0.15;
    this.upperBetaLimit = Math.PI / 2;

    // Collision is handled by the spring arm, not the stock collision coordinator.
    this.checkCollisions = false;
    this.minZ = 0.05;

    this.attachControl(true);

    const keyboardInput = this.inputs.attached['keyboard'] as
      | { angularSpeed?: number; zoomingSensibility?: number }
      | undefined;
    if (keyboardInput) {
      keyboardInput.angularSpeed = 0.0035;
      keyboardInput.zoomingSensibility = 60;
    }

    this.effectiveBeta = opts.beta;
    this.effectiveRadius = opts.radius;
    this.springArm.reset(opts.beta, opts.radius);
  }

  setFollowMode(enabled: boolean) {
    if (this.followModeEnabled === enabled) return;
    this.followModeEnabled = enabled;
    this.followSuspended = false;
    if (enabled) {
      this.movingToTarget = false;
      this.inertialAlphaOffset = 0;
    }
  }

  /** Editor edit mode suspends follow steering without changing the user setting. */
  setEditorMode(enabled: boolean) {
    this.editorMode = enabled;
  }

  get isFollowActive() {
    return this.followModeEnabled && !this.editorMode && Boolean(this.lockedTarget);
  }

  setMoveToTarget(targetAlpha: number, targetBeta: number, targetRadius: number, _speed: number) {
    if (!this.automaticCameraEnabled) return;
    // Follow mode ignores camera triggers by design.
    if (this.followModeEnabled) return;
    this.targetAlpha = targetAlpha % (Math.PI * 2);
    this.targetBeta = targetBeta;
    this.targetRadius = targetRadius;
    this.movingToTarget = true;
  }

  getShortestAngularDelta(from: number, to: number) {
    return shortestAngleDelta(from, to);
  }

  private getDeltaSeconds() {
    const dt = this.getScene().getEngine().getDeltaTime() / 1000;
    return Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
  }

  private isFollowTargetMoving() {
    if (this.followTargetMovingCheck) return this.followTargetMovingCheck();
    const target = this.lockedTarget;
    const body = target?.physicsBody;
    if (!body) return false;
    const velocity = body.getLinearVelocity();
    return Math.hypot(velocity.x, velocity.z) > 0.05;
  }

  private steerFollow(dt: number) {
    const target = this.lockedTarget;
    if (!target) return;
    const yaw = targetYawFromQuaternion(target.absoluteRotationQuaternion);
    const targetAlpha = followAlphaForYaw(yaw);
    const delta = shortestAngleDelta(this.alpha, targetAlpha);
    this.alpha += delta * damp(dt, FOLLOW_ALPHA_TAU);
  }

  moveToTarget(dt = this.getDeltaSeconds()) {
    if (!this.automaticCameraEnabled) {
      this.movingToTarget = false;
      return;
    }
    if (this.followModeEnabled) {
      this.movingToTarget = false;
      return;
    }
    if (!this.movingToTarget) return;

    if (this.alpha < 0) this.alpha = Math.PI * 2 + this.alpha;
    if (this.alpha > Math.PI * 2) this.alpha = this.alpha % (Math.PI * 2);

    const factor = Math.min(0.35, damp(dt, AUTO_MOVE_TAU));

    const alphaDelta = shortestAngleDelta(this.alpha, this.targetAlpha);
    const betaDelta = this.targetBeta - this.beta;
    const radiusDelta = this.targetRadius - this.radius;

    this.alpha += alphaDelta * factor;
    this.beta += betaDelta * factor;
    this.radius += radiusDelta * factor;

    if (Math.abs(alphaDelta) < 0.001) {
      this.alpha = this.targetAlpha;
    }
    if (Math.abs(betaDelta) < 0.001) {
      this.beta = this.targetBeta;
    }
    if (Math.abs(radiusDelta) < 0.01) {
      this.radius = this.targetRadius;
    }

    if (
      Math.abs(alphaDelta) < 0.001 &&
      Math.abs(betaDelta) < 0.001 &&
      Math.abs(radiusDelta) < 0.01
    ) {
      this.movingToTarget = false;
    }
  }

  private probeObstacle(direction: BABYLON.Vector3, maxDistance: number): number | null {
    const origin = this._getTargetPosition();
    const ray = new BABYLON.Ray(origin, direction, maxDistance);
    const hit = this.getScene().pickWithRay(
      ray,
      mesh => mesh.name === 'wall' || mesh.name === 'ground'
    );
    if (!hit?.hit || hit.distance === null || hit.distance === undefined) return null;
    return hit.distance;
  }

  _checkInputs() {
    const alphaBeforeInput = this.alpha;
    super._checkInputs();
    const dt = this.getDeltaSeconds();

    const manualAlphaChange = Math.abs(shortestAngleDelta(alphaBeforeInput, this.alpha)) > 1e-4;

    if (this.isFollowActive) {
      if (manualAlphaChange) {
        this.followSuspended = true;
      } else if (this.isFollowTargetMoving()) {
        if (this.followSuspended) {
          this.inertialAlphaOffset = 0;
        }
        this.followSuspended = false;
      }

      if (!this.followSuspended) {
        this.steerFollow(dt);
      }
    } else {
      this.followSuspended = false;
      if (this.automaticCameraEnabled) {
        this.moveToTarget(dt);
      }
    }

    if (this.lockedTarget) {
      const pose = this.springArm.update({
        alpha: this.alpha,
        beta: this.beta,
        radius: this.radius,
        dt,
        probe: (direction, maxDistance) => this.probeObstacle(direction, maxDistance),
      });
      this.effectiveBeta = pose.beta;
      this.effectiveRadius = pose.radius;
    } else {
      this.effectiveBeta = this.beta;
      this.effectiveRadius = this.radius;
    }
  }

  _getViewMatrix(): BABYLON.Matrix {
    const logicalBeta = this.beta;
    const logicalRadius = this.radius;
    const useArm = Boolean(this.lockedTarget);

    if (useArm) {
      this.beta = this.effectiveBeta;
      this.radius = this.effectiveRadius;
    }

    try {
      const viewMatrix = super._getViewMatrix();
      this.lastRenderedEffectiveBeta = useArm ? this.effectiveBeta : logicalBeta;
      this.lastRenderedEffectiveRadius = useArm ? this.effectiveRadius : logicalRadius;
      return viewMatrix;
    } finally {
      this.beta = logicalBeta;
      this.radius = logicalRadius;
    }
  }

  _isSynchronizedViewMatrix(): boolean {
    if (!super._isSynchronizedViewMatrix()) return false;
    const useArm = Boolean(this.lockedTarget);
    const expectedBeta = useArm ? this.effectiveBeta : this.beta;
    const expectedRadius = useArm ? this.effectiveRadius : this.radius;
    return (
      this.lastRenderedEffectiveBeta === expectedBeta &&
      this.lastRenderedEffectiveRadius === expectedRadius
    );
  }

  setAutomaticMode(enabled: boolean) {
    this.automaticCameraEnabled = enabled;
  }
}
