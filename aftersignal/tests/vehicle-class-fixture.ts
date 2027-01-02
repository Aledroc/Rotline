import assert from 'node:assert/strict'
import {gripFixture,gripKeys,realWeather} from './vehicle-grip-fixture.ts'
import {naturalFleet,distance} from './road-density-fixture.ts'
import {roadCargoDimensions,roadPrototype,vanHistoricalCargo} from '../worldgen/road-prototypes.ts'
import {roadBounds,hullOverlap,roadHullContains,type RoadVehicleKind} from '../worldgen/road-vehicle-state.ts'
import {roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {carObstruction,change,traversable,type Position,type Scene} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {vanPhysics,normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import {roadGroundSurface} from '../worldgen/vehicle-tread-surface.ts'
import {ground,grant,rollDrops,refresh} from '../inventory/actors.ts'
import {definition} from '../inventory/catalog.ts'
import {fluid,issue,move,mass,used,limits,touch,verify} from '../inventory/ledger.ts'
import {loadCargo} from './vehicle-suspension-fixture.ts'
import {impactCargoRear} from '../inventory/cargo-damage.ts'
import {roadPumpReason} from '../inventory/fuel-station.ts'
import {clear,interaction,spawnHero,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {vanIntakeDeficit} from '../worldgen/engine-air.ts'
import {vanPayload} from '../worldgen/vehicle-suspension.ts'

/** Construct an isolated exact pre-class-change save on actual native
 * geometry. All finite physical seeded items remain; no synthetic root or
 * player/vehicle movement once the save is handed to the native game. */
export function oldClassShape(w:World){
 const s=w.store!;delete s.vehicleClassVersion
 for(const v of w.roadVehicles!){const b=s.roots[roadCargoKey(v)];Object.assign(b,roadCargoDimensions(v.kind,!!v.rearFolded,true));assert.ok(!limits(s,b),'actual stock fits exact historical envelope '+v.id);assert.ok(v.fuelMl<=roadPrototype(v.kind,true).tank)}
 Object.assign(s.roots['van/trunk'],vanHistoricalCargo);s.van.fuel=55000;assert.ok(verify(s))
}
export function classMigrationFixture(ids:readonly [string,string]){
 const f=gripFixture(ids,false,112,'hatchback'),{world:w,scene,v}=f,s=w.store!,[driver,helper]=ids,p=w.players[helper]
 Object.assign(p,roadCargoRear(v));assert.ok(clear(w,p)&&roadCargoPoint(w,helper,v));oldClassShape(w)
 const floor=ground(s,p,'Реальный запас для проверки старого сохранения'),h=s.roots[roadCargoKey(v)]
 const crates=Array.from({length:4},()=>{const c=issue(s,floor,'home_05');issue(s,c,'salvage_12',3);assert.equal(move(s,c,h).code,'');return c})
 assert.equal(used(s,h),290000);assert.ok(!limits(s,h));const deposit=grant(w,helper,'salvage_12');refresh(w,helper)
 const sedan=w.roadVehicles!.find(a=>a.kind==='sedan')!,sr=s.roots[roadCargoKey(sedan)]
 for(const k of sr.contents.slice())assert.equal(move(s,s.items[k],floor).code,'')
 for(let i=0;i<5;i++){const c=issue(s,floor,'home_05');assert.equal(move(s,c,sr).code,'')}
 const shelf=issue(s,floor,'home_06');assert.equal(move(s,shelf,sr).code,'');assert.equal(used(s,sr),406500);assert.ok(impactCargoRear(w,sedan,-4,true)>0)
 const pickup=w.roadVehicles!.find(a=>a.kind==='pickup')!,pr=loadCargo(w,roadCargoKey(pickup),helper,.93).root
 const smalls=[issue(s,floor,'salvage_12'),issue(s,floor,'salvage_12')];for(const a of smalls)assert.equal(move(s,a,pr).code,'')
 const can=issue(s,floor,'camp_07'),other=issue(s,floor,'camp_07');can.fluid=fluid('drink_01',5000);touch(s,can);assert.equal(move(s,can,pr).code,'');assert.ok(mass(s,pr)>620000&&!limits(s,pr))
 const ambulance=w.roadVehicles!.find(a=>a.kind==='ambulance')!,ar=loadCargo(w,roadCargoKey(ambulance),helper,.64).root;assert.ok(mass(s,ar)>420000&&!limits(s,ar))
 const wagon=w.roadVehicles!.find(a=>a.kind==='wagon')!,wr=s.roots[roadCargoKey(wagon)];wagon.rearFolded=true;Object.assign(wr,roadCargoDimensions('wagon',true,true));const board=issue(s,floor,'build_01');assert.equal(definition(board.definitionId).lengthMm,1800);assert.equal(move(s,board,wr).code,'')
 const suv=w.roadVehicles!.find(a=>a.kind==='suv')!;suv.fuelMl=68000;rollDrops(w);assert.ok(verify(s));return {...f,crates,deposit,floor,h,sr,pr,ar,wr,smalls,can,other,board,suv,helper,driver}
}
/** An actual valid native SUV at a real petrol station. Every other
 * existing car and installed ledger root remains in the same scene. */
export function legacySuvPumpFixture(){
 const {world:w,scene}=naturalFleet(),s=w.store!,v=w.roadVehicles!.find(a=>a.kind==='suv')!,station=scene.map.fuelStations!.find(a=>a.kinds.petrol)!,p=w.players.driver=spawnHero(w,'mechanic');readyActor(w,'driver');w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false);change(w,station.id,{fuel:{petrol:8000}});oldClassShape(w);v.fuelMl=65003;v.fuelLine=0;delete v.locked
 const b=roadBounds(v),q=station.park
 for(const dx of [0,.5,-.5,1,-1])for(const dy of [0,.5,-.5,1,-1]){
  const at={...q,x:q.x+dx,y:q.y+dy,level:0,speed:0,track:undefined};if(carObstruction(scene,at,{x:Math.cos(at.yaw),y:Math.sin(at.yaw)},b.halfLength,b.halfWidth)||hullOverlap(at,b,w.sites[1],vanPhysics)||w.roadVehicles!.some(a=>a!==v&&hullOverlap(at,b,a,roadBounds(a))))continue
  Object.assign(v,at)
  for(const r of [.65,.85,1.05,1.25,1.4])for(let i=0;i<32;i++){
   Object.assign(p,{x:station.x+Math.cos(i*Math.PI/16)*r,y:station.y+Math.sin(i*Math.PI/16)*r,level:0});if(!clear(w,p)||roadHullContains(v,p))continue
   if(roadPumpReason(w,'driver',station,v)==='Бак заполнен'){assert.ok(verify(s));return {world:w,scene,v,station}}
  }
 }
 throw Error('No actual legal SUV fuel station approach')
}
/** Original van on a genuinely long mapped road with its actual larger
 * oriented hull. Same native route/guard selection as road grip fixture. */
export function classVanDriveFixture(length=112){
 const {world:w,scene}=naturalFleet(),s=w.store!,id='driver',p=w.players[id]=spawnHero(w,'mechanic');readyActor(w,id);w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false);w.fixed=true;s.van.fuel=12000;s.van.fuelRemainder=0
 for(const key of ['auto_01','auto_02','auto_03','auto_04','auto_05','auto_06','auto_07','auto_08','auto_09']){const part=s.items[s.equipment[key]];if(part){part.durability=100;if(key==='auto_01')part.charge=80;touch(s,part)}}
 const v=w.sites[1],floor=ground(s,p);for(const k of s.roots['van/trunk'].contents.slice())assert.equal(move(s,s.items[k],floor).code,'');assert.equal(vanPayload(w),0);assert.equal(vanIntakeDeficit(w),0);rollDrops(w)
 const legal=(from:VanPose,to:VanPose)=>roadGroundSurface(scene,to)==='asphalt'&&nextSurface(scene,w,from,to,true,vanPhysics.halfWidth)===undefined&&!carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},vanPhysics.halfLength,vanPhysics.halfWidth)&&!w.roadVehicles!.some(a=>hullOverlap(to,vanPhysics,a,roadBounds(a)))
 const options=scene.map.roads.filter(r=>r.surface==='asphalt'&&r.vehicle&&!r.bridge&&!r.tunnel&&!r.link&&!r.level&&r.width>=5&&distance(r.a,r.b)>=length+5).flatMap(r=>{const angle=Math.atan2(r.b.y-r.a.y,r.b.x-r.a.x);return gripKeys.map(key=>({r,key,yaw:Math.atan2(key.y,key.x),error:Math.min(Math.abs(normalizeYaw(Math.atan2(key.y,key.x)-angle)),Math.abs(normalizeYaw(Math.atan2(key.y,key.x)-angle-Math.PI)))})).filter(a=>a.error<.11)}).sort((a,b)=>a.error-b.error||distance(b.r.a,b.r.b)-distance(a.r.a,a.r.b))
 for(const {r,key,yaw} of options){const u={x:Math.cos(yaw),y:Math.sin(yaw)},middle={x:(r.a.x+r.b.x)/2,y:(r.a.y+r.b.y)/2};for(const lateral of [0,.45,-.45,.85,-.85]){
  const start:VanPose={x:middle.x-u.x*length/2-u.y*lateral,y:middle.y-u.y*length/2+u.x*lateral,yaw,speed:0,level:0},at=(d:number,side=0)=>({...start,x:start.x+u.x*d-u.y*side,y:start.y+u.y*d+u.x*side})
  if(!legal(start,start))continue;let ok=true,last=start;for(let d=.4;d<=length+.001;d+=.4){const point=at(d);if(!legal(last,point)){ok=false;break}last=point}if(!ok)continue
  const door=at(.65,1.56);Object.assign(v,start);Object.assign(p,door);if(!clear(w,p)||!traversable(scene,w,start,door,'walk')||!interaction(w,id)?.label.startsWith('Сесть за руль'))continue
  return {world:w,scene,v,id,key,start,road:r.id,length}
 }}
 throw Error('No actual explicit asphalt '+length+'m legal keyboard original van route')
}
