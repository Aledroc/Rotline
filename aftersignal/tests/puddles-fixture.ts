import assert from 'node:assert/strict'
import {district,clear,spawnHero,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {around,distance,type XY} from '../worldgen/spatial.ts'
import {lerp} from '../worldgen/shape.ts'
import {planAt,waterAt} from '../worldgen/scene.ts'
import {makePuddleArt,puddleGround,puddleWetness,puddleHistory} from '../worldgen/puddles.ts'
import {weatherAt,weatherDay} from '../survival/weather.ts'
import {solarAt} from '../worldgen/solar.ts'
import {readyActor} from '../inventory/state.ts'
export const puddleSky=(w:World,t=w.t)=>weatherAt(t,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart)
export const wetAt=(w:World,t=w.t)=>puddleWetness(t,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart)
/** Real saved seed/front, not arbitrary synthetic rain. Three naturally
 * separated snapshots of the same region/seed, with usable daylight. */
function front(w:World,latitude:number){
 for(let t=18000;t<90*weatherDay;){
  const s=puddleSky(w,t),change=s.frontEnd,wet=change-450,dry=puddleSky(w,change).transitionEnd+100,clear=dry+puddleHistory+120
  t=change+100
  if(wet<20000||puddleSky(w,wet).precip<.68||puddleSky(w,wet).snow||puddleSky(w,dry).precip!==0||puddleSky(w,dry).snow||puddleSky(w,clear).precip!==0)continue
  if(wetAt(w,wet)<.72||wetAt(w,dry)<.20||wetAt(w,dry)>=wetAt(w,wet)-.09||wetAt(w,clear)!==0)continue
  if([wet,dry,clear].some(x=>solarAt(x,latitude,w.geo!.calendarStart!).altitude<15))continue
  return {wet,dry,clear}
 }
 assert.fail('same real geographical seed must have a daytime heavy rain → clear transition')
}
export function puddleFixture(){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene),h=scene.map.header
 assert.equal(h.kind,'osm');assert.ok(!h.testFixture&&w.geo?.climateProfile)
 w.mobs=[];delete w.settlement.day
 const times=front(w,h.lat),dryAmount=wetAt(w,times.dry),base=w.sites[0].outside!,art=makePuddleArt();let spot:{p:XY,peer:XY,road:string}|undefined
 // Genuine paved road near original settlement and actual visible building.
 // Exact patch count/geometry, never invented map or relocated street.
 const roads=scene.roads.query(around(base,150)).filter(r=>r.level===0&&r.vehicle&&!r.bridge&&!r.tunnel&&r.id==='osm/way/1409754961/1') // exact previously verified real road, same physical camera and peer
 for(const r of roads.slice(0,100)){
  const q=lerp(r.a,r.b,.5)
  if(!clear(w,q)||!puddleGround(scene,q,.34)||scene.index.query(around(q,13)).filter(p=>p.level===0).length===0)continue
  const peer=Array.from({length:8},(_,n)=>({x:q.x+.85*Math.cos(n*Math.PI/4),y:q.y+.85*Math.sin(n*Math.PI/4)})).find(p=>Math.floor(p.x/12)===Math.floor(q.x/12)&&Math.floor(p.y/12)===Math.floor(q.y/12)&&clear(w,p)&&puddleGround(scene,p,.34))
  if(!peer)continue
  const patches=art.nearby(scene,w.geo!.seed,q).patches
  if(patches.filter(p=>distance(p.centre,q)<12&&p.rank<dryAmount-.035).length<3)continue
  spot={p:q,peer,road:r.id};break
 }
 assert.ok(spot,'same previously verified real paved road with visible stable puddles and two real clear positions')
 const row=art.nearby(scene,w.geo!.seed,spot.p)
 console.log('ROTLINE_ACTUAL_PUDDLE_FIXTURE '+JSON.stringify({region:h.id,road:spot.road,spot:spot.p,peer:spot.peer,times,weather:[times.wet,times.dry,times.clear].map(t=>({t,precip:puddleSky(w,t).precip,amount:wetAt(w,t)})),patches:row.patches.length,signature:row.signature}))
 return {w,scene,times,...spot,art}
}
export function puddleActors(w:World,ids:string[],p:XY,peer:XY){
 for(const [i,id] of ids.entries()){
  w.players[id]=spawnHero(w,'mechanic',i);Object.assign(w.players[id],i?peer:p,{level:0});readyActor(w,id);assert.ok(clear(w,w.players[id]))
 }
}
