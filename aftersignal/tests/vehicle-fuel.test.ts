import test from 'node:test'
import assert from 'node:assert/strict'
import {gripFixture} from './vehicle-grip-fixture.ts'
import {classVanDriveFixture} from './vehicle-class-fixture.ts'
import {loadCargo,roughShockRoute} from './vehicle-suspension-fixture.ts'
import {distance} from './road-density-fixture.ts'
import {boardRoad,driveRoad,leaveRoad,parkRoad} from '../worldgen/road-control.ts'
import {boardVan,leaveVan,parkVan} from '../worldgen/van-control.ts'
import {roadRunning} from '../worldgen/road-vehicle-state.ts'
import {originalRunning} from '../worldgen/vehicle-exhaust.ts'
import {roadClassPrototype,usesGddRoadFuel,roadKinds} from '../worldgen/road-prototypes.ts'
import {gddFuelUse,wholeGddFuel} from '../worldgen/vehicle-fuel.ts'
import {roadPayload} from '../worldgen/vehicle-suspension.ts'
import {vehicleTraction} from '../worldgen/vehicle-traction.ts'
import {roadCargoKey} from '../inventory/road-cargo.ts'
import {verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {tick,type Input} from '../sim.ts'
import {hour} from '../characters/growth.ts'

const idle:Input={x:0,y:0,run:false,slow:false}
const close=(v:number,expected:number,tolerance=1e-6)=>assert.ok(Math.abs(v-expected)<tolerance,`${v} != ${expected}`)
const eff=(v:{fuelMl:number,fuelRemainder?:number})=>v.fuelMl-(v.fuelRemainder??0)
const vanEff=(v:{fuel:number,fuelRemainder?:number})=>v.fuel-(v.fuelRemainder??0)
const surf={paved:1,gravel:1.10,earth:1.20,ice:1.12}
test('Exact GDD game-clock example and bounded material coefficients, integer remainder, only mapped required classes',()=>{
 const f=gripFixture(['driver','observer'],false,48,'hatchback')
 assert.equal(hour,3000)
 const travel=gddFuelUse(8000,.14,.5,'paved'),parked=gddFuelUse(0,.14,.5,'paved')*1500
 close(travel,1260);close(parked,350);close(travel+parked,1610)
 for(const [surface,n] of Object.entries(surf) as [keyof typeof surf,number][])close(gddFuelUse(1000,.14,.5,surface),157.5*n)
 assert.equal(wholeGddFuel(350-1e-12),350);assert.equal(wholeGddFuel(.99),0)
 assert.deepEqual(roadKinds.filter(k=>usesGddRoadFuel(f.world,k)).sort(),['ambulance','hatchback','minibus','pickup','sedan','suv','wagon'])
 assert.deepEqual(roadKinds.filter(k=>usesGddRoadFuel({region:'training',geo:{id:'training',source:'gdd-training-v1'}},k)),[])
 console.log('ROTLINE_GDD_FUEL_EXAMPLE '+JSON.stringify({gameHourTicks:hour,driveMl:travel,parkedMl:parked,totalMl:travel+parked,surface:surf}))
})

test('Actual healthy stocked native car: same finite half payload on real paved then rough ground, exact measured swept metres and no double idle; extra native model keeps old formula',()=>{
 const f=gripFixture(['driver','observer'],false,48,'hatchback'),{world:w,scene,v,key}=f,id='driver',model=roadClassPrototype(w,v.kind)
 loadCargo(w,roadCargoKey(v),id,.5);const load=roadPayload(w,v);assert.ok(load>.495&&load<=.5);assert.ok(boardRoad(w,id,v,0,v.revision))
 function drive(input:{x:number,y:number},steps:number,target?:(terrain:string)=>boolean){
  let cost=0,metres=0,idles=0;const start=eff(v),samples:Record<string,number>={}
  for(let n=0;n<steps;n++){const before={...v},terrain=vehicleTraction(w,scene,v,v.kind).terrain;assert.ok(!target||target(terrain));w.t++;driveRoad(w,id,v,input,undefined,20);const m=distance(before,v);metres+=m;samples[terrain]=(samples[terrain]??0)+m;if(m>0)cost+=m*model.travelMl*(1+.25*load)*surf[terrain];else{cost+=700/3000;idles++}}
  const spent=start-eff(v);close(spent,cost);assert.ok(metres>3);return {metres,spent,idles,samples,mlPerM:(spent-idles*700/3000)/metres}
 }
 const paved=drive(key,30,s=>s==='paved');parkRoad(v);assert.ok(leaveRoad(w,id))
 const rough=roughShockRoute(w,scene,id,v);assert.ok(boardRoad(w,id,v,0,v.revision));const earth=drive(rough.key,rough.ticks,s=>s==='earth');parkRoad(v);assert.ok(leaveRoad(w,id));close(earth.mlPerM/paved.mlPerM,1.20);assert.ok(verify(w.store!))
 const e=gripFixture(['driver','observer'],false,48,'coupe'),ev=e.v,ew=e.world,em=roadClassPrototype(ew,ev.kind),before=eff(ev);assert.ok(boardRoad(ew,id,ev,0,ev.revision))
 let travel=0;for(let i=0;i<20;i++){const q={...ev};driveRoad(ew,id,ev,e.key,undefined,20);travel+=distance(q,ev)}parkRoad(ev);for(let i=0;i<20;i++)driveRoad(ew,id,ev,idle,undefined,20)
 close(before-eff(ev),40*em.idleMl/20+travel*em.travelMl);assert.ok(travel>1)
 console.log('ROTLINE_ACTUAL_FUEL_SURFACE '+JSON.stringify({vehicle:v.id,load,paved,earth,oldExtra:{kind:ev.kind,travel,spent:before-eff(ev),oldRate:em.travelMl,oldIdleMlPerS:em.idleMl}}))
})

test('Actual ordinary mapped running engines at rest: true fixed native ticks, van no-input path, same saved fraction, physical exit then no charge',()=>{
 const f=gripFixture(['driver','observer'],false,48,'hatchback'),{world:w,scene,v}=f,id='driver'
 assert.ok(boardRoad(w,id,v,0,v.revision));const from={...v},first=eff(v),inputs=new Map([[id,idle]])
 // 1500 actual project ticks = 30 game minutes. Stop before any service
 // simulation could be mistaken for an externally supplied fuel debit.
 for(let i=0;i<1500;i++){tick(w,inputs);assert.ok(roadRunning(v));assert.equal(v.speed,0)}
 assert.deepEqual([v.x,v.y],[from.x,from.y]);assert.equal(v.fuelMl,from.fuelMl-350);close(first-eff(v),350)
 tick(w,inputs);const rem=v.fuelRemainder;assert.ok(rem&&rem>0&&rem<1)
 parkRoad(v);assert.ok(leaveRoad(w,id));const last=eff(v);for(let i=0;i<40;i++)tick(w,inputs);assert.equal(eff(v),last)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),sv=saved.roadVehicles!.find(a=>a.id===v.id)!;assert.equal(sv.fuelRemainder,rem);assert.equal(eff(sv),last);assert.ok(verify(saved.store!))
 const orig=classVanDriveFixture(48),ow=orig.world,ov=ow.store!.van,site=orig.v,pose={...site};assert.ok(boardVan(ow,orig.id));const start=vanEff(ov),map=new Map([[orig.id,idle]])
 for(let i=0;i<150;i++){tick(ow,map);assert.ok(originalRunning(ow));assert.equal(site.speed??0,0)}
 close(start-vanEff(ov),35);assert.deepEqual([site.x,site.y],[pose.x,pose.y]);assert.ok(leaveVan(ow,orig.id));const done=vanEff(ov);for(let i=0;i<40;i++)tick(ow,map);assert.equal(vanEff(ov),done)
 const os=restore(JSON.parse(JSON.stringify(ow)),ow.region,orig.scene);assert.equal(vanEff(os.store!.van),done);assert.ok(verify(os.store!))
 console.log('ROTLINE_ACTUAL_FUEL_IDLE '+JSON.stringify({roadTicks:1500,roadParkedMl:350,roadPositionExact:true,savedFraction:rem,originalVanTicks:150,originalVanParkedMl:start-done,vanNoInput:true,vanPositionExact:true,off40TicksEach:true,restart:true}))
})
