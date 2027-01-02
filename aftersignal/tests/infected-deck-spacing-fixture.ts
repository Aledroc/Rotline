import assert from 'node:assert/strict'
import {bridgeFixture} from './infected-bridge-fixture.ts'
import {clear} from '../sim.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {planAt,traversable} from '../worldgen/scene.ts'
/** Test-only original mapped bridge and physical dry banks. Saved players
 * stand a little farther from the outlet so crossing is observed before
 * melee contact. No new lane, map, deck or runtime test hook. */
export function deckSpacingFixture(ids:readonly string[],count=6){
 const f=bridgeFixture(ids,count),{w,scene,bridge}=f,forward=axis(bridge.exit,bridge.end),side=leftNormal(forward)
 assert.ok(bridge.lane.bridge&&bridge.lane.foot&&!bridge.lane.vehicle&&bridge.lane.width>=1.5,'actual pedestrian bridge supports native soft spacing')
 const target=[3,2.5,2,1.5].flatMap(d=>[0,.5,-.5,1,-1].map(n=>({...offset(offset(bridge.end,forward,d),side,n),level:0}))).find(p=>distance(bridge.exit,p)>3.5&&clear(w,p)&&!planAt(scene,p)&&traversable(scene,w,bridge.end,p))
 assert.ok(target,'actual farther dry-bank reachable player')
 const positions:{x:number,y:number,level:number}[]=[target]
 for(const id of ids.slice(1)){
  let p:{x:number,y:number,level:number}|undefined
  for(const n of [.75,-.75,1,-1]){
   const q:{x:number,y:number,level:number}={...offset(target,side,n),level:0}
   if(clear(w,q)&&!planAt(scene,q)&&traversable(scene,w,target,q)&&positions.every((v):boolean=>distance(q,v)>.55)){p=q;break}
  }
  assert.ok(p,'actual adjacent reachable dry-bank peer');positions.push(p)
 }
 for(const [i,id] of ids.entries())Object.assign(w.players[id],positions[i],{track:undefined})
 return {...f,target,positions}
}
