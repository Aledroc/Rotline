import assert from 'node:assert/strict'
import {bicycleFixture} from './bicycle-fixture.ts'
import {gripGuard} from './vehicle-grip-fixture.ts'
import {hullOverlap,roadBounds} from '../worldgen/road-vehicle-state.ts'
import {bicyclePhysics} from '../worldgen/bicycle-state.ts'
import {bicycleSurface} from '../worldgen/bicycle-control.ts'
import {verify} from '../inventory/ledger.ts'
/** Same actual new-world bike fixture/straight road, one existing ordinary
 * parked motor body in legal isolated pre-start pose ahead, no altered map,
 * no runtime teleport, no dummy obstacle or control override. */
export function bicycleMotionFixture(ids:readonly [string,string]){
 const f=bicycleFixture(ids),{w,scene,bike}=f,parked=w.roadVehicles!.find(v=>v.kind==='hatchback')??w.roadVehicles!.find(v=>v.kind==='sedan')!,before={...parked},c=Math.cos(bike.yaw),s=Math.sin(bike.yaw)
 let at=0
 for(const metres of [18,20,22,24,16]){
  const pose={...parked,x:bike.x+c*metres,y:bike.y+s*metres,level:0,yaw:bike.yaw,speed:0,track:undefined};Object.assign(parked,pose)
  if(!gripGuard(w,scene,parked,pose,pose)||hullOverlap(bike,bicyclePhysics,parked,roadBounds(parked))){Object.assign(parked,before);continue}
  let first=0;for(let m=.2;m<=metres;m+=.2){const q={...bike,x:bike.x+c*m,y:bike.y+s*m};if(!bicycleSurface(w,scene,bike,q)){if(hullOverlap(q,bicyclePhysics,parked,roadBounds(parked)))first=m;break}}
  if(first>9){at=first;break}Object.assign(parked,before)
 }
 assert.ok(at>9,'actual existing motor hull in real native bicycle route');assert.ok(verify(w.store!));console.log('ROTLINE_REAL_BIKE_MOTION_ROUTE '+JSON.stringify({road:f.road,parked:parked.id,firstHull:at,x:parked.x,y:parked.y}));return {...f,parked,firstHull:at}
}
