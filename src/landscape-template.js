import * as THREE from 'three';
import {terrainNoise} from './terrain-noise.js';
import {GROUND_CELL as CELL,GROUND_STEP,LANDSCAPE_REFERENCE_RADIUS} from './map-layout.js';

const HALF=Math.floor(LANDSCAPE_REFERENCE_RADIUS/CELL);
function seeded(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let n=Math.imul(seed^seed>>>15,1|seed);n=n+Math.imul(n^n>>>7,61|n)^n;return ((n^n>>>14)>>>0)/4294967296;};}
const snap=value=>Math.round(value/CELL)*CELL;
const mound=(x,z,cx,cz,w,d,h)=>h*Math.exp(-(((x-cx)/w)**2+((z-cz)/d)**2));
// Hand-shaped shoreline: slanted northern shoulder, a narrow waist, then a
// broader southern bank. Signed edge distance also drives the ice transition.
const snowCorner=[[27,2],[21,2.8],[16,4],[12,6],[8,7.6],[7.8,10],[8.6,12],[9,15],[10.8,18],[11.4,22],[10.8,27],[27,27]];
function polygonDistance(x,z,points){
  let inside=false,distance=Infinity;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,az]=points[j],[bx,bz]=points[i],dx=bx-ax,dz=bz-az;
    const t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    distance=Math.min(distance,Math.hypot(x-ax-t*dx,z-az-t*dz));
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
  }
  return inside?distance:-distance;
}
// Broad terrain zones replace the former contrasting path stripe.
export function lakeAt(x,z){
  // Preserve the planting interior while shaping the shore to the sketch.
  const shore=2.9+Math.sin(z*.22)*1.5+Math.sin(z*.43)*.45;
  const mainland=shore-x;
  const peninsula=polygonDistance(x,z,snowCorner);
  return 1+Math.max(mainland,peninsula)/8;
}

function inside(x,z){return Math.hypot(x/(HALF*CELL),z/(HALF*CELL))<1.015+terrainNoise(x*.1,z*.1,13)*.015;}
export const coastAt=z=>{
  // Broad, shallow bays and shoulders: less than two .4 cells either way.
  // Fade out before the beach and keep the arch junction at z=-10 fixed.
  const cliffBend=(.45*Math.sin((z+10)*.55)+.18*Math.sin((z+10)*.97))
    *(1-THREE.MathUtils.smoothstep(z,-5,1));
  return -7.8+Math.sin(z*.12)*2-7.4*THREE.MathUtils.smoothstep(z,-1,17)+cliffBend;
};
export const CLIFF_GROOVES=[-19.6,-16.4,-14.8,-11.6,-8.4,-6.8,-4];
export function cliffFaceAt(z){
  let recess=0;
  for(let i=0;i<CLIFF_GROOVES.length;i++){
    const distance=Math.abs(snap(z)-CLIFF_GROOVES[i]);
    // Shallow .2 steps retain the vertical seams without deep abrupt cuts.
    const width=[.4,.6,.4,.8,.6,.4,.6][i];
    recess=Math.max(recess,distance<width+.01?.4:distance<width+.41?.2:0);
  }
  return coastAt(z)+recess;
}
const seaAt=(x,z)=>x<cliffFaceAt(z);
export const beachWidth=z=>.2+6.0*THREE.MathUtils.smoothstep(z,-2,10);
export const coastalRise=z=>THREE.MathUtils.smoothstep(-z,-5,14);
const beachBlend=z=>THREE.MathUtils.smoothstep(z,-6,7);
export function createLandscapeHeightSampler(winter){
  const heightCache=new Map();
  function groundHeight(x,z){
    x=snap(x);z=snap(z);const key=`${x},${z}`;
    if(heightCache.has(key))return heightCache.get(key);
    if(winter?Math.hypot(x,z)>HALF*CELL+.000001:(Math.abs(x)>HALF*CELL+.000001||Math.abs(z)>HALF*CELL+.000001||!inside(x,z))){heightCache.set(key,null);return null;}
    if(!winter&&seaAt(x,z)){heightCache.set(key,.2);return .2;}
    let height=.6+mound(x,z,-8,-7,6.5,7,4.2)+mound(x,z,10,8,7,6,2.5)
      +mound(x,z,-9,11,5,5,1.4)+mound(x,z,3,-17,9,5,3.2)+mound(x,z,15,13,6,8,2.1)+terrainNoise(x*.19,z*.19,winter?31:29)*.4;
    if(winter){
      const distance=lakeAt(x,z);
      const corner=x>7&&z>2;
      const interior=corner?1.4:height*.68+.65;
      height=distance<1?.2:Math.min(interior,.3+(distance-1)*5.8);
    }else{
      const distance=x-coastAt(z),width=beachWidth(z),rise=coastalRise(z);
      // A lower, longer shoulder descends inland without a steep ridge.
      const ridge=4.0*rise*Math.exp(-((distance/11.2)**2));
      height=.8+ridge+mound(x,z,12,9,8,8,.55)+terrainNoise(x*.12,z*.12,29)*.2;
      // One southern beach grows into a wide sandy/earthy slope. Northward the
      // same coastline becomes progressively higher, exposed rock.
      const beachHeight=THREE.MathUtils.lerp(.28+distance*.10,height,THREE.MathUtils.smoothstep(distance,.8,width+6.5));
      height=THREE.MathUtils.lerp(height,beachHeight,beachBlend(z));
      // Local broad shelves interrupt the continuous contour staircase.
      const inland=THREE.MathUtils.smoothstep(distance,width+1,width+4);
      for(const [cx,cz,rx,rz,level] of [[0,-12,3.8,3,2.2],[5,-5,4,3.6,1.2],[1,6,3.8,2.8,.8]]){
        const radius=Math.hypot((x-cx)/rx,(z-cz)/rz);
        const blend=(1-THREE.MathUtils.smoothstep(radius,.35,1))*inland;
        height+=THREE.MathUtils.clamp(level-height,-.4,.4)*blend;
      }
    }
    const quantized=Math.max(.2,Math.round(height/GROUND_STEP)*GROUND_STEP);
    heightCache.set(key,quantized);return quantized;
  }
  return groundHeight;
}

export function createSnowfall(radius,groundHeight,random=seeded(92746)){
  const ceiling=21*radius/LANDSCAPE_REFERENCE_RADIUS;
  const transform=new THREE.Object3D();
  // Two instanced cube layers keep a visible size in an orthographic camera.
  const snowfall=new THREE.Group();snowfall.name='voxel-snowfall';
  for(const [count,size,speed,opacity] of [[360,.12,1.2,.78],[160,.21,1.8,.95]]){
    const flakeCount=Math.max(1,Math.round(count*(radius/LANDSCAPE_REFERENCE_RADIUS)**2));
    const flakes=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:'#f5fbff',transparent:true,opacity,depthWrite:false,toneMapped:false}),flakeCount);
    flakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    flakes.userData.flakes=Array.from({length:flakeCount},()=>({x:(random()-.5)*radius*2,z:(random()-.5)*radius*2,y:random()*ceiling,size:size*(.75+random()*.5),speed:speed*(.8+random()*.5),phase:random()*6.28}));
    flakes.frustumCulled=false;snowfall.add(flakes);
  }
  function update(time,delta){
    if(!snowfall?.visible)return;
    for(const layer of snowfall.children){
      layer.userData.flakes.forEach((f,i)=>{
        f.y-=f.speed*delta;f.x+=(.22+Math.sin(time*.65+f.phase)*.16)*delta;
        if(f.y<(groundHeight(f.x,f.z)??.2)+.12){f.y=ceiling-2+random()*2;f.x=(random()-.5)*radius*2;f.z=(random()-.5)*radius*2;}
        if(f.x>radius)f.x=-radius;
        transform.position.set(f.x,f.y,f.z);transform.rotation.set(0,0,0);transform.scale.setScalar(f.size);transform.updateMatrix();layer.setMatrixAt(i,transform.matrix);
      });layer.instanceMatrix.needsUpdate=true;
    }
  }
  update(0,0);
  return {snowfall,update};
}

export const STUMP_SITES=[[-8,5,0],[-4,-8,Math.PI/2],[2,15,Math.PI],[-13,-6,Math.PI*1.5]];

export function* snowLogSites(groundHeight){
  for(const [cx,cz,length,angle] of [[-10,3,5.8,.35],[-4,-11,4.6,-.55],[-2,14,5.2,.8]]){
    // Search a nearby snow shelf using the entire footprint, including both
    // sides of the log. Embed slightly into the lowest point, never balance
    // a horizontal trunk on the highest of just three samples.
    let best=null;
    for(const ox of [-2,-1,0,1,2])for(const oz of [-2,-1,0,1,2])for(const turn of [0,.35,-.35]){
      const a=angle+turn,dx=Math.cos(a),dz=-Math.sin(a),x=cx+ox,z=cz+oz,samples=[];
      for(let t=-length/2;t<=length/2+.01;t+=.2)for(const lateral of [-.47,0,.47]){
        const px=x+dx*t+Math.sin(a)*lateral,pz=z+dz*t+Math.cos(a)*lateral;
        const h=groundHeight(px,pz);samples.push({x:px,z:pz,h});
      }
      if(samples.some(p=>p.h===null||lakeAt(p.x,p.z)<1.1))continue;
      const low=Math.min(...samples.map(p=>p.h)),high=Math.max(...samples.map(p=>p.h));
      const score=high-low+Math.hypot(ox,oz)*.018;
      if(!best||score<best.score)best={x,z,a,dx,dz,low,high,samples,score};
    }
    if(!best||best.high-best.low>.6)throw new Error('No supported snow shelf for fallen log');
    yield {...best,length};
  }
}

