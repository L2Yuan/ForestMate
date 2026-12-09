import * as THREE from 'three';

// Emit only exposed faces. Adjacent cells form a continuous solid, with no
// overlapping cube meshes or hidden internal faces sent to the GPU.
export const voxelKey = (x, y, z) => `${x},${y},${z}`;

const FACES = [
  { normal: [1, 0, 0], corners: [[1,0,0],[1,1,0],[1,1,1],[1,0,1]] },
  { normal: [-1, 0, 0], corners: [[0,0,1],[0,1,1],[0,1,0],[0,0,0]] },
  { normal: [0, 1, 0], corners: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]] },
  { normal: [0, -1, 0], corners: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
  { normal: [0, 0, 1], corners: [[1,0,1],[1,1,1],[0,1,1],[0,0,1]] },
  { normal: [0, 0, -1], corners: [[0,0,0],[0,1,0],[1,1,0],[1,0,0]] },
];

export function buildVoxelGeometry(cells, cellSize, { ambientOcclusion = false, occupiedOutside } = {}) {
  const positions = [], normals = [], colors = [], indices = [];
  for (const { x, y, z, color } of cells.values()) {
    for (const { normal, corners } of FACES) {
      const nx = x + normal[0], ny = y + normal[1], nz = z + normal[2];
      if (cells.has(voxelKey(nx, ny, nz)) || occupiedOutside?.(nx, ny, nz)) continue;
      const offset = positions.length / 3;
      for (const corner of corners) {
        positions.push((x + corner[0]) * cellSize, (y + corner[1]) * cellSize, (z + corner[2]) * cellSize);
        normals.push(...normal);
        let light = 1;
        if (ambientOcclusion) {
          const axes = [0, 1, 2].filter(axis => normal[axis] === 0);
          const origin = [x + normal[0], y + normal[1], z + normal[2]];
          const a = [...origin], b = [...origin], diagonal = [...origin];
          const sa = corner[axes[0]] ? 1 : -1, sb = corner[axes[1]] ? 1 : -1;
          a[axes[0]] += sa; b[axes[1]] += sb;
          diagonal[axes[0]] += sa; diagonal[axes[1]] += sb;
          const sideA = cells.has(voxelKey(...a)), sideB = cells.has(voxelKey(...b));
          const count = sideA && sideB ? 3 : Number(sideA) + Number(sideB) + Number(cells.has(voxelKey(...diagonal)));
          light = 1 - count * 0.065;
        }
        colors.push(color.r * light, color.g * light, color.b * light);
      }
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData.voxelCells = cells.size;
  geometry.userData.cellSize = cellSize;
  return geometry;
}
