/** Actual training hospital, two same-level portals. Geometry search is a
 * fixture builder, not runtime behaviour; no positions are invented. */
import assert from 'node:assert/strict'
import {clear,type World} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {propagate,type Arrival} from '../sound/propagation.ts'
import {soundPortal} from '../infected/sound-route.ts'
import {isOpen,pointOf,setOpen,traversable,type Piece,type Position,type Scene} from '../worldgen/scene.ts'

export function sameFloorFixture(w:World,scene:Scene,requireRemoteClear=false){
 const lower=scene.plans.get(w.sites[4].plan!)!,stair=floorOf(scene,lower)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const floor=floorOf(scene,upper)!,up=floor.fixtures.find(v=>v.link?.includes(lower.id))!
 const doors=floor.walls.filter(e=>e.kind==='door')
 const sourceCandidates:Position[]=[{...up.stand,level:1},...[0,1.3,-1.3].flatMap(x=>[.6,-.6,0].map(y=>({x:up.stand.x+x,y:up.stand.y+y,level:1})))]
 const listenerCandidates:Position[]=[{x:1077,y:998.28,level:1},...[-.6,0,.6].flatMap(x=>[-.6,0,.6].map(y=>({x:1077+x,y:998.28+y,level:1})))]
 const pairs:[Position,Position][]=[]
 for(const source of sourceCandidates)for(const listener of listenerCandidates)pairs.push([source,listener])
 // A direct ray through two door centres is a second deterministic geometry
 // option when the sample point falls on a fixture in another training seed.
 for(const a of doors)for(const b of doors){
  if(a===b)continue
  const p=pointOf(a),q=pointOf(b),l=Math.hypot(q.x-p.x,q.y-p.y);if(l<1.6)continue
  const x=(q.x-p.x)/l,y=(q.y-p.y)/l
  pairs.push([{x:p.x-1.1*x,y:p.y-1.1*y,level:1},{x:q.x+1.1*x,y:q.y+1.1*y,level:1}])
 }
 for(const [source,listener] of pairs){
  if(!clear(w,source)||!clear(w,listener))continue
  const normal=propagate(w,source,listener,58),arrival=propagate(w,source,listener,58,undefined,true)
  const steps=arrival?.steps
  if(!normal||!arrival||steps?.length!==2||steps.some(step=>step.nextLevel!==undefined)||steps[1].finish!==true)continue
  const selected=steps.map(s=>doors.find(e=>e.id===s.gate))
  if(selected.some(e=>!e)||selected[0]===selected[1])continue
  const gates=selected as Piece[]
  if(gates.some(e=>isOpen(w,e)))continue
  // Existing dormant/pending rules require a continuous walkable segment,
  // not a teleport across another wall. Only choose such a lane for that test.
  if(requireRemoteClear){
   for(const e of gates)setOpen(w,e,true)
   const first=soundPortal(w,steps[0]),second=soundPortal(w,steps[1])
   const clearPath=!!first&&!!second&&traversable(scene,w,listener,first.far)&&traversable(scene,w,first.far,second.far)
   for(const e of gates)setOpen(w,e,false)
   if(!clearPath)continue
  }
  assert.equal(arrival.cost,normal.cost);assert.equal(arrival.loss,normal.loss);assert.equal(arrival.gate,normal.gate)
  assert.equal(normal.steps,undefined)
  return {source,listener,gates,arrival:arrival as Arrival&{steps:NonNullable<Arrival['steps']>},normal}
 }
 throw Error('Training hospital: no valid two-door same-floor route')
}
