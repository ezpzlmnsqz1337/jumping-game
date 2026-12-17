import * as BABYLON from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  detectGroundTextureVariant,
  getTerrainMaterial,
  getWallMaterial,
  normalizeGroundTextureVariant,
  normalizeWallTextureVariant,
} from './textures';

describe('terrain texture variant mapping', () => {
  it('normalizeWallTextureVariant_legacyLight_returnsWood', () => {
    expect(normalizeWallTextureVariant('light')).toBe('wood');
  });

  it('normalizeWallTextureVariant_legacyDark_returnsRock', () => {
    expect(normalizeWallTextureVariant('dark')).toBe('rock');
  });

  it('normalizeWallTextureVariant_missing_returnsRock', () => {
    expect(normalizeWallTextureVariant(undefined)).toBe('rock');
  });

  it('normalizeGroundTextureVariant_legacyDark_returnsGrass', () => {
    expect(normalizeGroundTextureVariant('dark')).toBe('grass');
  });

  it('normalizeGroundTextureVariant_legacyLight_returnsGrass', () => {
    expect(normalizeGroundTextureVariant('light')).toBe('grass');
  });

  it('normalizeGroundTextureVariant_explicitRock_returnsRock', () => {
    expect(normalizeGroundTextureVariant('rock')).toBe('rock');
  });

  it('normalizeWallTextureVariant_grassAndRed_arePreserved', () => {
    expect([
      normalizeWallTextureVariant('grass'),
      normalizeWallTextureVariant('red'),
      normalizeWallTextureVariant('rock'),
      normalizeWallTextureVariant('wood'),
    ]).toEqual(['grass', 'red', 'rock', 'wood']);
  });

  it('detectGroundTextureVariant_metadataVariant_returnsStoredVariant', () => {
    const material = { metadata: { textureVariant: 'wood' } } as never;
    expect(detectGroundTextureVariant(material)).toBe('wood');
  });

  it('detectGroundTextureVariant_terrainTexturePath_returnsKind', () => {
    const material = {
      diffuseTexture: { name: '/assets/textures/grass/leafy_grass_diff_1k.jpg' },
    } as never;
    expect(detectGroundTextureVariant(material)).toBe('grass');
  });

  it('detectGroundTextureVariant_legacyTexturePaths_returnsMappedVariants', () => {
    const detect = (name: string) =>
      detectGroundTextureVariant({ diffuseTexture: { name } } as never);
    expect([
      detect('/assets/textures/dark/texture_01.png'),
      detect('/assets/textures/light/texture_01.png'),
      detect('/assets/textures/red/texture_01.png'),
    ]).toEqual(['rock', 'grass', 'red']);
  });

  it('getTerrainMaterial_repeatedCalls_returnCachedMaterial', () => {
    const engine = new BABYLON.NullEngine();
    const scene = new BABYLON.Scene(engine);
    const first = getTerrainMaterial('rock', scene);
    const second = getTerrainMaterial('rock', scene);
    expect(second).toBe(first);
    scene.dispose();
    engine.dispose();
  });

  it('getWallMaterial_rock_usesRockSidesAndGrassTopSlots', () => {
    const engine = new BABYLON.NullEngine();
    const scene = new BABYLON.Scene(engine);
    const material = getWallMaterial('rock', scene) as BABYLON.MultiMaterial;
    expect(material.subMaterials.map(sub => sub?.name)).toEqual(['terrain-rock', 'terrain-grass']);
    scene.dispose();
    engine.dispose();
  });

  it('getWallMaterial_wood_reusesStandardTerrainMaterial', () => {
    const engine = new BABYLON.NullEngine();
    const scene = new BABYLON.Scene(engine);
    const material = getWallMaterial('wood', scene);
    expect(material.name).toBe('terrain-wood');
    scene.dispose();
    engine.dispose();
  });
});
