import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createBlockTerrain} from '../src/block-terrain.js';

// Two adjacent sea-facing columns. Inspect actual generated connector faces,
// not a count: equal recesses must have no wall at their shared edge.
for(const normal of [-1,1])for(const unequal of [false,true])for(const staggered of [false,true]){
  const mesh=createBlockTerrain({cellSize:.4,halfGrid:1,bottom:0,
    heightAt:(x,z)=>Math.abs(x)<.01&&(Math.abs(z)<.01||Math.abs(z-.4)<.01)?(staggered&&z>.1?1.4:1.2):null,
    colorAt:()=>new THREE.Color('#888888'),
    sideReliefAt:(x,z,h,low,dx)=>dx===normal?()=>unequal&&z>.1?.4:.2:null});
  const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
  let connectors=0;
  for(let i=0;i<p.count;i+=4){
    if(Math.abs(n.getZ(i))<.9)continue;
    const v=Array.from({length:4},(_,j)=>new THREE.Vector3().fromBufferAttribute(p,i+j));
    if(!v.every(q=>Math.abs(q.z-.2)<1e-5)||Math.min(...v.map(q=>q.y))<.19||Math.max(...v.map(q=>q.y))>.81)continue;
    // Side walls at the seam must only connect .2 and .4 depth, never return
    // to the original x=+/- .2 plane and create a thin protruding fin.
    const x=v.map(q=>q.x*normal);
    if(unequal){assert(Math.max(...x)<1e-5&&Math.min(...x)>-.20001);connectors++;}
    else assert.fail('Equal adjacent recesses retain an internal vertical fin');
  }
  if(unequal)assert(connectors>0,'Missing connector between unequal recesses');
  mesh.geometry.dispose();mesh.material.dispose();
}
console.log('Equal-depth recesses join without fins; unequal depths connect only their difference, including staggered heights and both orientations.');
