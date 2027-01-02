import test from 'node:test'
import assert from 'node:assert/strict'
import {flashlightFixture} from './flashlight-fixture.ts'
import {makeFlashlightArt,flashlightCore,flashlightRange,flashlightSpread} from '../worldgen/flashlight-art.ts'
import {traceLightFan,traceHeadlight} from '../worldgen/road-headlight-art.ts'
import {change,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {restore} from '../persistence.ts'

test('Actual mapped physical torch fan: GDD angles/range, same native closed/open door/material, cached live state, peer and no authority change',()=>{
 const {w,scene,door,origin,peer,yaw,peerYaw,batteries}=flashlightFixture(['p','q']),art=makeFlashlightArt(),xy=(x:number,y:number)=>[x,y],before=JSON.stringify(w)
 const a=art.cast(scene,w,origin,yaw)!,again=art.cast(scene,w,origin,yaw)!;assert.equal(a.cast,again.cast);assert.equal(JSON.stringify(w),before)
 const closed=art.project(scene,w,origin,yaw,xy)!;assert.ok(closed.centreReach>.8&&closed.centreReach<1.10);assert.ok(!traversable(scene,w,origin,peer,'vision'))
 assert.equal(closed.core,24);assert.equal(closed.peripheral,54);assert.equal(closed.range,16);assert.equal(flashlightCore*180/Math.PI,12);assert.equal(flashlightSpread*180/Math.PI,27)
 const unobstructed=traceLightFan({x:0,y:0,height:0},0,flashlightRange,flashlightSpread,1,[]);assert.ok(unobstructed.ends.every(e=>Math.abs(distance({x:0,y:0},e)-16)<1e-8));assert.ok(Math.abs(Math.atan2(unobstructed.ends[0].y,unobstructed.ends[0].x)+flashlightSpread)<1e-8)
 change(w,door.id,{open:true});const open=art.project(scene,w,origin,yaw,xy)!,b=art.project(scene,w,peer,peerYaw,xy)!;assert.ok(open.centreReach>3&&b.centreReach>2.8&&traversable(scene,w,origin,peer,'vision'));assert.ok(open.rays<=93&&b.rays<=93&&open.wallCount<=320)
 const rotated=art.project(scene,w,origin,yaw,(x,y)=>[-y,x])!;assert.equal(rotated.centreReach,open.centreReach);assert.deepEqual(rotated.beam.ends,open.beam.ends.map(([x,y])=>[-y,x]));assert.ok(rotated.beam.angles.every(a=>a.alpha>=0&&a.alpha<=1))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),reloaded=makeFlashlightArt().project(scene,saved,origin,yaw,xy)!;assert.equal(reloaded.centreReach,open.centreReach);assert.deepEqual(reloaded.beam.ends,open.beam.ends)
 change(w,door.id,{open:false});const reclosed=art.project(scene,w,origin,yaw,xy)!;assert.equal(reclosed.centreReach,closed.centreReach);assert.ok(!traversable(scene,w,origin,peer,'vision'))
 assert.equal(w.players.p.light,false);for(const id of batteries)assert.equal(w.store!.items[id].charge,100)
 console.log('ROTLINE_REAL_FLASHLIGHT '+JSON.stringify({door:door.id,closed:closed.centreReach,open:open.centreReach,peer:b.centreReach,rays:[closed.rays,open.rays,b.rays],worldUnchanged:true,rotation:true,restart:true}))
})
