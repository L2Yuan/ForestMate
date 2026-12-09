import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const WOOD_WIDTH=.30;
const bark=new THREE.Color('#81746d'),cut=new THREE.Color('#bea88c');
const ring=new THREE.Color('#a48a6e'),snow=new THREE.Color('#edf1ed');
const ridge=new THREE.Color('#a18b78');

function block(x,y,z,w,h,d,color){
  const g=new THREE.BoxGeometry(w,h,d);
  const colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));
  return g.translate(x,y+h/2,z);
}

function woodMesh(name,parts){
  const geometry=mergeGeometries(parts);
  parts.forEach(part=>part.dispose());
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

export function smallStump(){
  const parts=[
    block(0,0,0,WOOD_WIDTH,.30,WOOD_WIDTH,bark),
    block(0,.30,0,.26,.018,.26,cut),
    block(0,.318,0,.20,.009,.20,ring),
    block(0,.327,0,.10,.008,.10,cut),
    block(-.078,.317,-.091,.10,.05,.076,snow),
  ];
  const edge=WOOD_WIDTH/2;
  for(const [x,z] of [[edge,0],[-edge,0],[0,edge],[0,-edge]]){
    parts.push(block(x,.015,z,.10,.09,.10,bark));
  }
  return woodMesh('snow-stump',parts);
}

export function smallLog(length){
  const parts=[
    block(0,0,0,length,WOOD_WIDTH,WOOD_WIDTH,bark),
    block(-.02,WOOD_WIDTH,.005,length-.13,.04,.245,ridge),
    block(-length*.28,.34,-.005,length*.27,.05,.195,snow),
    block(length*.19,.34,.025,length*.33,.05,.19,snow),
  ];
  for(const sign of [-1,1]){
    const end=length/2;
    parts.push(block(sign*(end+.009),.02,0,.018,.26,.26,cut),
      block(sign*(end+.0225),.05,0,.009,.20,.20,ring),
      block(sign*(end+.031),.10,0,.008,.10,.10,cut));
  }
  return woodMesh('snow-fallen-log',parts);
}
