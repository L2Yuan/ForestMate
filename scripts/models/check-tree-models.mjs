import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TREE_MODELS, createReferenceTreeGeometry } from '../../src/reference-trees.js';

assert.equal(TREE_MODELS.filter(model=>model.family==='violet').length,6);
assert.equal(TREE_MODELS.filter(model=>model.family==='winter').length,4);
const loader=new GLTFLoader(),fingerprints=new Set(),reports=[];
for(const spec of TREE_MODELS){
  // Construction checks that all occupied cells are connected to the stem.
  const geometry=createReferenceTreeGeometry(spec.id),positions=geometry.attributes.position;
  assert([...positions.array].every(Number.isFinite),`${spec.code}: invalid positions`);
  assert([...geometry.attributes.normal.array].every(Number.isFinite),`${spec.code}: invalid normals`);
  assert([...geometry.attributes.color.array].every(value=>value>=0&&value<=1),`${spec.code}: invalid colors`);
  assert.equal(geometry.boundingBox.min.y,0,`${spec.code}: trunk must start on the ground`);
  if(spec.family==='winter')assert(geometry.userData.snowPatches>=4,`${spec.code}: missing snow caps`);
  for(let i=0;i<geometry.index.count;i+=3){
    const [a,b,c]=[0,1,2].map(offset=>geometry.index.getX(i+offset));
    assert(a<positions.count&&b<positions.count&&c<positions.count);
    const p=new THREE.Vector3().fromBufferAttribute(positions,a),q=new THREE.Vector3().fromBufferAttribute(positions,b),r=new THREE.Vector3().fromBufferAttribute(positions,c);
    const face=q.sub(p).cross(r.sub(p));
    assert(face.lengthSq()>1e-14,`${spec.code}: degenerate triangle`);
    assert(face.dot(new THREE.Vector3().fromBufferAttribute(geometry.attributes.normal,a))>0,`${spec.code}: inverted face`);
  }
  const fingerprint=createHash('sha256').update(Buffer.from(positions.array.buffer)).digest('hex');
  assert(!fingerprints.has(fingerprint),`${spec.code}: repeated model`);fingerprints.add(fingerprint);
  const bytes=await readFile(new URL(`../../exports/models/${spec.id}.glb`,import.meta.url));
  assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  let mesh;gltf.scene.traverse(object=>{if(object.isMesh)mesh=object;});
  assert(mesh,`${spec.code}: GLB does not load`);
  assert.equal(mesh.geometry.attributes.position.count,positions.count);
  assert.equal(mesh.geometry.index.count,geometry.index.count);
  assert.equal(mesh.geometry.attributes.color.count,geometry.attributes.color.count);
  assert.equal(mesh.material.roughness,1);assert.equal(mesh.material.metalness,0);
  const actual=new THREE.Box3().setFromObject(gltf.scene);
  assert(actual.min.distanceTo(geometry.boundingBox.min)<1e-5&&actual.max.distanceTo(geometry.boundingBox.max)<1e-5,`${spec.code}: export changed dimensions`);
  reports.push({model:spec.code,triangles:geometry.index.count/3,height:+geometry.boundingBox.max.y.toFixed(2),snowPatches:geometry.userData.snowPatches});
  geometry.dispose();mesh.geometry.dispose();mesh.material.dispose();
}
console.table(reports);
console.log('All 10 models are connected, distinct and successfully reloaded from GLB.');
