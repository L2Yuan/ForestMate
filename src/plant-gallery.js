import * as THREE from 'three';
import {createBlockTerrain} from './block-terrain.js';
import {GROUND_CELL} from './map-layout.js';
import {createMeadowPlant} from './meadow-plants.js';
import {createSpeciesSample} from './species-samples.js';

export function createPlantGallery(){
  const root=new THREE.Group();
  const terrain=createBlockTerrain({
    cellSize:GROUND_CELL,halfGrid:25,bottom:-.3,
    heightAt:(x,z)=>Math.hypot(x+.2,z+.2)<10?0:null,
    colorAt:()=>new THREE.Color('#bdc6a8'),
  });
  root.add(terrain);
  for(const [column,map] of ['meadow','garden','winter','violet'].entries()){
    for(const [row,stage] of ['small','medium','large'].entries()){
      const mesh=map==='meadow'?createMeadowPlant(stage):createSpeciesSample(map,stage);
      mesh.position.set((column-1.5)*3,0,1.7-row*3);
      mesh.userData.stage=stage;
      root.add(mesh);
    }
  }
  const shrub=createMeadowPlant('shrub');
  shrub.position.set(0,0,4.6);root.add(shrub);
  return {root,terrain,stats:{specimens:13}};
}
