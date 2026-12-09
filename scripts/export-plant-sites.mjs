import {writeFileSync} from 'node:fs';
import {Box3} from 'three';
import {createMapWorld, MAPS} from '../src/map-worlds.js';
import {createPlantLayer} from '../src/planting.js';
import {GROUND_CELL} from '../src/map-layout.js';

const catalog={};
for(const map of Object.keys(MAPS)){
  const layer=createPlantLayer(createMapWorld(map),map);
  catalog[map]={};
  for(const species of Object.keys(MAPS)){
    const stages=catalog[map][species]={};
    for(const label of ['最小灌木丛','灌木丛','小树','中树','大树','枯树']){
      const bounds=new Box3().setFromObject(layer.specimen(label,species));
      const radius=Math.max(...[bounds.min.x,bounds.max.x,bounds.min.z,bounds.max.z].map(Math.abs));
      const cells=[];
      for(let i=-25;i<=25;i++)for(let j=-25;j<=25;j++){
        if(layer.allowed({x:i*GROUND_CELL,z:j*GROUND_CELL},label,species))cells.push((i+25)*51+j+25);
      }
      stages[label]={radius,cells};
    }
  }
}
writeFileSync(new URL('../server/src/main/resources/plant-sites.json',import.meta.url),JSON.stringify(catalog));
