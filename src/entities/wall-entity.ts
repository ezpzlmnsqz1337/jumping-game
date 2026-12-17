import * as BABYLON from '@babylonjs/core';
import {
  getTerrainMaterial,
  getTerrainTileSize,
  getWallMaterial,
  normalizeWallTextureVariant,
  TerrainKind,
  WallTextureVariant,
} from '../assets/textures.ts';
import { FILTER_GROUP_WALL } from '../collission-groups.ts';
import { GameEntity } from './game-entity.ts';
import { GameLevel } from '../game-level.ts';
import { serializeQuaternion, serializeVector3, TextureVariant } from '../level-document';

export type WallType = 'box' | 'sphere' | 'cylinder';

const numberOption = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

const boxDimensions = (opts: Record<string, unknown>) => {
  const size = numberOption(opts.size, 1);
  return {
    width: numberOption(opts.width, size),
    height: numberOption(opts.height, size),
    depth: numberOption(opts.depth, size),
  };
};

export const getFaceKinds = (variant: WallTextureVariant): TerrainKind[] => {
  if (variant === 'wood') return ['wood', 'wood', 'wood', 'wood', 'wood', 'wood'];
  if (variant === 'grass') return ['grass', 'grass', 'grass', 'grass', 'grass', 'grass'];
  // Rock walls (and the red finish variant) get rock sides and grassy floor faces.
  return ['rock', 'rock', 'rock', 'rock', 'grass', 'grass'];
};

// Box face order in Babylon: +Z, -Z, +X, -X, +Y (top), -Y (bottom).
export const buildBoxFaceUVs = (
  opts: Record<string, unknown>,
  variant: WallTextureVariant
): BABYLON.Vector4[] => {
  const { width, height, depth } = boxDimensions(opts);
  const kinds = getFaceKinds(variant);

  return kinds.map((kind, face) => {
    const tile = getTerrainTileSize(kind);
    let uDim: number;
    let vDim: number;
    if (face <= 1) {
      // +Z / -Z: U runs along width (X), V along height (Y).
      uDim = width;
      vDim = height;
    } else if (face <= 3) {
      // +X / -X: Babylon's box UVs run U along height (Y), V along depth (Z).
      uDim = height;
      vDim = depth;
    } else {
      // +Y / -Y: U runs along depth (Z), V along width (X).
      uDim = depth;
      vDim = width;
    }
    return new BABYLON.Vector4(0, 0, Math.max(uDim / tile, 0.01), Math.max(vDim / tile, 0.01));
  });
};

// Cylinder faceUV order in Babylon: bottom cap, side, top cap.
export const buildCylinderFaceUVs = (
  opts: Record<string, unknown>,
  variant: WallTextureVariant
): BABYLON.Vector4[] => {
  const diameterTop = numberOption(opts.diameterTop, numberOption(opts.diameter, 1));
  const diameterBottom = numberOption(opts.diameterBottom, numberOption(opts.diameter, 1));
  const diameter = (diameterTop + diameterBottom) / 2;
  const height = numberOption(opts.height, 2);
  const kinds = getFaceKinds(variant);
  const sideKind = kinds[0];
  const capKind = kinds[4];
  const sideTile = getTerrainTileSize(sideKind);
  const capTile = getTerrainTileSize(capKind);
  const capUV = Math.max(diameter / capTile, 0.01);
  const sideU = Math.max((Math.PI * diameter) / sideTile, 0.01);
  const sideV = Math.max(height / sideTile, 0.01);

  return [
    new BABYLON.Vector4(0, 0, capUV, capUV),
    new BABYLON.Vector4(0, 0, sideU, sideV),
    new BABYLON.Vector4(0, 0, capUV, capUV),
  ];
};

export const flattenFaceUVs = (faceUVs: BABYLON.Vector4[]): number[] => {
  const uvs: number[] = [];
  for (const face of faceUVs) {
    uvs.push(face.z, face.w, face.x, face.w, face.x, face.y, face.z, face.y);
  }
  return uvs;
};

export class WallEntity extends GameEntity {
  mesh: BABYLON.Mesh;
  wallType: WallType;
  opts: Record<string, unknown>;
  textureVariant: TextureVariant;

  constructor(
    scene: BABYLON.Scene,
    level: GameLevel,
    type: WallType,
    opts: Record<string, unknown>,
    position: BABYLON.Vector3,
    rotation?: BABYLON.Quaternion
  ) {
    super('wall', level, scene);
    this.wallType = type;
    const normalizedVariant = normalizeWallTextureVariant(opts.textureVariant);
    this.textureVariant = normalizedVariant;
    this.opts = { ...opts, textureVariant: normalizedVariant };

    const boxOptions =
      this.opts.terrainUV === false
        ? this.opts
        : { ...this.opts, faceUV: buildBoxFaceUVs(this.opts, normalizedVariant) };

    let physicsShapeType: BABYLON.PhysicsShapeType;
    switch (type) {
      case 'box':
        this.mesh = BABYLON.MeshBuilder.CreateBox('wall', boxOptions, scene);
        physicsShapeType = BABYLON.PhysicsShapeType.BOX;
        break;
      case 'sphere':
        this.mesh = BABYLON.MeshBuilder.CreateSphere('wall', this.opts, scene);
        physicsShapeType = BABYLON.PhysicsShapeType.SPHERE;
        break;
      case 'cylinder':
        this.mesh = BABYLON.MeshBuilder.CreateCylinder(
          'wall',
          { ...this.opts, faceUV: buildCylinderFaceUVs(this.opts, normalizedVariant) },
          scene
        );
        physicsShapeType = BABYLON.PhysicsShapeType.CYLINDER;
        break;
      default:
        this.mesh = BABYLON.MeshBuilder.CreateBox('wall', boxOptions, scene);
        physicsShapeType = BABYLON.PhysicsShapeType.BOX;
    }

    const friction = typeof opts.friction === 'number' ? opts.friction : 0.4;
    this.applyAppearance();
    this.mesh.metadata = {
      wallType: type,
      opts: this.opts,
      textureVariant: this.textureVariant,
      physicsSettings: {
        mass: 0,
        friction,
        shape: BABYLON.PhysicsShapeType[physicsShapeType],
      },
    };
    this.mesh.position = position;
    this.mesh.checkCollisions = true;
    if (rotation) this.mesh.rotationQuaternion = rotation;

    const wallAggregate = new BABYLON.PhysicsAggregate(
      this.mesh,
      physicsShapeType,
      { mass: 0, friction },
      scene
    );
    wallAggregate.shape.filterMembershipMask = FILTER_GROUP_WALL;
  }

  private applyAppearance() {
    const variant = normalizeWallTextureVariant(this.textureVariant);
    const scene = this.scene;

    if (this.wallType === 'sphere') {
      const tint = variant === 'red' ? 'red' : 'default';
      const kind: TerrainKind =
        variant === 'wood' ? 'wood' : variant === 'grass' ? 'grass' : 'rock';
      this.mesh.material = getTerrainMaterial(kind, scene, tint);
      return;
    }

    this.mesh.material = getWallMaterial(variant, scene);

    const isBox = this.wallType !== 'cylinder';

    if (isBox) {
      if (this.opts.terrainUV === false) {
        // Custom-textured panels (e.g. flags) keep plain 0..1 face UVs.
        this.mesh.subdivide(1);
      } else if (variant === 'rock' || variant === 'red') {
        // Box faces are ordered +Z, -Z, +X, -X (sides = 24 indices), then
        // +Y, -Y (floor faces = 12 indices). Keep two submeshes so each wall
        // costs two draw calls instead of one per face.
        this.mesh.releaseSubMeshes();
        const totalVertices = this.mesh.getTotalVertices();
        const totalIndices = this.mesh.getTotalIndices();
        const sideIndexCount = Math.min(24, totalIndices);
        new BABYLON.SubMesh(0, 0, totalVertices, 0, sideIndexCount, this.mesh, undefined, false);
        if (totalIndices > sideIndexCount) {
          new BABYLON.SubMesh(
            1,
            0,
            totalVertices,
            sideIndexCount,
            totalIndices - sideIndexCount,
            this.mesh,
            undefined,
            false
          );
        }
      } else {
        this.mesh.subdivide(1);
      }
      return;
    }

    if (variant === 'rock' || variant === 'red') {
      // Cylinder indices are ordered side first, then both caps, so one
      // side submesh and one caps submesh cover the two materials.
      this.mesh.releaseSubMeshes();
      const tessellation = numberOption(this.opts.tessellation, 24);
      const subdivisions = numberOption(this.opts.subdivisions, 1);
      const arc = typeof this.opts.arc === 'number' ? this.opts.arc : 1;
      const enclose = Boolean(this.opts.enclose);
      const extraPerSegment = arc !== 1 && enclose ? 12 : 0;
      const totalVertices = this.mesh.getTotalVertices();
      const totalIndices = this.mesh.getTotalIndices();
      const sideIndexCount = Math.min(
        tessellation * subdivisions * 6 + subdivisions * extraPerSegment,
        totalIndices
      );
      new BABYLON.SubMesh(0, 0, totalVertices, 0, sideIndexCount, this.mesh, undefined, false);
      if (totalIndices > sideIndexCount) {
        new BABYLON.SubMesh(
          1,
          0,
          totalVertices,
          sideIndexCount,
          totalIndices - sideIndexCount,
          this.mesh,
          undefined,
          false
        );
      }
    } else {
      this.mesh.subdivide(1);
    }
  }

  private updateBoxUVs() {
    if (this.wallType === 'sphere' || this.wallType === 'cylinder') return;
    if (this.opts.terrainUV === false) return;
    // Double-sided / wrapped boxes have extra vertices; leave their UVs alone
    // rather than writing the 24-vertex layout into a larger buffer.
    if (this.mesh.getTotalVertices() !== 24) return;
    const variant = normalizeWallTextureVariant(this.textureVariant);
    this.mesh.setVerticesData(
      BABYLON.VertexBuffer.UVKind,
      flattenFaceUVs(buildBoxFaceUVs(this.opts, variant))
    );
  }

  setTextureVariant(variant: TextureVariant) {
    const normalized = normalizeWallTextureVariant(variant);
    this.textureVariant = normalized;
    this.opts = { ...this.opts, textureVariant: normalized };
    this.updateBoxUVs();
    this.applyAppearance();
    if (this.mesh.metadata) {
      this.mesh.metadata.textureVariant = normalized;
      this.mesh.metadata.opts = this.opts;
    }
  }

  serialize() {
    return {
      wallType: this.wallType,
      opts: this.opts,
      textureVariant: this.textureVariant,
      scaling: serializeVector3(this.mesh.scaling),
      position: serializeVector3(this.mesh.position),
      rotation: this.mesh.rotationQuaternion
        ? serializeQuaternion(this.mesh.rotationQuaternion)
        : undefined,
    };
  }
}
