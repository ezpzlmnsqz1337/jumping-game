import { describe, expect, it } from 'vitest';
import { buildBoxFaceUVs, buildCylinderFaceUVs, flattenFaceUVs } from './wall-entity';

describe('wall terrain face UVs', () => {
  it('buildBoxFaceUVs_rockVariant_tilesRockSidesAndGrassFloorFaces', () => {
    const uvs = buildBoxFaceUVs({ width: 8, depth: 4, height: 12 }, 'rock');
    expect({
      front: [uvs[0].z, uvs[0].w],
      side: [uvs[2].z, uvs[2].w],
      top: [uvs[4].z, uvs[4].w],
      bottom: [uvs[5].z, uvs[5].w],
    }).toEqual({
      front: [2, 3],
      side: [1, 3],
      top: [8 / 3, 4 / 3],
      bottom: [8 / 3, 4 / 3],
    });
  });

  it('buildBoxFaceUVs_woodVariant_tilesAllFacesWithWoodTile', () => {
    const uvs = buildBoxFaceUVs({ width: 8, depth: 4, height: 0.5 }, 'wood');
    expect([uvs[0].z, uvs[0].w, uvs[4].z, uvs[4].w]).toEqual([
      8 / 2.5,
      0.5 / 2.5,
      8 / 2.5,
      4 / 2.5,
    ]);
  });

  it('flattenFaceUVs_matchesBabylonBoxVertexOrder', () => {
    const uvs = flattenFaceUVs(buildBoxFaceUVs({ width: 8, depth: 4, height: 12 }, 'rock'));
    expect(uvs.slice(0, 8)).toEqual([2, 3, 0, 3, 0, 0, 2, 0]);
  });

  it('buildCylinderFaceUVs_rockVariant_tilesSideRockAndGrassCaps', () => {
    const uvs = buildCylinderFaceUVs({ diameter: 5, height: 20 }, 'rock');
    expect({
      bottom: [uvs[0].z, uvs[0].w],
      side: [uvs[1].z, uvs[1].w],
      top: [uvs[2].z, uvs[2].w],
    }).toEqual({
      bottom: [5 / 3, 5 / 3],
      side: [(Math.PI * 5) / 4, 5],
      top: [5 / 3, 5 / 3],
    });
  });
});
