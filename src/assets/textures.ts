import * as BABYLON from '@babylonjs/core';

export type TextureCategory = 'dark' | 'light' | 'green' | 'orange' | 'purple' | 'red' | 'war';
export type TextureType =
  | 'texture_01'
  | 'texture_02'
  | 'texture_03'
  | 'texture_04'
  | 'texture_05'
  | 'texture_06'
  | 'texture_07'
  | 'texture_08'
  | 'texture_09'
  | 'texture_10'
  | 'texture_11'
  | 'texture_12'
  | 'texture_13'
  | 'war-flag'
  | 'machtin-ss';
export interface TextureOptions {
  uScale: number;
  vScale: number;
}

export const createTexture = (
  category: TextureCategory,
  type: TextureType,
  opts: TextureOptions,
  scene: BABYLON.Scene
) => {
  const t = new BABYLON.Texture(
    `${window.location.origin}/assets/textures/${category}/${type}.png`,
    scene
  );
  t.uScale = opts.uScale || 1;
  t.vScale = opts.vScale || 1;
  return t;
};

export const getDarkTexture = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('dark', 'texture_01', opts, scene);

export const getLightTexture = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('light', 'texture_01', opts, scene);

export const getGreenTexture = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('green', 'texture_01', opts, scene);

export const getOrangeTexture = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('orange', 'texture_01', opts, scene);

export const getPurpleTexture = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('purple', 'texture_01', opts, scene);

export const getRedTexture = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('red', 'texture_01', opts, scene);

export const momTexture = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('red', 'texture_01', opts, scene);

export const warFlag = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('war', 'war-flag', opts, scene);

export const machtinSS = (opts: TextureOptions, scene: BABYLON.Scene) =>
  createTexture('war', 'machtin-ss', opts, scene);

export type TerrainKind = 'grass' | 'rock' | 'wood';
export type WallTextureVariant = 'rock' | 'wood' | 'grass' | 'red';
export type TerrainTint = 'default' | 'red';

interface TerrainSpec {
  diffuse: string;
  normal: string;
  /** World-space size (metres) covered by one repeat of the texture. */
  tileSize: number;
}

const TERRAIN_SPECS: Record<TerrainKind, TerrainSpec> = {
  grass: {
    diffuse: 'leafy_grass_diff_1k.jpg',
    normal: 'leafy_grass_nor_gl_1k.jpg',
    tileSize: 3,
  },
  rock: {
    diffuse: 'rock_face_03_diff_1k.jpg',
    normal: 'rock_face_03_nor_gl_1k.jpg',
    tileSize: 4,
  },
  wood: {
    diffuse: 'wood_planks_diff_1k.jpg',
    normal: 'wood_planks_nor_gl_1k.jpg',
    tileSize: 2.5,
  },
};

const RED_TINT = new BABYLON.Color3(1, 0.28, 0.22);

export const getTerrainTileSize = (kind: TerrainKind) => TERRAIN_SPECS[kind].tileSize;

export type TerrainTextureMap = 'diffuse' | 'normal';

export const createTerrainTexture = (
  kind: TerrainKind,
  map: TerrainTextureMap,
  opts: TextureOptions,
  scene: BABYLON.Scene
) => {
  const t = new BABYLON.Texture(
    `${window.location.origin}/assets/textures/${kind}/${TERRAIN_SPECS[kind][map]}`,
    scene
  );
  t.uScale = opts.uScale || 1;
  t.vScale = opts.vScale || 1;
  return t;
};

/**
 * Maps both the new semantic variants and the legacy placeholder variants
 * ('dark' / 'light') onto the terrain palette used by walls.
 */
export const normalizeWallTextureVariant = (variant: unknown): WallTextureVariant => {
  switch (variant) {
    case 'wood':
    case 'light':
      return 'wood';
    case 'grass':
      return 'grass';
    case 'red':
      return 'red';
    case 'rock':
    case 'dark':
    default:
      return 'rock';
  }
};

/**
 * Ground defaults to grass. Legacy 'dark' / 'light' ground variants were generic
 * floor placeholders and now resolve to grass as well.
 */
export const normalizeGroundTextureVariant = (variant: unknown): WallTextureVariant => {
  switch (variant) {
    case 'wood':
      return 'wood';
    case 'rock':
      return 'rock';
    case 'red':
      return 'red';
    case 'grass':
    case 'dark':
    case 'light':
    default:
      return 'grass';
  }
};

export const detectGroundTextureVariant = (
  material: BABYLON.Nullable<BABYLON.Material>
): WallTextureVariant | undefined => {
  if (!material) return undefined;

  const metadata = material.metadata as { textureVariant?: WallTextureVariant } | null;
  if (metadata?.textureVariant) return metadata.textureVariant;

  const texture = (material as BABYLON.StandardMaterial).diffuseTexture as BABYLON.Texture | null;
  const name = texture?.name || '';
  if (name.includes('/grass/')) return 'grass';
  if (name.includes('/rock/')) return 'rock';
  if (name.includes('/wood/')) return 'wood';
  if (name.includes('/red/')) return 'red';
  if (name.includes('/light/')) return 'grass';
  if (name.includes('/dark/')) return 'rock';
  return undefined;
};

export const getTerrainMaterial = (
  kind: TerrainKind,
  scene: BABYLON.Scene,
  tint: TerrainTint = 'default'
): BABYLON.StandardMaterial => {
  const name = tint === 'red' ? `terrain-${kind}-red` : `terrain-${kind}`;
  const existing = scene.getMaterialByName(name);
  if (existing instanceof BABYLON.StandardMaterial) return existing;

  const material = new BABYLON.StandardMaterial(name, scene);
  const uv = { uScale: 1, vScale: 1 };
  material.diffuseTexture = createTerrainTexture(kind, 'diffuse', uv, scene);
  material.bumpTexture = createTerrainTexture(kind, 'normal', uv, scene);
  if (material.bumpTexture) material.bumpTexture.level = 0.6;
  material.diffuseColor = tint === 'red' ? RED_TINT.clone() : BABYLON.Color3.White();
  material.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
  material.specularPower = 32;
  material.roughness = 0.85;
  material.metadata = { terrainKind: kind, tint };
  return material;
};

/**
 * Rock/red walls use a two-slot multi-material:
 *   slot 0 = rock sides, slot 1 = grass floor faces.
 * Wood and grass variants use a single shared material.
 */
export const getWallMaterial = (
  variant: WallTextureVariant,
  scene: BABYLON.Scene
): BABYLON.Material => {
  if (variant === 'rock' || variant === 'red') {
    const name = variant === 'red' ? 'wall-material-rock-red' : 'wall-material-rock';
    const existing = scene.getMaterialByName(name);
    if (existing instanceof BABYLON.MultiMaterial) return existing;

    const tint: TerrainTint = variant === 'red' ? 'red' : 'default';
    const multi = new BABYLON.MultiMaterial(name, scene);
    multi.subMaterials = [
      getTerrainMaterial('rock', scene, tint),
      getTerrainMaterial('grass', scene, tint),
    ];
    return multi;
  }

  return getTerrainMaterial(variant, scene);
};

export interface GroundMaterialOptions {
  uScale: number;
  vScale: number;
  roughness?: number;
  color?: BABYLON.Color3;
}

export const createGroundMaterial = (
  variantInput: unknown,
  opts: GroundMaterialOptions,
  scene: BABYLON.Scene
): BABYLON.StandardMaterial => {
  const variant = normalizeGroundTextureVariant(variantInput);
  const tint: TerrainTint = variant === 'red' ? 'red' : 'default';
  const kind: TerrainKind = variant === 'rock' || variant === 'red' ? 'rock' : variant;

  const material = new BABYLON.StandardMaterial('groundMaterial', scene);
  const uv = { uScale: opts.uScale || 1, vScale: opts.vScale || 1 };
  material.diffuseTexture = createTerrainTexture(kind, 'diffuse', uv, scene);
  material.bumpTexture = createTerrainTexture(kind, 'normal', uv, scene);
  if (material.bumpTexture) material.bumpTexture.level = 0.5;
  material.diffuseColor =
    opts.color ?? (tint === 'red' ? RED_TINT.clone() : BABYLON.Color3.White());
  material.specularColor = new BABYLON.Color3(0.04, 0.04, 0.04);
  material.specularPower = 32;
  material.roughness = opts.roughness ?? 0.7;
  material.metadata = { terrainKind: kind, textureVariant: variant };
  return material;
};
