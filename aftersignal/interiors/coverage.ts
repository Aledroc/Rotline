/** V5 generation-time free-floor connectivity. Validate the complete usable
 * physical floor, not just the list of placed fixture/door goal points.
 * No runtime scan, no changes to historical layouts, no raster collision. */
import {width,depth,inBox,world} from './geometry.ts'
import {distance,type XY} from '../worldgen/spatial.ts'
import {pass,interiorPath} from './navigation.ts'
import type {Interior} from './model.ts'
import {zoneContains} from './facade-aprons.ts'
const neighbors=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]] as const
export type FloorPocket={area:number,centre:XY,zone:string}
export type FloorCoverage={step:number,walkable:number,reachable:number,unreachable:number,pockets:FloorPocket[],thinResidual:number}
/** Caller first proves the ordinary goal graph. Each reachable goal can
 * seed the exact walk grid, avoiding accidental rejection of a real 0.9m
 * doorway because a regular sampling line missed its narrow centre.
 * Candidate orphan components additionally get the actual finer route
 * search. Structural/furniture area and thin non-standing wall margins
 * are counted apart; they are not false inaccessible rooms. */
export function floorCoverage(f:Interior):FloorCoverage{
 const b=f.outline.bounds,step=Math.max(.25,Math.ceil(Math.max(width(b),depth(b))/180*4)/4),nx=Math.ceil(width(b)/step),ny=Math.ceil(depth(b)/step),count=nx*ny
 const at=(i:number):XY=>({x:b.left+(i%nx+.5)*step,y:b.bottom+(Math.floor(i/nx)+.5)*step})
 const floor=new Uint8Array(count),seen=new Uint8Array(count);let cells=0,thin=0
 for(let i=0;i<count;i++){
  const q=at(i)
  if(pass(f,q,q)){floor[i]=1;cells++}
  else if(pass(f,q,q,.025)&&!f.zones.slice(1).some(z=>zoneContains(z,q)))thin++
 }
 const queue:number[]=[],push=(i:number)=>{if(!seen[i]){seen[i]=1;queue.push(i)}}
 for(const goal of f.goals){
  const q=goal.local,x=Math.floor((q.x-b.left)/step),y=Math.floor((q.y-b.bottom)/step)
  for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){
   const u=x+dx,v=y+dy,i=v*nx+u
   if(u>=0&&u<nx&&v>=0&&v<ny&&floor[i]&&pass(f,q,at(i)))push(i)
  }
 }
 function expand(list:number[],flag:number){
  for(let k=0;k<list.length;k++){
   const i=list[k],x=i%nx,y=Math.floor(i/nx),p=at(i)
   for(const [dx,dy] of neighbors){const u=x+dx,v=y+dy,j=v*nx+u
    if(u<0||u>=nx||v<0||v>=ny||!floor[j]||seen[j]||!pass(f,p,at(j)))continue
    seen[j]=flag;list.push(j)
   }
  }
 }
 expand(queue,1)
 let reached=queue.length;const pockets:FloorPocket[]=[]
 for(let i=0;i<count;i++)if(floor[i]&&!seen[i]){
  const group=[i];seen[i]=2;expand(group,2)
  const area=group.length*step*step
  // Grid sampling can split a narrow valid route. Check the real geometry
  // at a representative walkable point from the nearest already-proven
  // goal(s). Tiny sub-person sampling residue is separately recorded in
  // unreachable; it is not mislabelled as a functional missing room.
  const q=at(group[Math.floor(group.length/2)]),goals=f.goals.slice().sort((a,b)=>distance(a.local,q)-distance(b.local,q)).slice(0,3)
  if(goals.some(g=>!!interiorPath(f,world(f.frame,g.local,f.level),world(f.frame,q,f.level)))){reached+=group.length;continue}
  if(area>=.49)pockets.push({area,centre:q,zone:f.zones.slice(1).find(z=>zoneContains(z,q))?.kind??'hall'})
 }
 return {step,walkable:cells*step*step,reachable:reached*step*step,unreachable:(cells-reached)*step*step,pockets:pockets.sort((a,b)=>b.area-a.area),thinResidual:thin*step*step}
}
