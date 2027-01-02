import assert from 'node:assert/strict'
import {district,spawnHero,clear,canSleep,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {interiorPath} from '../interiors/navigation.ts'
import {change,planAt,pointOf,traversable,type Plan,type Piece,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {ground,rollDrops,refresh} from '../inventory/actors.ts'
import {issue,verify} from '../inventory/ledger.ts'
import {expire} from '../survival/lifecycle.ts'
import {freshness,ageStock} from '../inventory/climate.ts'
import {tickHour} from '../inventory/catalog.ts'
import {day} from '../characters/growth.ts'

/** Actual pinned residential OSM floor, ordinary real cot and actual open
 * bedroom partition. One real deceased profile, real expired food lots;
 * all initial placement occurs in the isolated prior save. */
export function sanitationFixture(ids:readonly [string,string,string]){
 const [sleeper,peer,dead]=ids,scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene)
 assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
 w.t=6*day+(720-1100+1440)%1440*50;w.mobs=[];delete w.settlement.day
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const s=w.store!,a=w.players[sleeper],b=w.players[peer],victim=w.players[dead]
 const preferred=['1056616220','345087556','158670754','1209337485','246468131','331295231','364645400'].map(id=>scene.plans.get('osm/way/'+id+'@0/0/0')).filter((p):p is Plan=>!!p)
 const plans=[...preferred,...scene.map.plans.filter(p=>p.level===0&&['house','detached'].includes(p.kind)&&p.area>60&&p.area<300&&!preferred.includes(p)).slice(0,35)]
 let site:{plan:Plan,room:string,bed:string,door:Piece,sleepAt:Position,bodyAt:Position,peerAt:Position,outside:Position}|undefined
 scan:for(const plan of plans){
  const f=floorOf(scene,plan);if(!f||f.legacyFallback)continue
  for(const bed of f.fixtures.filter(v=>v.kind==='cot'&&!v.binding)){
   const zone=f.zones.find(z=>z.id===bed.room),door=zone?.door&&f.walls.find(e=>e.id===zone.door&&e.kind==='door')
   if(!zone||!door||zone.open)continue
   const middle=pointOf(door),L=distance(door.a,door.b),axis={x:(door.b.x-door.a.x)/L,y:(door.b.y-door.a.y)/L},normal={x:-axis.y,y:axis.x}
   const was=w.geo!.changes[door.id]?.open
   change(w,door.id,{open:true})
   for(const sign of [-1,1])for(const inner of [.65,.8,1.0])for(const outer of [.8,1,1.2]){
    const bodyAt={x:middle.x+normal.x*sign*inner,y:middle.y+normal.y*sign*inner,level:0},outside={x:middle.x-normal.x*sign*outer,y:middle.y-normal.y*sign*outer,level:0}
    if(!clear(w,bodyAt)||!clear(w,outside)||planAt(scene,bodyAt)?.id!==plan.id||planAt(scene,outside)?.id!==plan.id||zoneAt(f,bodyAt).id!==zone.id||zoneAt(f,outside).id===zone.id||!traversable(scene,w,bodyAt,outside,'walk'))continue
    for(const sleepAt of [bed.stand,...[.35,.65,.95].flatMap(r=>Array.from({length:8},(_,n)=>({x:bed.stand.x+r*Math.cos(n*Math.PI/4),y:bed.stand.y+r*Math.sin(n*Math.PI/4),level:0})))]) {
     if(!clear(w,sleepAt)||planAt(scene,sleepAt)?.id!==plan.id||zoneAt(f,sleepAt).id!==zone.id||distance(sleepAt,bodyAt)<.85||distance(sleepAt,bodyAt)>3.5||distance(sleepAt,outside)>=3.85||!visible(w,sleepAt,bodyAt,false)||!visible(w,sleepAt,outside,false))continue
     Object.assign(a,sleepAt);if(!canSleep(w,a))continue
     for(const lateral of [-.7,-.5,.5,.7]){
      const peerAt={x:bodyAt.x+axis.x*lateral+normal.x*sign*.18,y:bodyAt.y+axis.y*lateral+normal.y*sign*.18,level:0}
      if(!clear(w,peerAt)||zoneAt(f,peerAt).id!==zone.id||distance(peerAt,sleepAt)<.65||distance(peerAt,bodyAt)>1.2||!visible(w,peerAt,bodyAt,false)||!traversable(scene,w,peerAt,bodyAt,'walk'))continue
      site={plan,room:zone.id,bed:bed.id,door,sleepAt,bodyAt,peerAt,outside};break scan
     }
    }
   }
   change(w,door.id,{open:!!was})
  }
 }
 assert.ok(site,'actual bedroom with reachable cot, real open door and adjacent visible room within 4m')
 const {sleepAt,bodyAt,peerAt,outside}=site
 Object.assign(a,sleepAt,{alertness:35,energy:65});Object.assign(b,peerAt);Object.assign(victim,bodyAt);expire(w,dead);victim.online=false
 const body=w.dead.find(v=>v.record===victim.vital.deceased)!,root=s.roots[body.root!];assert.ok(body.root&&body.record&&!body.down&&!body.converted&&!root.unavailable)
 const old=w.t-97*tickHour
 const source=ground(s,bodyAt,'Испорченная порция на полу'),waste=issue(s,source,'fresh_01',1,old);ageStock(w,source,w.t,20)
 const outsideSource=ground(s,outside,'Испорченная порция в соседней комнате'),otherWaste=issue(s,outsideSource,'fresh_02',1,old);ageStock(w,outsideSource,w.t,20)
 // An actual nested container item, not an exposed loose product.
 const bagRoot=ground(s,sleepAt,'Тара с продуктами'),bag=issue(s,bagRoot,'carry_01',1,old),nested=issue(s,bag,'fresh_03',1,old);ageStock(w,bagRoot,w.t,20)
 assert.equal(freshness(waste),'spoiled');assert.equal(freshness(otherWaste),'spoiled');assert.equal(freshness(nested),'spoiled')
 rollDrops(w);refresh(w,sleeper);refresh(w,peer);assert.ok(canSleep(w,a));assert.ok(verify(s))
 console.log('ROTLINE_ACTUAL_SANITATION_FIXTURE '+JSON.stringify({region:w.region,plan:site.plan.id,room:site.room,bed:site.bed,door:site.door.id,sleepAt,bodyAt,peerAt,outside,body:body.root,waste:waste.id,otherWaste:otherWaste.id,nested:nested.id,adjacentDistance:distance(sleepAt,outside),openLos:visible(w,sleepAt,outside,false)}))
 return {w,scene,...site,body,root,contents:root.contents.slice(),waste,source,otherWaste,nested,bag}
}
