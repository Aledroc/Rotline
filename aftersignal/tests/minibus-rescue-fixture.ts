import assert from 'node:assert/strict'
import {naturalFleet,distance} from './road-density-fixture.ts'
import {gripKeys,gripGuard,realWeather} from './vehicle-grip-fixture.ts'
import {talkSpot} from './fourth-bed-fixture.ts'
import {rescueAt,prepareFourthBed} from '../community/fourth-bed.ts'
import {clear,interaction,spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadHullContains,localVehiclePoint} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalPart,roadIntakeDeficit} from '../worldgen/road-electrical.ts'
import {roadCargoKey,roadCargoRear} from '../inventory/road-cargo.ts'
import {ground,rollDrops} from '../inventory/actors.ts'
import {move,touch,verify} from '../inventory/ledger.ts'
import {traversable,type Position} from '../worldgen/scene.ts'
import {nearest} from '../worldgen/shape.ts'
import {normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
/** Select before launch an actual legal minibus pose near the same genuine
 * source survivor and a clear side-entry walking path on bundled Vaduz.
 * No generated geometry, moved survivor, remote boarding or edited game
 * after launch. The actual escort and drive must happen under authority. */
export function minibusRescueFixture(ids:readonly [string,string]){
 const [owner,driver]=ids,{world:w,scene}=naturalFleet(),s=w.store!;w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false);prepareFourthBed(w)
 const npc=rescueAt(w);assert.ok(npc&&npc.phase==='waiting');const origin={x:npc.x,y:npc.y,level:0}
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const p=w.players[owner],d=w.players[driver],v=w.roadVehicles!.find(a=>a.kind==='minibus')!,home={...v};assert.ok(v)
 v.condition=100;v.fuelMl=12000;v.fuelRemainder=0;delete v.locked
 for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const part=roadElectricalPart(s,v,name);assert.ok(part);part.durability=100;if(name==='battery')part.charge=80;touch(s,part)}
 const root=s.roots[roadCargoKey(v)],floor=ground(s,p);for(const id of root.contents.slice())assert.equal(move(s,s.items[id],floor).code,'');rollDrops(w);assert.equal(roadIntakeDeficit(w,v),0)
 const freeWalk=(a:Position,b:Position)=>{if(!traversable(scene,w,a,b,'walk'))return false;const count=Math.max(1,Math.ceil(distance(a,b)/.15));for(let i=0;i<=count;i++){const q={x:a.x+(b.x-a.x)*i/count,y:a.y+(b.y-a.y)*i/count,level:0};if(w.roadVehicles!.some(c=>roadHullContains(c,q,.32)))return false}return true}
 const roads=scene.map.roads.filter(r=>r.vehicle&&!r.bridge&&!r.tunnel&&!r.link&&!r.level&&r.width>=5.2&&distance(r.a,r.b)>=14).map(r=>({r,q:nearest(origin,r)})).filter(a=>distance(a.q,origin)<40).sort((a,b)=>distance(a.q,origin)-distance(b.q,origin))
 for(const {r,q} of roads.slice(0,40)){
  const angle=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x),axis={x:Math.cos(angle),y:Math.sin(angle)}
  for(const key of gripKeys){const yaw=Math.atan2(key.y,key.x),error=Math.min(Math.abs(normalizeYaw(yaw-angle)),Math.abs(normalizeYaw(yaw-angle-Math.PI)));if(error>.18)continue
   const c=Math.cos(yaw),n=Math.sin(yaw)
   for(const offset of [0,2,-2,4,-4,6,-6,9,-9])for(const lateral of [0,.4,-.4,.8,-.8]){
    const pose:VanPose={x:q.x+axis.x*offset-n*lateral,y:q.y+axis.y*offset+c*lateral,yaw,speed:0,level:0,track:undefined}
    if(!gripGuard(w,scene,v,pose,pose))continue
    let clearDrive=true,last=pose;for(let m=.35;m<=9.5;m+=.35){const next={...pose,x:pose.x+m*c,y:pose.y+m*n};if(!gripGuard(w,scene,v,last,next)){clearDrive=false;break}last=next}if(!clearDrive)continue
    Object.assign(v,pose);const door=roadDoorPoint(v,2),driverDoor=roadDoorPoint(v,0),local=localVehiclePoint(v,npc)
    if(distance(door,npc)<3||distance(door,npc)>25||local.y>-.9||!clear(w,roadCargoRear(v))||!clear(w,driverDoor)||!traversable(scene,w,v,driverDoor,'walk')){Object.assign(v,home);continue}
    const at=(x:number,y:number):Position=>({x:v.x+x*c-y*n,y:v.y+x*n+y*c,level:0}),dx=-.12,dy=-1.59
    for(const sign of [1,-1]){
     const sideStart=at(dx-sign*2.5,dy),end=at(dx+sign*1.62,dy),near=at(dx+sign*1.05,dy)
     if(!freeWalk(origin,sideStart)||!freeWalk(sideStart,end)||!freeWalk(end,near))continue
     let start:Position;try{start=talkSpot(w,npc,sideStart)}catch{continue}
     if(!freeWalk(start,sideStart))continue
     Object.assign(p,start);Object.assign(d,driverDoor);if(!interaction(w,driver)?.label.startsWith('Сесть за руль'))continue
     assert.ok(verify(s));return {w,scene,v,npc,origin,owner,driver,start,sideStart,end,near,door,driverDoor,key,road:r.id,sign}
    }
    Object.assign(v,home)
   }
  }
 }
 throw Error('No actual legal mapped minibus/clear escort door route near original Искра')
}
