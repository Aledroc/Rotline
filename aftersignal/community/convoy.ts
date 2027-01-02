import {clear,dist,visible,type World} from '../sim.ts'
import {definition,tickHour} from '../inventory/catalog.ts'
import {addRoot,bin,issue,item,limits,mass,move,rootOf,touch,used,verify} from '../inventory/ledger.ts'
import {bodySlot,ground,personal,refresh,rollDrops} from '../inventory/actors.ts'
import type {Ledger,Root,Thing} from '../inventory/model.ts'
import {roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {roadWheelPart,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {wheelHardware,hardwareRoot,liftedVehicle} from '../worldgen/wheel-hardware-state.ts'
import {rimPart,syncHardware} from '../worldgen/wheel-hardware.ts'
import {roadWheelSize,roadPrototype} from '../worldgen/road-prototypes.ts'
import {roadHullContains,roadCount,roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {setTyrePressure} from '../worldgen/tyre-pressure-state.ts'
import {wheelSlots} from '../worldgen/van-wheels.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {carObstruction,planAt,sceneOf,traversable,type Position,type Scene} from '../worldgen/scene.ts'
import {around,distance,type XY} from '../worldgen/spatial.ts'
import {allowed,type Travel} from '../worldgen/roads.ts'
import {raised,streetsOf} from '../worldgen/transport.ts'
import {fraction,nearest} from '../worldgen/shape.ts'
import {vanFitsLane} from '../worldgen/van-dynamics.ts'
import {towFollower,towLeader} from '../worldgen/tow-state.ts'
import {findRoute,metres} from '../worldgen/route.ts'

export const convoyReceipt='shipment/g4/received',convoyName='Хромая колонна',convoyCount=6
const cargoDefs=['pantry_01','pantry_02','pantry_03','pantry_04','pantry_05','pantry_07'] as const
const eachCount=3,cargoBox='home_05',workshopMarket='market/workshop'
export type ConvoyRow={crate:string,payload:string,payloadRev:number,def:string,count:number,delivered?:number,released?:number,vehicle?:true}
type Arrival={tick:number,point:XY,lane:string,roadMetres:number,footMetres:number,crates:string[]}
type Trip={started:number,origin:XY,last:XY,metres:number,crates:{id:string,rev:number}[],arrival?:Arrival}
export type Convoy={vehicle:string,created:number,driver:Position&{level:0,yaw:number},receiver:Position&{level:0},rows:ConvoyRow[],trip?:Trip}
export type ConvoyOffer={subject:string,label:string,reason?:string}
export type ConvoyRead={driver?:Convoy['driver'],receiver?:Convoy['receiver'],delivered:number,reward:number,offer?:ConvoyOffer,arrival?:{point:Position,offer:ConvoyOffer}}
const onGround=(p:Position)=>!p.track&&(p.level??0)===0
const fixed=(q:Position)=>({x:q.x,y:q.y,level:0 as const})
const nativeFree=(w:World,s:Scene,p:Position)=>onGround(p)&&!planAt(s,p)&&clear(w,p)&&!nearVanHull(w,p,.36)&&!(w.roadVehicles??[]).some(v=>roadHullContains(v,p,.36))
const live=(w:World,id:string)=>{const p=w.players[id];return p?.online&&p.hp>0&&!p.vital.deceased&&!p.vital.down&&!p.vital.drag&&!p.vital.crateGrip&&!inAnyVehicle(w,id)&&onGround(p)?p:undefined}
export const convoyReward=(n:number)=>Math.min(3,n)*2+Math.max(0,Math.min(convoyCount,n)-3)
const delivered=(c:Convoy)=>c.rows.filter(row=>row.delivered!==undefined).length
export const convoyTotalReward=(c:Convoy)=>c.rows.filter(row=>row.vehicle&&row.delivered!==undefined).length>=4?12:convoyReward(delivered(c))
const text=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=200
const finitePoint=(v:Position|undefined)=>!!v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&Math.abs(v.x)<=1e6&&Math.abs(v.y)<=1e6&&v.level===0&&v.track===undefined
const fullCrate=(s:Ledger,row:ConvoyRow)=>{const v=item(s,row.crate),child=item(s,row.payload);return v?.definitionId===cargoBox&&v.count===1&&v.source==='convoy/G4'&&v.durability>0&&!v.sealed&&!v.bound&&!v.keyOwner&&v.contents.length===1&&v.contents[0]===row.payload&&child?.parent===v.id&&child.definitionId===row.def&&child.source==='convoy/G4'&&child.rev===row.payloadRev&&child.count===row.count&&!child.contents.length&&!child.bound&&!child.keyOwner?{v,child}:undefined}

const point=(p:XY)=>({x:p.x,y:p.y})
const samePoint=(a:XY,b:XY)=>distance(a,b)<.015
const maxTrip=100000
function repaired(w:World,v:RoadVehicle){
 const s=w.store;if(!s||liftedVehicle(w,v)||!v.condition)return false
 const hardware=wheelHardware(s,v.id)
 return !!hardware&&wheelSlots.every(k=>{const tyre=roadWheelPart(s,v,k),rim=rimPart(s,v.id,k,'M');return !!tyre&&tyre.durability>0&&!!rim&&hardware.rims[k]===rim.id})
}
function cargoManifest(w:World,c:Convoy,v:RoadVehicle){
 const s=w.store!,root=s.roots[roadCargoKey(v)];if(!root)return []
 return c.rows.flatMap(row=>{const goods=row.delivered===undefined?fullCrate(s,row):undefined;return goods?.v.parent===root.id&&root.contents.includes(row.crate)?[{id:row.crate,rev:goods.v.rev}]:[]})
}
/** Called only after a genuine native driven sweep, never on a map point,
 * tow movement, seat assignment or save restore. Store one bounded receipt
 * in the same world checkpoint as the actual vehicle and physical cargo. */
export function recordConvoyDrive(w:World,v:RoadVehicle,from:Position,towing:boolean){
 const c=w.campaign.convoy;if(!c||!w.store||c.vehicle!==v.id||c.trip?.arrival)return
 const m=distance(from,v);if(!Number.isFinite(m)||m<=0)return
 let t=c.trip
 if(towing||t&&!samePoint(t.last,from)){if(t){delete c.trip;w.settlement.changes++}if(towing)return;t=undefined}
 if(!t){
  if(!onGround(from)||distance(from,c.driver)>8||!repaired(w,v))return
  const crates=cargoManifest(w,c,v);if(crates.length<4)return
  t=c.trip={started:w.t,origin:point(from),last:point(from),metres:0,crates};w.settlement.changes++
 }
 if(t.metres+m>maxTrip){delete c.trip;w.settlement.changes++;return}
 t.metres+=m;t.last=point(v)
}
function carPolicy(w:World,v:RoadVehicle):Travel{const b=roadBounds(v);return {mode:'car',height:roadPrototype(v.kind).bounds.height+.09,width:b.halfWidth*2+.18,closed:new Set(w.geo?.blocked)}}
/** A real parked road-edge hull, not the receiver's pedestrian doorway.
 * Actual graph, direction, clearance and physical hand route are checked
 * once on commit, not by an every-frame city scan. */
export function convoyCurb(w:World,v:RoadVehicle){
 const s=sceneOf(w);if(!s||!onGround(v))return
 const graph=streetsOf(s),b=roadBounds(v),policy=carPolicy(w,v)
 return graph.index.query(around(v,6)).filter(l=>!raised(l)&&!l.link&&l.width>=roadPrototype(v.kind).minRoadWidth&&allowed(l,policy)&&l.meters>=2*(b.halfLength+.35)&&vanFitsLane(v,l,roadPrototype(v.kind).physics)).filter(l=>{
  const u=fraction(v,l.a,l.b),along=Math.min(u,1-u)*l.meters,lateral=distance(v,nearest(v,l)),yaw=Math.atan2(l.b.y-l.a.y,l.b.x-l.a.x),alignment=Math.cos(v.yaw-yaw)
  return along>=b.halfLength+.25&&lateral>=Math.max(.55,l.width/2-b.halfWidth-1.10)&&Math.abs(alignment)>=.965&&(!l.oneway||alignment*l.oneway>0)
 }).sort((a,b)=>a.id.localeCompare(b.id))[0]
}
function arrivalChoice(w:World,id:string){
 const c=w.campaign.convoy,s=w.store,p=live(w,id),t=c?.trip;if(!c||!s||!p||!t||t.arrival||distance(p,c.receiver)>38)return
 const v=w.roadVehicles?.find(v=>v.id===c.vehicle);if(!v||distance(v,c.receiver)>35||!roadCargoPoint(w,id,v))return
 const root=s.roots[roadCargoKey(v)];if(!root)return
 const point=fixed(roadCargoRear(v)),label='Подтвердить прибытие V17 · партия G4'
 const crates=cargoManifest(w,c,v).filter(r=>t.crates.some(q=>q.id===r.id&&q.rev===r.rev)).map(r=>r.id)
 const lane=convoyCurb(w,v)
 const reason=roadCount(v)||v.locked||!root.open||!v.cargoOpen?'Остановите V17, выйдите и откройте багажник':!repaired(w,v)||towFollower(w,v.id)||towLeader(w,v.id)?'Нужен исправный V17 без буксира':!samePoint(t.last,v)||distance(t.origin,v)<6||t.metres<distance(t.origin,v)-.015?'Нет подтверждённой поездки от водителя':crates.length<4?'В багажнике нужны четыре исходные целые коробки':!lane?'Припаркуйте V17 у настоящего края дороги':undefined
 // Token carries only current local vehicle/cargo revision, not the manifest.
 const subject=JSON.stringify(['g4-arrival',v.id,v.revision,root.rev,t.started,v.x,v.y,v.yaw,p.vital.life])
 return {point,offer:{subject,label,reason},v,t,lane,crates}
}
export function certifyConvoyArrival(w:World,id:string,subject:string){
 const c=w.campaign.convoy,choice=arrivalChoice(w,id),s=sceneOf(w);if(!c||!s||!choice||choice.offer.subject!==subject||choice.offer.reason||!choice.lane)return choice?.offer.reason??'Поездка или груз изменились'
 const {v,t,lane,crates}=choice,b=roadBounds(v),policy=carPolicy(w,v)
 if(carObstruction(s,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},b.halfLength,b.halfWidth))return 'Машина стоит в препятствии'
 const graph=streetsOf(s),road=graph.betweenPoints(t.origin,v,policy,0,0,12,{endLane:lane.id,maxNodes:20000}),foot=convoyRoute(w,roadCargoRear(v),c.receiver)
 if(!road||t.metres<Math.max(6,road.distance*.80)||distance(t.origin,v)<Math.max(6,distance(t.origin,c.receiver)*.50)||!foot||metres(foot)>35)return 'Нет подтверждённого дорожного маршрута и пешего прохода к мастерской'
 t.arrival={tick:w.t,point:point(v),lane:lane.id,roadMetres:road.distance,footMetres:metres(foot),crates};w.settlement.changes++
 return 'V17 прибыл · '+crates.length+' исходных коробок. Сдайте их лично у мастерской.'
}
/** Real route: existing native A* and actual foot collision, plus bounded
 * local detours around current physical parked hulls. No map mutation or
 * new pathfinder, no guard affecting normal routes. */
function segmentHull(w:World,a:Position,b:Position){
 const steps=Math.max(1,Math.ceil(distance(a,b)/.36))
 for(let i=0;i<=steps;i++){
  const p={x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps,level:0}
  if(nearVanHull(w,p,.36))return 'van' as const
  const v=(w.roadVehicles??[]).find(v=>roadHullContains(v,p,.36));if(v)return v
 }
}
function aroundParked(w:World,s:Scene,a:Position,b:Position,v:RoadVehicle){
 const {halfLength:L,halfWidth:W}=roadBounds(v),x=Math.cos(v.yaw),y=Math.sin(v.yaw)
 const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>fixed({x:v.x+i*(L+.62)*x-j*(W+.62)*y,y:v.y+i*(L+.62)*y+j*(W+.62)*x}))
 const legal=(p:Position,q:Position)=>traversable(s,w,p,q,'walk')&&!segmentHull(w,p,q)
 const options:Position[][]=[]
 for(let i=0;i<4;i++){const p=corners[i];if(!nativeFree(w,s,p)||!legal(a,p))continue
  if(legal(p,b))options.push([p])
  for(const j of [(i+1)%4,(i+3)%4]){const q=corners[j];if(nativeFree(w,s,q)&&legal(p,q)&&legal(q,b))options.push([p,q])}
 }
 return options.sort((x,y)=>metres([a,...x,b])-metres([a,...y,b]))[0]
}
export function convoyRoute(w:World,from:Position,to:Position){
 const s=sceneOf(w);if(!s||!nativeFree(w,s,from)||!nativeFree(w,s,to)||distance(from,to)>950)return
 const route=findRoute(s,w,from,to,'walk',2.5,12000)??findRoute(s,w,from,to,'walk',1,16000)
 if(!route||route.length<2||route.length>128||metres(route)>1100)return
 const result=[fixed(route[0])]
 for(let n=1;n<route.length;n++){
  const a=fixed(route[n-1]),b=fixed(route[n]),blocked=segmentHull(w,a,b)
  if(blocked){if(blocked==='van')return;const detour=aroundParked(w,s,a,b,blocked);if(!detour)return;result.push(...detour.map(fixed))}
  result.push(b)
 }
 return result.length<=128&&metres(result)<=1100?result:undefined
}
function fits(s:Ledger,b:Root){
 const box=definition(cargoBox),defs=cargoDefs.map(definition)
 return used(s,b)+box.volumeMl*convoyCount<=b.capacityMl&&box.lengthMm<=b.lengthMm&&
  mass(s,b)+box.massG*convoyCount+defs.reduce((n,d)=>n+d.massG*eachCount,0)<=b.maxLoadG&&
  defs.every(d=>eachCount<=d.stack&&d.volumeMl*eachCount<=box.capacityMl&&d.lengthMm<=box.insideLength&&!d.waterMl&&!d.capacityMl)
}
function placement(w:World,s:Scene,v:RoadVehicle){
 const rear=fixed(roadCargoRear(v)),site=w.sites[2]?.outside
 if(!site||!nativeFree(w,s,rear))return
 const receiver=fixed(site),route=convoyRoute(w,rear,receiver);if(!route||metres(route)<6)return
 // Same existing road wheel-service approach; put the real original wheel
 // parts and trader at independently clear legal ground points.
 let accessChecks=0
 for(const slot of wheelSlots){
  const where=fixed(roadWheelPoint(v,slot,.56));if(!nativeFree(w,s,where)||w.mobs.some(z=>z.hp>0&&distance(z,where)<5))continue
  for(const d of [1.25,1.65,2.1])for(let i=0;i<8;i++){
   const q=fixed({x:where.x+Math.cos(i*Math.PI/4)*d,y:where.y+Math.sin(i*Math.PI/4)*d})
   if(!nativeFree(w,s,q)||distance(q,rear)<.75||distance(q,where)<.8||w.mobs.some(z=>z.hp>0&&distance(z,q)<5)||!traversable(s,w,where,q,'walk')||segmentHull(w,where,q)||!visible(w,q,v,false))continue
   if(++accessChecks>4)return
   if(!convoyRoute(w,rear,q))continue
   return {slot,where,receiver,driver:{...q,yaw:Math.atan2(v.y-q.y,v.x-q.x)},route}
  }
 }
}

/** Called once ONLY by fresh district creation, after ordinary seeded
 * physical cargo and wheel hardware exist. Never spawn or reroll on load. */
export function prepareConvoy(w:World){
 const s=w.store,scene=sceneOf(w)
 if(!s||!scene||w.campaign.convoy||!w.region.endsWith('~map')||scene.map.header.kind!=='osm'||scene.map.header.testFixture||s.roots[convoyReceipt])return
 const vehicleCandidates=(w.roadVehicles??[]).filter(v=>v.kind==='minivan'&&roadWheelSize(v.kind)==='M'&&!v.locked&&!v.cargoOpen&&!v.track&&!v.speed&&!roadCount(v)).sort((a,b)=>distance(a,w.sites[2])-distance(b,w.sites[2])||a.id.localeCompare(b.id))
 for(const v of vehicleCandidates){
  const b=s.roots[roadCargoKey(v)],hardware=wheelHardware(s,v.id),wheel=s.roadWheels?.[v.id],mounted=s.roots[hardwareRoot(v.id)]
  if(!b||!hardware||hardware.removed||!wheel||!mounted||!fits(s,b))continue
  const site=placement(w,scene,v);if(!site)continue
  const k=site.slot,tyre=roadWheelPart(s,v,k),rim=rimPart(s,v.id,k,'M')
  if(!tyre||!rim||tyre===rim||tyre.parent!==v.id+'/wheel-installed'||rim.parent!==mounted.id)continue
  // All capacity, native position and installed identities are validated
  // before the one-time story takes ownership of this fresh vehicle.
  const loose=ground(s,site.where,'Снятое колесо V17')
  if(move(s,tyre,loose,1,{preview:true}).code||move(s,rim,loose,1,{preview:true}).code)throw Error('Неверные детали колеса V17')
  if(move(s,tyre,loose,1).code||move(s,rim,loose,1).code)throw Error('Не удалось снять исходное колесо V17')
  tyre.durability=0;tyre.tyrePunctured=true;setTyrePressure(tyre,0);touch(s,tyre)
  const jack=issue(s,mounted,'garage_01',1,w.t);hardware.removed={slot:k,jack:jack.id};hardware.rims[k]='';wheel.mounted[k]='';hardware.generation[k]++;wheel.generation[k]++;v.revision++;touch(s,mounted);syncRoadWheelCondition(s,v);syncHardware(s,v.id,'M')
  addRoot(s,convoyReceipt,'shipment','Принятая партия G4',{unavailable:true,capacityMl:435000,lengthMm:660,maxLoadG:100000})
  const rows=cargoDefs.map(def=>{const crate=issue(s,b,cargoBox,1,w.t),payload=issue(s,crate,def,eachCount,w.t);crate.source='convoy/G4';payload.source='convoy/G4';return {crate:crate.id,payload:payload.id,payloadRev:payload.rev,def,count:eachCount}})
  if(limits(s,b)||!verify(s))throw Error('Неверное физическое размещение партии G4')
  w.campaign.convoy={vehicle:v.id,created:w.t,driver:site.driver,receiver:site.receiver,rows}
  rollDrops(w);return
 }
}

function nearbyDriver(w:World,id:string,q:Position){const p=live(w,id);return !!p&&distance(p,q)<=1.4&&visible(w,p,q,false)}
export const nearConvoyDriver=nearbyDriver
export function convoySpeech(w:World,id:string){
 const c=w.campaign.convoy;if(!c||!nearbyDriver(w,id,c.driver))return 'Подойдите к водителю V17'
 return delivered(c)===convoyCount?'Водитель V17: Все шесть коробок приняты. Спасибо.':'Водитель V17: Колонна встала. Везли партию G4: шесть коробок еды. Сдайте целые коробки у мастерской. Или почините колесо V17 и довезите не менее четырёх целых коробок, припаркуйтесь у мастерской, откройте багажник и подтвердите прибытие. Принято '+delivered(c)+' / 6.'
}
function ownCrate(s:Ledger,id:string,v:Thing){
 const root=rootOf(s,v),parent=bin(s,v.parent),hands=personal(s,id,'hands'),cart=bodySlot(s,id,'trailer')
 if(root.owner!==id||root.unavailable||!parent||!(parent===hands||cart&&parent===cart&&root.kind==='body'))return
 return {root,parent}
}
function deliveryChoice(w:World,id:string):{offer:ConvoyOffer,row?:ConvoyRow,v?:Thing,root?:Root,parent?:Root|Thing}|undefined{
 const c=w.campaign.convoy,s=w.store,p=live(w,id)
 if(!c||!s||!p||distance(p,c.receiver)>1.4||!visible(w,p,c.receiver,false))return
 const number=delivered(c),label='Сдать коробку G4 · '+number+' / 6'
 for(const row of c.rows){
  if(row.delivered!==undefined)continue
  const v=item(s,row.crate),owned=v&&ownCrate(s,id,v);if(!v||!owned)continue
  const goods=fullCrate(s,row),target=s.roots[convoyReceipt],market=s.roots[workshopMarket]
  const reason=!goods?'Коробка неполная или содержимое заменено':!target||!market||!s.market?'Приём партии недоступен':undefined
  const subject=JSON.stringify(['g4',row.crate,v.rev,owned.parent.id,owned.parent.rev,owned.root.id,owned.root.rev,target?.rev,p.vital.life])
  return {offer:{subject,label,reason},row,v,...owned}
 }
 return {offer:{subject:'g4/none',label,reason:number===convoyCount?'Вся партия уже принята':'Нужна целая коробка G4 в руках или на своей тележке'}}
}
export function deliverConvoy(w:World,id:string,subject:string){
 const c=w.campaign.convoy,s=w.store,choice=deliveryChoice(w,id)
 if(!c||!s||!choice||choice.offer.subject!==subject||choice.offer.reason||!choice.row||!choice.v)return choice?.offer.reason??'Коробка или условия изменились'
 const target=s.roots[convoyReceipt],count=delivered(c),v=choice.v,row=choice.row,before=convoyTotalReward(c)
 if(!target||target.kind!=='shipment'||!target.unavailable||move(s,v,target,1,{preview:true}).code)return 'Приём партии недоступен'
 const code=move(s,v,target,1).code;if(code)return code
 row.delivered=w.t;if(c.trip?.arrival?.crates.includes(row.crate))row.vehicle=true;const reward=convoyTotalReward(c);s.market!.relation+=reward-before;touch(s,s.roots[workshopMarket]);refresh(w,id);w.settlement.changes++
 return 'Партия G4 · принято '+(count+1)+' / 6 · доверие +'+reward+' всего'
}
/** Daily market already advances a single durable arrival. At a later actual
 * arrival, transfer the SAME original lot from each accepted physical crate.
 * Full market defers the crate to a later arrival; never issues replacement. */
export function releaseConvoyMarket(w:World,b:Root,day:number){
 const c=w.campaign.convoy,s=w.store;if(!c||!s)return
 for(const row of c.rows){
  if(b.contents.length>=60)break
  if(row.delivered===undefined||row.released!==undefined||Math.floor(row.delivered/(tickHour*24))>=day)continue
  const goods=fullCrate(s,row);if(!goods||goods.v.parent!==convoyReceipt)throw Error('Повреждена принятая партия G4')
  if(move(s,goods.child,b,goods.child.count,{preview:true}).code)continue
  const code=move(s,goods.child,b,goods.child.count).code;if(code)throw Error('Не удалось переместить принятую партию G4')
  row.released=w.t;w.settlement.changes++
 }
}
export function convoyRead(w:World,id:string):ConvoyRead|undefined{
 const c=w.campaign.convoy,p=live(w,id);if(!c||!p)return
 const driver=distance(p,c.driver)<=32&&visible(w,p,c.driver,false)?c.driver:undefined
 const delivery=deliveryChoice(w,id),receiver=delivery?c.receiver:undefined
 const arrival=arrivalChoice(w,id);if(!driver&&!receiver&&!arrival)return
 const count=delivered(c);return {driver,receiver,delivered:count,reward:convoyTotalReward(c),offer:delivery?.offer,arrival:arrival?{point:arrival.point,offer:arrival.offer}:undefined}
}
export function convoyCrateInfo(w:World,v:Thing){
 const c=w.campaign.convoy,row=c?.rows.find(r=>r.crate===v.id);if(!c||!row||row.delivered!==undefined)return
 return 'Партия G4 · коробка '+(c.rows.indexOf(row)+1)+' / 6 · '+(fullCrate(w.store!,row)?'целая · сдать у мастерской':'неполная или содержимое заменено')
}
/** Existing saves without this optional event never generate fresh items.
 * Uncredited goods can be legitimately consumed/lost; only accepted stock
 * remains protected and exact until its one market transfer. */
export function validateConvoy(w:World){
 const c=w.campaign.convoy;if(c===undefined){if(w.store?.roots?.[convoyReceipt])throw Error('Потеряна история G4');return}
 const s=w.store,receipt=s?.roots?.[convoyReceipt],v=w.roadVehicles?.find(v=>v.id===c?.vehicle)
 if(!c||!s||!receipt||receipt.kind!=='shipment'||!receipt.unavailable||receipt.owner||receipt.where||!Array.isArray(receipt.contents)||receipt.capacityMl!==435000||receipt.lengthMm!==660||receipt.maxLoadG!==100000||!v||v.kind!=='minivan'||!Number.isSafeInteger(c.created)||c.created<0||c.created>w.t||!finitePoint(c.driver)||!Number.isFinite(c.driver.yaw)||!finitePoint(c.receiver)||!Array.isArray(c.rows)||c.rows.length!==convoyCount)throw Error('Повреждена история «Хромая колонна»')
 const ids=new Set<string>(),accepted=new Set<string>()
 for(const [i,row] of c.rows.entries()){
  if(!row||!text(row.crate)||!text(row.payload)||ids.has(row.crate)||ids.has(row.payload)||row.crate===row.payload||row.def!==cargoDefs[i]||row.count!==eachCount||!Number.isSafeInteger(row.payloadRev)||row.payloadRev<0||row.delivered!==undefined&&(!Number.isSafeInteger(row.delivered)||row.delivered<c.created||row.delivered>w.t)||row.vehicle!==undefined&&(row.vehicle!==true||row.delivered===undefined||!c.trip?.arrival?.crates?.includes(row.crate)||row.delivered<c.trip.arrival.tick)||row.released!==undefined&&(row.delivered===undefined||!Number.isSafeInteger(row.released)||row.released> w.t||Math.floor(row.released/(tickHour*24))<=Math.floor(row.delivered/(tickHour*24))))throw Error('Повреждена запись партии G4')
  ids.add(row.crate);ids.add(row.payload)
  if(row.delivered!==undefined){const crate=s.items[row.crate];accepted.add(row.crate);if(!crate||crate.parent!==convoyReceipt||crate.definitionId!==cargoBox||crate.source!=='convoy/G4'||crate.count!==1||row.released===undefined&&!fullCrate(s,row)||row.released!==undefined&&crate.contents.length)throw Error('Повреждён принятый груз G4')}
 }
 if(receipt.contents.length!==accepted.size||receipt.contents.some(id=>!accepted.has(id)))throw Error('Лишний принятый груз G4')
 const t=c.trip,xy=(p:XY|undefined)=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=1e6&&Math.abs(p.y)<=1e6,tick=(n:number)=>Number.isSafeInteger(n)&&n>=c.created&&n<=w.t
 if(t!==undefined){
  if(!t||!tick(t.started)||!xy(t.origin)||distance(t.origin,c.driver)>8||!xy(t.last)||!Number.isFinite(t.metres)||t.metres<=0||t.metres>maxTrip||t.metres<distance(t.origin,t.last)-.015||!Array.isArray(t.crates)||t.crates.length<4||t.crates.length>6||new Set(t.crates.map(r=>r?.id)).size!==t.crates.length||t.crates.some(r=>!r||!c.rows.some(q=>q.crate===r.id)||!Number.isSafeInteger(r.rev)||r.rev<0))throw Error('Повреждена поездка V17')
  const a=t.arrival;if(a!==undefined&&(!a||!tick(a.tick)||a.tick<t.started||!xy(a.point)||!samePoint(t.last,a.point)||distance(a.point,c.receiver)>35||!text(a.lane)||!Number.isFinite(a.roadMetres)||a.roadMetres<=0||t.metres<Math.max(6,a.roadMetres*.80)||distance(t.origin,a.point)<Math.max(6,distance(t.origin,c.receiver)*.50)||!Number.isFinite(a.footMetres)||a.footMetres<=0||a.footMetres>35||!Array.isArray(a.crates)||a.crates.length<4||a.crates.length>6||new Set(a.crates).size!==a.crates.length||a.crates.some(id=>!t.crates.some(r=>r.id===id))))throw Error('Повреждено прибытие V17')
 }
}
