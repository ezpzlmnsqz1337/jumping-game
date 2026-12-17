import * as BABYLON from '@babylonjs/core';
import { isPlayerColor, PlayerColor } from '../assets/colors';
import { getModel } from '../assets/models';
import { ImpactSurface, LandingDustEffect } from '../effects/landing-dust';
import {
  FILTER_GROUP_PLAYER,
  FILTER_MASK_PLAYER_NO_COLLISSIONS,
  FILTER_MASK_PLAYER_WITH_COLLISSIONS,
} from '../collission-groups';
import { GameEntity } from './game-entity';
import { GameLevel } from '../game-level';

export type PlayerStatus = 'in_lobby' | 'playing' | 'afk' | 'in_chat';
export interface Checkpoint {
  position: BABYLON.Vector3;
  rotationQuaternion: BABYLON.Quaternion;
}

export class PlayerEntity extends GameEntity {
  nickname = 'player';
  speed = 2.3;
  rotationSpeed = 4;
  strafeBoostSpeed = 1.4;
  jumpingPower = 60;
  jumping = false;
  moving = false;
  physics: BABYLON.PhysicsAggregate;
  checkpoints: Checkpoint[] = [];
  lastCheckpointIndex = 0;
  color = 'blue';
  status: PlayerStatus = 'in_lobby';
  collisionEnabled = true;
  private lastFrameVelocityX = 0;
  private lastFrameVelocityY = 0;
  private lastFrameVelocityZ = 0;
  private lastWallHitSoundAt = 0;
  private landingDust: LandingDustEffect | null = null;

  constructor(
    nickname: string = 'player',
    level: GameLevel,
    scene: BABYLON.Scene,
    color: PlayerColor
  ) {
    super('player', level, scene);
    this.nickname = nickname;

    this.mesh = BABYLON.MeshBuilder.CreateBox(
      'player',
      {
        width: 0.4,
        height: 0.4,
        depth: 0.4,
      },
      scene
    );

    this.changeColor(color);

    this.mesh.visibility = 0;
    this.mesh.position = new BABYLON.Vector3(0, 0.001, 0);

    // physics
    this.physics = new BABYLON.PhysicsAggregate(
      this.mesh,
      BABYLON.PhysicsShapeType.BOX,
      { mass: 10, restitution: 0, friction: 0.5 },
      scene
    );

    this.physics.body.setCollisionCallbackEnabled(true);
    this.physics.body.setLinearDamping(1);

    const observable = this.physics.body.getCollisionObservable();
    observable.add(collisionEvent => this.handleCollissions(collisionEvent));

    this.changeNickname(this.nickname);

    this.physics.shape.filterMembershipMask = FILTER_GROUP_PLAYER;
    const playerMask = this.collisionEnabled
      ? FILTER_MASK_PLAYER_WITH_COLLISSIONS
      : FILTER_MASK_PLAYER_NO_COLLISSIONS;
    this.physics.shape.filterCollideMask = playerMask;

    // Remember the pre-collision velocity for impact sounds.
    this.scene.onBeforeRenderObservable.add(() => {
      const velocity = this.physics.body.getLinearVelocity();
      this.lastFrameVelocityX = velocity.x;
      this.lastFrameVelocityY = velocity.y;
      this.lastFrameVelocityZ = velocity.z;
    });
  }

  private playSound(name: string) {
    this.scene.sounds?.find(sound => sound.name === name)?.play();
  }

  private getImpactSurface(node: BABYLON.Node, contact: 'floor' | 'wall'): ImpactSurface {
    const mesh = node as BABYLON.Mesh;
    const materialMetadata = mesh.material?.metadata as
      | { terrainKind?: string; textureVariant?: string }
      | undefined;
    const metadata = mesh.metadata as { textureVariant?: string } | undefined;
    const variant = metadata?.textureVariant ?? materialMetadata?.textureVariant;
    const terrainKind = materialMetadata?.terrainKind;

    if (variant === 'wood' || variant === 'light' || terrainKind === 'wood') return 'wood';
    if (variant === 'grass' || terrainKind === 'grass') return 'grass';
    if (variant === 'red' || variant === 'rock' || variant === 'dark' || terrainKind === 'rock') {
      // Rock walls have grass on their top faces; their sides are stone.
      return contact === 'floor' ? 'grass' : 'stone';
    }
    return contact === 'floor' ? 'grass' : 'stone';
  }

  private getLandingDust(): LandingDustEffect {
    if (!this.landingDust) {
      this.landingDust = new LandingDustEffect(this.scene);
    }
    return this.landingDust;
  }

  async changeColor(color: string) {
    // The color is interpolated into an asset URL, so only allow known player colors.
    if (!isPlayerColor(color)) return;

    // remove old meshes
    this.mesh!.getChildMeshes()
      .filter(mesh => mesh.name.includes('player'))
      .forEach(mesh => {
        this.scene.removeMesh(mesh, true);
      });

    // load new model
    const playerModel = await getModel(this.scene, `player-${color}.glb`);
    playerModel.meshes.forEach(mesh => {
      if (mesh.parent === null) {
        mesh.setParent(this.mesh);
        // Ensure the new meshes are positioned correctly
        mesh.position = new BABYLON.Vector3(0, 0.0001, 0);
        mesh.rotationQuaternion = BABYLON.Quaternion.Identity();
        // Apply a 180-degree rotation around the X-axis to flip the model
        const flipX = BABYLON.Quaternion.RotationAxis(BABYLON.Axis.X, Math.PI);
        const flipY = BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, Math.PI);
        mesh.rotationQuaternion = flipX.multiply(mesh.rotationQuaternion);
        mesh.rotationQuaternion = flipY.multiply(mesh.rotationQuaternion);
      }
    });

    // save settings
    this.color = color;

    this.changeNickname(this.nickname);
  }

  changeNickname(nickname: string) {
    this.nickname = nickname;
    GameEntity.removeNameTag(this.scene, this.mesh!);
    GameEntity.createNameTag(this.scene, this.mesh!, nickname);
  }

  handleCollissions(collisionEvent: BABYLON.IPhysicsCollisionEvent) {
    if (collisionEvent.collidedAgainst === null) return;
    if (!collisionEvent.normal) return;
    if (!this.mesh) return;

    const collidedAgainstNode = collisionEvent.collidedAgainst.transformNode;
    if (!['ground', 'wall', 'player-mp'].includes(collidedAgainstNode.name)) return;

    if (collisionEvent.type === BABYLON.PhysicsEventType.COLLISION_STARTED) {
      const upCollission = collisionEvent.normal?.dot(BABYLON.Vector3.Up()) ?? -1;
      // console.log('upCollission', upCollission);
      if (upCollission < -0.9 && upCollission > -1.1) {
        const impactSpeed = Math.abs(this.lastFrameVelocityY);
        this.jumping = false;
        if (impactSpeed >= 2.5) {
          const surface = this.getImpactSurface(collidedAgainstNode, 'floor');
          this.playSound(surface === 'wood' ? 'land-wood' : 'land');
          const impactPosition = collisionEvent.point
            ? collisionEvent.point.clone()
            : this.mesh.getAbsolutePosition().add(new BABYLON.Vector3(0, -0.18, 0));
          this.getLandingDust().burst(impactPosition, surface);
        }
      } else {
        const isWall = ['ground', 'wall'].includes(collidedAgainstNode.name);
        if (isWall) {
          const horizontalSpeed = Math.hypot(this.lastFrameVelocityX, this.lastFrameVelocityZ);
          const now = Date.now();
          if (horizontalSpeed >= 0.35 && now - this.lastWallHitSoundAt >= 200) {
            this.lastWallHitSoundAt = now;
            const surface = this.getImpactSurface(collidedAgainstNode, 'wall');
            this.playSound(surface === 'wood' ? 'wall-hit-wood' : 'wall-hit');
          }
        }
        const power = ['ground', 'wall'].includes(collidedAgainstNode.name) ? 1 : 5;
        // push player away
        this.physics.body.applyImpulse(
          collisionEvent.normal.scale(-power),
          this.mesh.getAbsolutePosition()
        );
      }
    }
  }

  jump() {
    if (!this.mesh) return;
    this.jumping = true;
    this.moving = true;
    this.playSound('jump');

    this.physics.body.applyImpulse(
      BABYLON.Vector3.Up().scale(this.jumpingPower),
      this.mesh.getAbsolutePosition()
    );
    this.physics.body.setAngularVelocity(new BABYLON.Vector3(0, 0, 0));
  }
}
