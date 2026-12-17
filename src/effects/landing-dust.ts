import * as BABYLON from '@babylonjs/core';

export type ImpactSurface = 'stone' | 'wood' | 'grass';

const DUST_COLORS: Record<ImpactSurface, { inner: BABYLON.Color4; outer: BABYLON.Color4 }> = {
  stone: {
    inner: new BABYLON.Color4(0.78, 0.76, 0.71, 0.45),
    outer: new BABYLON.Color4(0.58, 0.57, 0.54, 0.3),
  },
  wood: {
    inner: new BABYLON.Color4(0.74, 0.57, 0.37, 0.45),
    outer: new BABYLON.Color4(0.55, 0.4, 0.24, 0.3),
  },
  grass: {
    inner: new BABYLON.Color4(0.64, 0.68, 0.46, 0.42),
    outer: new BABYLON.Color4(0.48, 0.52, 0.36, 0.28),
  },
};

export class LandingDustEffect {
  private readonly system: BABYLON.ParticleSystem;

  constructor(scene: BABYLON.Scene) {
    const texture = new BABYLON.DynamicTexture(
      'landingDustTexture',
      { width: 64, height: 64 },
      scene,
      false
    );
    const ctx = texture.getContext();
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.35)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    texture.hasAlpha = true;
    texture.update();

    const system = new BABYLON.ParticleSystem('landingDust', 64, scene);
    system.particleTexture = texture;
    system.emitter = BABYLON.Vector3.Zero();
    system.minEmitBox = new BABYLON.Vector3(-0.12, 0, -0.12);
    system.maxEmitBox = new BABYLON.Vector3(0.12, 0.05, 0.12);
    system.color1 = DUST_COLORS.stone.inner.clone();
    system.color2 = DUST_COLORS.stone.outer.clone();
    system.colorDead = new BABYLON.Color4(0.5, 0.48, 0.45, 0);
    system.minSize = 0.12;
    system.maxSize = 0.26;
    system.minLifeTime = 0.28;
    system.maxLifeTime = 0.55;
    system.emitRate = 0;
    system.manualEmitCount = 0;
    system.blendMode = BABYLON.ParticleSystem.BLENDMODE_STANDARD;
    system.gravity = new BABYLON.Vector3(0, 0.25, 0);
    system.direction1 = new BABYLON.Vector3(-1, 0.1, -1);
    system.direction2 = new BABYLON.Vector3(1, 0.55, 1);
    system.minEmitPower = 0.35;
    system.maxEmitPower = 1.1;
    system.updateSpeed = 0.012;
    system.minAngularSpeed = -1;
    system.maxAngularSpeed = 1;
    system.targetStopDuration = 0.05;
    system.addSizeGradient(0, 0.6);
    system.addSizeGradient(1, 1.5);
    this.system = system;
  }

  burst(position: BABYLON.Vector3, surface: ImpactSurface) {
    const colors = DUST_COLORS[surface];
    this.system.color1 = colors.inner.clone();
    this.system.color2 = colors.outer.clone();
    this.system.emitter = position;
    this.system.manualEmitCount = 14;
    this.system.start();
  }
}
