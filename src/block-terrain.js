import * as THREE from 'three';

// Solid voxel columns: horizontal tops and only exposed vertical step faces.
export function createBlockTerrain({cellSize,halfGrid,bottom,heightAt,colorAt,sideColorAt,sideReliefAt,skipColumn}) {
  const columns=new Map(),positions=[],normals=[],colors=[],indices=[];
  let recessedFaces=0,recessedTiles=0;
  const key=(x,z)=>`${x},${z}`;
  for(let x=-halfGrid;x<=halfGrid;x++)for(let z=-halfGrid;z<=halfGrid;z++){
    const height=heightAt(x*cellSize,z*cellSize);
    if(height!==null)columns.set(key(x,z),{x,z,height,color:colorAt(x*cellSize,z*cellSize)});
  }
  function face(vertices,normal,color){
    const start=positions.length/3;
    for(const vertex of vertices){positions.push(...vertex);normals.push(...normal);colors.push(color.r,color.g,color.b);}
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  // Cut relief into the exposed surface itself. Each recessed tile includes
  // the small return faces to its neighbours, rather than overlapping boxes.
  function recessedFace(vertices,normal,color,relief,columnX,columnZ,dx,dz){
    const [start,top,,end]=vertices,across=1,rows=Math.max(1,Math.round((top[1]-start[1])/.2));
    const depths=Array.from({length:rows},(_,j)=>Array.from({length:across},(_,i)=>{
      const u=(i+.5)/across,y=start[1]+(j+.5)*(top[1]-start[1])/rows;
      return j===rows-1?0:THREE.MathUtils.clamp(relief(start[0]+(end[0]-start[0])*u,y,start[2]+(end[2]-start[2])*u),0,cellSize);
    }));
    function point(u,v,depth){return [start[0]+(end[0]-start[0])*u-normal[0]*depth,start[1]+(top[1]-start[1])*v,start[2]+(end[2]-start[2])*u-normal[2]*depth];}
    // Look across the shared edge in WORLD space, including unequal column
    // heights. A neighbouring recess is not an untouched outer rock face.
    function neighbourDepth(direction,y){
      const tx=Math.round((end[0]-start[0])/cellSize),tz=Math.round((end[2]-start[2])/cellSize);
      const nx=columnX+direction*tx,nz=columnZ+direction*tz;
      const neighbour=columns.get(key(nx,nz));
      if(!neighbour||y>=neighbour.height)return 0;
      const low=columns.get(key(nx+dx,nz+dz))?.height??bottom;
      if(y<=low)return 0;
      const adjacent=sideReliefAt?.(nx*cellSize,nz*cellSize,neighbour.height,low,dx,dz);
      if(!adjacent)return 0;
      const rowCount=Math.max(1,Math.round((neighbour.height-low)/.2));
      if(y>=neighbour.height-(neighbour.height-low)/rowCount)return 0;
      return THREE.MathUtils.clamp(adjacent(nx*cellSize+dx*cellSize/2,y,nz*cellSize+dz*cellSize/2),0,cellSize);
    }
    function rim(a,b,c,d){
      const ab=new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a));
      const ac=new THREE.Vector3().fromArray(c).sub(new THREE.Vector3().fromArray(a));
      face([a,b,c,d],ab.cross(ac).normalize().toArray(),color.clone().multiplyScalar(.88));
    }
    for(let j=0;j<rows;j++)for(let i=0;i<across;i++){
      const depth=depths[j][i],u0=i/across,u1=(i+1)/across,v0=j/rows,v1=(j+1)/rows;
      face([point(u0,v0,depth),point(u0,v1,depth),point(u1,v1,depth),point(u1,v0,depth)],normal,color.clone().multiplyScalar((1-depth*.75)*(relief.shade?.(start[0],start[1]+(j+.5)*(top[1]-start[1])/rows,start[2])??1)));
      if(depth>0)recessedTiles++;
      const y=start[1]+(j+.5)*(top[1]-start[1])/rows;
      const left=depths[j][i-1]??neighbourDepth(-1,y),right=depths[j][i+1]??neighbourDepth(1,y),below=depths[j-1]?.[i]??depth,above=depths[j+1]?.[i]??0;
      if(depth>left+1e-6)rim(point(u0,v0,left),point(u0,v1,left),point(u0,v1,depth),point(u0,v0,depth));
      if(depth>right+1e-6)rim(point(u1,v0,depth),point(u1,v1,depth),point(u1,v1,right),point(u1,v0,right));
      if(depth>below+1e-6)rim(point(u0,v0,depth),point(u1,v0,depth),point(u1,v0,below),point(u0,v0,below));
      if(depth>above+1e-6)rim(point(u0,v1,above),point(u1,v1,above),point(u1,v1,depth),point(u0,v1,depth));
    }
    recessedFaces++;
  }
  for(const {x,z,height:h,color} of columns.values()){
    if(skipColumn?.(x*cellSize,z*cellSize))continue;
    const l=(x-.5)*cellSize,r=(x+.5)*cellSize,b=(z-.5)*cellSize,f=(z+.5)*cellSize;
    face([[l,h,f],[r,h,f],[r,h,b],[l,h,b]],[0,1,0],color);
    for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){
      const low=columns.get(key(x+dx,z+dz))?.height??bottom;
      if(low>=h)continue;
      const side=sideColorAt?.(x*cellSize,z*cellSize,h,low)??color.clone().multiplyScalar(.86);
      const relief=sideReliefAt?.(x*cellSize,z*cellSize,h,low,dx,dz);
      const emit=(vertices,normal)=>relief?recessedFace(vertices,normal,side,relief,x,z,dx,dz):face(vertices,normal,side);
      if(dx===1)emit([[r,low,b],[r,h,b],[r,h,f],[r,low,f]],[1,0,0]);
      if(dx===-1)emit([[l,low,f],[l,h,f],[l,h,b],[l,low,b]],[-1,0,0]);
      if(dz===1)emit([[r,low,f],[r,h,f],[l,h,f],[l,low,f]],[0,0,1]);
      if(dz===-1)emit([[l,low,b],[l,h,b],[r,h,b],[r,low,b]],[0,0,-1]);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  mesh.castShadow=mesh.receiveShadow=true;mesh.name='voxel-ground';
  mesh.userData={terrainTiles:columns.size,cellSize,voxelTerrain:true,recessedFaces,recessedTiles};
  return mesh;
}
