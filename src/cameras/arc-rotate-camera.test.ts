import * as BABYLON from '@babylonjs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MyArcRotateCamera } from './arc-rotate-camera';

const setupCamera = () => {
  const engine = new BABYLON.NullEngine();
  const scene = new BABYLON.Scene(engine);
  vi.spyOn(MyArcRotateCamera.prototype, 'attachControl').mockImplementation(() => {});
  const camera = new MyArcRotateCamera(
    'arcRotateCamera',
    { alpha: 0, beta: 1.1, radius: 6, position: new BABYLON.Vector3(0, 0, 0) },
    scene
  );
  camera.useAutoRotationBehavior = false;
  const target = BABYLON.MeshBuilder.CreateBox('player', { size: 0.4 }, scene);
  camera.lockedTarget = target;
  return { camera, scene, target, engine };
};

describe('MyArcRotateCamera follow mode', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('followMode_steersAlphaBehindTargetYaw', () => {
    const { camera, target, engine } = setupCamera();
    target.rotationQuaternion = BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, Math.PI / 2);
    camera.setFollowMode(true);

    for (let i = 0; i < 120; i++) camera._checkInputs();

    expect(camera.alpha).toBeCloseTo(0, 2);
    engine.dispose();
  });

  it('followMode_ignoresCameraTriggerMoves', () => {
    const { camera, engine } = setupCamera();
    camera.setFollowMode(true);

    camera.setMoveToTarget(1, 1, 3, 50);

    expect(camera.movingToTarget).toBe(false);
    engine.dispose();
  });

  it('orbitMode_acceptsCameraTriggerMoves', () => {
    const { camera, engine } = setupCamera();

    camera.setMoveToTarget(1, 1, 3, 50);

    expect(camera.movingToTarget).toBe(true);
    engine.dispose();
  });

  it('editorMode_suspendsFollowUntilDisabled', () => {
    const { camera, engine } = setupCamera();
    camera.setFollowMode(true);
    camera.setEditorMode(true);

    for (let i = 0; i < 120; i++) camera._checkInputs();
    expect(camera.alpha).toBeCloseTo(0, 2);

    camera.setEditorMode(false);
    for (let i = 0; i < 120; i++) camera._checkInputs();
    expect(camera.alpha).toBeCloseTo(Math.PI / 2, 2);
    engine.dispose();
  });

  it('followMode_manualDragSuspendsUntilPlayerMoves', () => {
    const { camera, engine } = setupCamera();
    let moving = false;
    camera.followTargetMovingCheck = () => moving;
    camera.setFollowMode(true);
    for (let i = 0; i < 120; i++) camera._checkInputs();
    expect(camera.alpha).toBeCloseTo(Math.PI / 2, 2);

    camera.inertialAlphaOffset = 0.5;
    camera._checkInputs();
    camera.inertialAlphaOffset = 0;
    const manualAlpha = camera.alpha;
    for (let i = 0; i < 60; i++) camera._checkInputs();
    expect(camera.alpha).toBeCloseTo(manualAlpha, 4);

    moving = true;
    for (let i = 0; i < 120; i++) camera._checkInputs();
    expect(camera.alpha).toBeCloseTo(Math.PI / 2, 2);
    engine.dispose();
  });
});
