import * as THREE from 'three';
import {createSmallLandscape} from './small-landscape.js';
import {createGardenWorld} from './garden-world.js';
import {createMeadowWorld} from './meadow-world.js';
import {createCoastalMist} from './coastal-mist.js';
import {MAP_RADIUS} from './map-layout.js';
import {createEdgeClouds} from './edge-clouds.js';

export const MAPS={
  meadow:{radius:MAP_RADIUS,title:'林间空地',description:'缓坡、野花和一汪浅水，留一片空地等待新的专注。',sky:'#ebefe4'},
  garden:{radius:MAP_RADIUS,title:'溪谷林苑',description:'白石跌水、小桥与花坛，步道连接安静的休息角落。',sky:'#f2f1e9'},
  winter:{radius:MAP_RADIUS,title:'雪境湖畔',description:'积雪覆盖倒木与树桩，薄冰沿着湖岸展开。',sky:'#eaf0f2'},
  violet:{radius:MAP_RADIUS,title:'雾隐海岸',description:'紫色丘陵、隐约流动的薄雾，海崖向沙滩与浅海延伸。',sky:'#e8e3ef'},
};

export function createMapWorld(id){
  if(!MAPS[id])throw new Error(`Unknown map: ${id}`);
  const root=new THREE.Group();root.name=`map-${id}`;
  const radius=MAPS[id].radius;
  let world;
  if(id==='meadow'){
    world=createMeadowWorld();
    root.add(world.root);
  }else if(id==='garden'){
    world=createGardenWorld();root.add(world.root);
  }else{
    const grove=new THREE.Group();root.add(grove);
    world=createSmallLandscape(grove,id==='winter');
  }
  root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(world.terrain);
  const clouds=createEdgeClouds(root,{color:MAPS[id].sky,radii:[radius,radius]});root.add(clouds.root);
  const mist=id==='violet'?createCoastalMist(world.groundHeight,radius/MAP_RADIUS):null;
  if(mist)root.add(mist.root);
  return {plantingSurface:world.plantingSurface,groundHeight:world.groundHeight,plantable:world.plantable,root,radius,clouds,mist,bounds,planting:[],waterfallLinks:world.waterfallLinks??[],snowfall:world.snowfall,pathAt:world.pathAt,stats:world.stats,logSupports:world.logSupports??[],archBlocks:world.archBlocks??[],lakeExtension:world.lakeExtension,
    update(time,delta,motion=true){if(motion){world.update?.(time,delta);mist?.update(time);}},
    setMotion(value){if(world.snowfall)world.snowfall.visible=value;},
    dispose(){
      const geometries=new Set(),materials=new Set();
      root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])materials.add(m);});
      geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    }
  };
}
