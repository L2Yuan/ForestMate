import assert from 'node:assert/strict';
import { Group } from 'three';
import { createPlantLayer } from '../src/planting.js';

const root=new Group();
const layer=createPlantLayer({root,groundHeight:()=>0,plantable:()=>true},'meadow');
const make=(id,plant)=>({id,map:'meadow',plant,site:{x:0,z:0,turn:0}});
const oak=make('oak','大树'), shrub=make('shrub','最小灌木丛');
let queue=new Map(),next=0,now=0,reduced=false;
globalThis.matchMedia=()=>({matches:reduced});
globalThis.requestAnimationFrame=f=>{queue.set(++next,f);return next};
globalThis.cancelAnimationFrame=id=>queue.delete(id);
Object.defineProperty(globalThis,'performance',{value:{now:()=>now},configurable:true});
function advance(ms){now+=ms;const current=queue;queue=new Map();current.forEach(f=>f(now));}
function tree(id){return root.children[0].children.find(o=>o.userData.recordId===id);}
layer.records([oak,shrub]);
const a=tree('oak'),b=tree('shrub'),sa=a.scale.clone(),sb=b.scale.clone();
layer.grow('oak');advance(110);
for(let i=0;i<20;i++){
  assert.ok(a.scale.x>sa.x*.12);layer.records([oak,shrub]);layer.grow('oak');
  assert.ok(a.scale.equals(sa.clone().multiplyScalar(.12)));assert.equal(queue.size,1);advance(10);
}
layer.grow('shrub');assert.equal(queue.size,2);advance(825);assert.ok(!a.scale.equals(sa));advance(15);assert.ok(a.scale.equals(sa));assert.ok(!b.scale.equals(sb));advance(10);
assert.ok(a.scale.equals(sa)&&b.scale.equals(sb));assert.equal(queue.size,0);
layer.grow('shrub');assert.ok(!b.scale.equals(sb));advance(850);assert.ok(b.scale.equals(sb));
reduced=true;layer.grow('oak');assert.equal(queue.size,0);assert.ok(a.scale.equals(sa));
reduced=false;layer.grow('oak');layer.records([make('oak','中树')]);const replacement=tree('oak'),standard=replacement.scale.clone();
advance(200);assert.ok(replacement.scale.equals(standard));assert.equal(queue.size,0);
console.log('Tree growth regression passed');
