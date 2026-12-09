import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createMapWorld,MAPS} from '../src/map-worlds.js';
import {readFileSync} from 'node:fs';


assert.deepEqual(Object.keys(MAPS),['meadow','garden','winter','violet']);
const controls=readFileSync(new URL('../src/interface.jsx',import.meta.url),'utf8');
assert.deepEqual([...controls.matchAll(/<button data-map="([^"]+)"/g)].map(m=>m[1]),Object.keys(MAPS));
assert(!readFileSync(new URL('../src/maps.js',import.meta.url),'utf8').includes('ShadowMaterial'),'Bottom shadow catcher is still enabled');
for(const id of Object.keys(MAPS)){
  const world=createMapWorld(id),size=world.bounds.getSize(new THREE.Vector3());
  const diameter=20;
  assert.equal(world.radius,diameter/2);
  assert(Math.abs(size.x-diameter)<.81,`${id} width is not the intended diameter`);
  assert(Math.abs(size.z-diameter)<.81,`${id} depth is not the intended diameter`);
  assert.equal(world.stats.trees,0,'Empty map contains record/demo trees');
  assert.equal(world.planting.length,0);
  world.root.traverse(o=>assert(!o.name.startsWith('sample-trees-'),'Demo tree batch remains in empty world'));
  for(const tree of world.planting)assert(Math.hypot(tree.x,tree.z)+tree.radius<=7.65,'Crown reaches cloud belt');
  if(id==='garden'){
    assert.equal(world.stats.flowerBeds,3);
    for(const [x,z] of [[7.5,0],[-7.5,0],[0,7.5],[0,-7.5]])assert(!world.pathAt(x,z),'Perimeter ring road remains');
    assert(world.waterfallLinks.length>0);
    for(const {upper,lower,curtain} of world.waterfallLinks){
      assert(Math.abs(upper.z+upper.d/2-(lower.z-lower.d/2))<1e-6,'Water cells do not touch');
      const edge=upper.z+upper.d/2;
      assert(curtain.position.z-curtain.scale.z/2<=edge&&curtain.position.z+curtain.scale.z/2>=edge,'Curtain detached from cliff');
      assert(curtain.position.y+curtain.scale.y/2>=upper.y,'Curtain misses upstream water');
      assert(curtain.position.y-curtain.scale.y/2<=lower.y,'Curtain ends above pool');
      assert.equal(curtain.scale.x,upper.w,'Waterfall width differs from channel');
    }
  }
  if(id==='winter'){
    assert(world.stats.fallenLogs>=2&&world.stats.stumps>=3,'Missing winter fallen wood');
    assert(!world.lakeExtension,'Water extends outside the circular map');
    assert.equal(world.logSupports.length,3);
    for(const log of world.logSupports){
      assert.equal(log.mesh.position.y,log.bottom);
      assert(log.samples.every(sample=>Number.isFinite(sample.h)&&log.bottom<=sample.h+.001),'Fallen trunk floats above snow');
    }
    assert.equal(world.snowfall.children.length,2);
    assert(world.snowfall.children.every(layer=>layer.isInstancedMesh));
    const layer=world.snowfall.children[0],before=layer.instanceMatrix.array.slice();
    world.update(2,.1);assert.notDeepEqual(layer.instanceMatrix.array,before,'Snow does not fall');
    world.setMotion(false);assert(!world.snowfall.visible);
    world.setMotion(true);assert(world.snowfall.visible);
  }
  if(id==='violet'){
    assert(world.stats.seaStacks>0,'Coastal rock stack is missing');
    assert(world.mist&&world.mist.root.children.length===4);
    world.mist.root.traverse(o=>{if(o.isMesh){assert.equal(o.geometry.type,'BoxGeometry');assert.equal(o.material.color.getHex(),0xffffff);assert(o.material.transparent&&!o.material.depthWrite);}});
    const fastCloud=world.mist.root.children[0],start=fastCloud.position.clone();world.update(3,.1);
    assert(start.distanceTo(fastCloud.position)>.5,'Block mist movement is barely perceptible');
    const first=world.mist.root.children[0],before=first.position.clone();world.update(20,.1);
    assert(!first.position.equals(before),'Coastal mist does not drift');
    const paused=first.position.clone();world.update(40,.1,false);assert(first.position.equals(paused),'Paused mist still drifts');
  }
  if(id==='meadow')assert(world.stats.mushrooms>0&&world.stats.leaves>0,'Natural small scenes are missing');
  world.root.traverse(object=>{
    if(object.isInstancedMesh){assert([...object.instanceMatrix.array].every(Number.isFinite));}
    if(object.geometry?.attributes.position)assert([...object.geometry.attributes.position.array].every(Number.isFinite));
  });
  world.clouds.setEnabled(true);assert.equal(world.clouds.enabled.value,1);assert(world.clouds.root.visible);
  assert.equal(world.clouds.root.children.length,144);
  for(const cloud of world.clouds.root.children){
    assert(Math.hypot(cloud.position.x/world.radius,cloud.position.z/world.radius)>=.99,'Cloud intrudes into central grove');
    assert(cloud.material.transparent&&!cloud.material.depthWrite);
    assert(cloud.material.opacity>=.4,'Border cloud layer is too faint');
    const p=cloud.geometry.attributes.position;
    // Merged boxes retain 24 vertices each; check the nearest point of each box,
    // including a margin for animated drift, against the protected planting area.
    for(let start=0;start<p.count;start+=24){
      const bounds=new THREE.Box3();for(let i=start;i<start+24;i++)bounds.expandByPoint(new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i)).multiply(cloud.scale).add(cloud.position));
      const near=bounds.clampPoint(new THREE.Vector3(),new THREE.Vector3());
      assert(Math.hypot(near.x,near.z)-.18>7.65,'Cloud box drifts into tree crowns');
    }
  }
  world.clouds.update(5);world.update(5,.016);world.setMotion(false);
  world.clouds.setEnabled(false);assert.equal(world.clouds.enabled.value,0);assert(!world.clouds.root.visible);
  console.log(id,{width:size.x,depth:size.z,trees:world.stats.trees});world.dispose();
}


console.log('Four empty maps: order, terrain bounds, no demo trees or bottom shadow, connected water, snow scenery, moving mist and cloud switches passed.');
