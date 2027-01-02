import test from 'node:test'
import assert from 'node:assert/strict'
import {classMigrationFixture,legacySuvPumpFixture,classVanDriveFixture} from './vehicle-class-fixture.ts'
import {gripFixture} from './vehicle-grip-fixture.ts'
import {distance,naturalFleet} from './road-density-fixture.ts'
import {roadPrototype,roadClassPrototype,roadCargoDimensions,roadClassCargoDimensions,usesGddVehicleClasses,vanClassSpec,type RoadVehicleKind} from '../worldgen/road-prototypes.ts'
import {roadCargoKey} from '../inventory/road-cargo.ts'
import {roadSeat,roadBounds} from '../worldgen/road-vehicle-state.ts'
import {boardRoad,leaveRoad,parkRoad} from '../worldgen/road-control.ts'
import {boardVan,parkVan,leaveVan} from '../worldgen/van-control.ts'
import {used,mass,verify,move,combine,pour,limits,inside} from '../inventory/ledger.ts'
import {personal} from '../inventory/actors.ts'
import {search,view} from '../inventory/access.ts'
import {ref} from '../inventory/commands.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roadPumpReason,refuelParkedRoad,refuelParkedVan} from '../inventory/fuel-station.ts'
import {stationStock} from '../worldgen/fuel-sites.ts'
import {quickWheelFixture} from './quick-wheel-fixture.ts'
import {restore} from '../persistence.ts'
import {commonState} from '../inventory/public.ts'
import {buildScene} from '../worldgen/loader.ts'
import {district,tick,type Input} from '../sim.ts'
import {carObstruction} from '../worldgen/scene.ts'
import {vehicleTraction} from '../worldgen/vehicle-traction.ts'
import {roadPayload,vanPayload} from '../worldgen/vehicle-suspension.ts'
const idle={x:0,y:0,run:false,slow:false}
const rows={hatchback:[4,160,220,38,6,85],sedan:[4,250,400,50,8,100],wagon:[4,320,650,55,9,95],pickup:[2,620,1050,70,13,90],suv:[4,420,720,65,12,90],ambulance:[3,420,1100,75,15,80],minibus:[8,450,900,80,16,75]} as const
const keys=Object.keys(rows) as (keyof typeof rows)[]
const close=(v:number,expected:number,tolerance=1e-6)=>assert.ok(Math.abs(v-expected)<tolerance,`${v} != ${expected}`)

test('Native mapped class limits and exact pre-class cargo/tank save: retained IDs, no new deposit through nested or pour, outward access and one-time migration',()=>{
 const f=classMigrationFixture(['driver','helper']),old=f.world,s0=old.store!,allIDs=[...new Set([...Object.values(s0.roots).filter(r=>r.kind==='vehicle'||r.kind==='ground').flatMap(r=>inside(s0,r).map(a=>a.id)),f.deposit.id])].sort(),raw=JSON.parse(JSON.stringify(old)),priorCargo=Object.fromEntries(old.roadVehicles!.map(v=>[roadCargoKey(v),[...s0.roots[roadCargoKey(v)].contents]])),originalVan=[...s0.roots['van/trunk'].contents],damage=f.sr.cargoBlocked
 const w=restore(raw,old.region,f.scene),s=w.store!,h=s.roots[f.h.id],sr=s.roots[f.sr.id],pr=s.roots[f.pr.id],ar=s.roots[f.ar.id],wr=s.roots[f.wr.id],v=w.roadVehicles!.find(a=>a.id===f.v.id)!,suv=w.roadVehicles!.find(a=>a.id===f.suv.id)!,p=w.players.helper
 assert.equal(s.vehicleClassVersion,1);assert.ok(allIDs.every(id=>!!s.items[id]));assert.deepEqual(s.roots['van/trunk'].contents,originalVan);assert.equal(s.van.fuel,55000);assert.deepEqual(vanClassSpec(w).cargo,{capacityMl:2600000,lengthMm:1900,maxLoadG:850000});assert.equal(vanClassSpec(w).tank,75000);close(vanClassSpec(w).speed*3.6,80);close(vanClassSpec(w).travelMl*100,14)
 for(const a of w.roadVehicles!){const proto=roadClassPrototype(w,a.kind),root=s.roots[roadCargoKey(a)],dim=roadClassCargoDimensions(w,a.kind,!!a.rearFolded);assert.deepEqual(root.contents,priorCargo[root.id]);assert.deepEqual([root.capacityMl,root.maxLoadG,root.lengthMm],[dim.capacityMl,dim.maxLoadG,dim.lengthMm]);if(keys.includes(a.kind as keyof typeof rows)){const expected=rows[a.kind as keyof typeof rows];assert.deepEqual([proto.seats.length,proto.cargo.maxLoadG/1000,proto.cargoLitres,proto.tank/1000],[...expected.slice(0,4)]);close(proto.travelMl*100,expected[4]);close(proto.speed*3.6,expected[5])}else assert.deepEqual(proto,roadPrototype(a.kind,true))}
 assert.ok(h.legacyCargo&&sr.legacyCargo&&pr.legacyCargo&&ar.legacyCargo);assert.equal(used(s,h),290000);assert.equal(used(s,sr),406500);assert.equal(sr.cargoBlocked,damage);assert.ok(mass(s,pr)>pr.maxLoadG&&mass(s,ar)>ar.maxLoadG);assert.equal(wr.capacityMl,1030000);assert.equal(wr.maxLoadG,320000);assert.equal(s.items[f.board.id].parent,wr.id);assert.equal(wr.legacyCargo,undefined);assert.equal(suv.fuelMl,68000);assert.equal(suv.legacyFuelOverflow,true);assert.ok(!Object.hasOwn(commonState(w).roadVehicles!.find(a=>a.id===suv.id)!,'legacyFuelOverflow'));assert.ok(verify(s))
 const again=restore(JSON.parse(JSON.stringify(w)),w.region,f.scene);assert.ok(again.store!.roots[h.id].legacyCargo&&again.roadVehicles!.find(a=>a.id===suv.id)?.legacyFuelOverflow);assert.deepEqual(again.store!.roots[h.id].contents,h.contents)
 p.online=true;assert.equal(search(w,'helper',{v:1,type:'Search',commandId:'legacy-open',inputSeq:1,from:ref(h),option:'0'}),'');assert.equal(view(w,'helper').roots.find(a=>a.id===h.id)?.legacyCargo,true);assert.match(quickOptions(w,'helper',view(w,'helper'),false).options.find(a=>a.id==='cargo')!.detail,/220 л · 160 кг/)
 const deposit=s.items[f.deposit.id],crate=s.items[f.crates[0].id],hands=personal(s,'helper','hands'),before=JSON.stringify(s);assert.equal(move(s,deposit,h).code,'NO_VOLUME');assert.equal(move(s,deposit,crate).code,'NO_VOLUME');assert.equal(JSON.stringify(s),before)
 // Same-root stack merging may conserve the old contents; a different
 // parent cannot be merged into that root as a disguised new deposit.
 const [a,b]=f.smalls.map(a=>s.items[a.id]),m=mass(s,pr),u=used(s,pr);assert.equal(combine(s,deposit,a),'INCOMPATIBLE');assert.equal(combine(s,a,b),'');assert.equal(mass(s,pr),m);assert.equal(used(s,pr),u);assert.ok(pr.legacyCargo)
 const can=s.items[f.can.id],other=s.items[f.other.id];assert.equal(pour(s,can,other,1000),'');assert.equal(can.fluid!.ml,4000);assert.equal(other.fluid!.ml,1000);assert.ok(mass(s,pr)>pr.maxLoadG);const beforePour=JSON.stringify(s);assert.equal(pour(s,other,can,1000),'TOO_HEAVY');assert.equal(JSON.stringify(s),beforePour);assert.ok(verify(s))
 assert.equal(move(s,crate,hands).code,'');assert.equal(crate.parent,hands.id);assert.equal(h.legacyCargo,undefined);assert.equal(used(s,h),217500);assert.equal(move(s,deposit,h).code,'');assert.ok(used(s,h)<220000);assert.ok(verify(s));assert.ok(allIDs.every(id=>id===a.id||!!s.items[id]));assert.ok(f.crates.every(c=>!!s.items[c.id]));assert.ok(f.crates.every(c=>s.items[c.id].contents.length===1))
 const final=restore(JSON.parse(JSON.stringify(w)),w.region,f.scene);assert.equal(final.store!.roots[h.id].legacyCargo,undefined);assert.deepEqual(final.store!.roots[h.id].contents,h.contents);assert.ok(verify(final.store!))
 for(const mutation of [(x:typeof raw)=>{x.store.vehicleClassVersion=1},(x:typeof raw)=>{x.roadVehicles.find((a:typeof v)=>a.id===suv.id).fuelMl=70001}]){const bad=structuredClone(raw);mutation(bad);assert.throws(()=>restore(bad,w.region,f.scene))}
 const malformed=structuredClone(w);Object.assign(malformed.store!.roots[h.id],roadCargoDimensions('hatchback',false,true));assert.throws(()=>restore(malformed,w.region,f.scene),/грузовой отсек/)
 const fake=structuredClone(w);fake.store!.roots['van/glove'].legacyCargo=true;assert.throws(()=>restore(fake,w.region,f.scene),/грузовой отсек/)
 const fuel=structuredClone(w);delete fuel.roadVehicles!.find(a=>a.id===suv.id)!.legacyFuelOverflow;assert.throws(()=>restore(fuel,w.region,f.scene),/бак/)
 const training=buildScene('training'),legacy=district('training',training),flat=district('');assert.equal(usesGddVehicleClasses(legacy),false);assert.equal(legacy.store!.vehicleClassVersion,undefined);assert.deepEqual(legacy.store!.roots['van/trunk'].capacityMl,540000);assert.deepEqual(roadClassPrototype(legacy,'hatchback'),roadPrototype('hatchback',true));assert.equal(vanClassSpec(flat).tank,55000);assert.equal(vanClassSpec(legacy).travelMl,.90);assert.equal(vanClassSpec(legacy).speed,12);assert.ok(verify(legacy.store!))
 console.log('ROTLINE_REAL_CLASS_MIGRATION '+JSON.stringify({motorClasses:keys.length+1,rows,van:[3,850,2600,75,14,80],preservedExtraModels:4,idsBefore:allIDs.length,allExistingExceptActualCombine:true,hatch:[290000,217500,used(s,h)],sedan:[used(s,sr),sr.capacityMl,damage],pickup:[m,mass(s,pr),pr.maxLoadG],ambulance:[mass(s,ar),ar.maxLoadG],wagon:[wr.capacityMl,wr.maxLoadG],suv:[suv.fuelMl,65000],nestedDenied:true,pourOutboundOnly:true,mergeConserved:true,markerCleared:true,oldTrainingExact:true,restart:true}))
})

test('Actual finite GDD refuel on native station: retained old SUV excess cannot be topped up, native parked leakage clears once, original mapped van 75L',()=>{
 const f=legacySuvPumpFixture(),w=restore(JSON.parse(JSON.stringify(f.world)),f.world.region,f.scene),v=w.roadVehicles!.find(a=>a.id===f.v.id)!,id='driver',s=w.store!;w.players[id].online=true;assert.equal(v.fuelMl,65003);assert.equal(v.legacyFuelOverflow,true);assert.equal(roadPumpReason(w,id,f.station,v),'Бак заполнен');const stock=stationStock(w,f.station,'petrol');assert.equal(refuelParkedRoad(w,id,f.station,v),'Бак заполнен');assert.equal(stationStock(w,f.station,'petrol'),stock)
 for(let i=0;i<20;i++)tick(w,new Map([[id,idle]]));assert.equal(v.fuelMl,64993);assert.equal(v.legacyFuelOverflow,undefined);assert.equal(roadPumpReason(w,id,f.station,v),'');assert.equal(refuelParkedRoad(w,id,f.station,v),'');assert.equal(v.fuelMl,65000);assert.equal(stationStock(w,f.station,'petrol'),stock-7);assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),w.region,f.scene);assert.equal(saved.roadVehicles!.find(a=>a.id===v.id)?.legacyFuelOverflow,undefined)
 const van=quickWheelFixture(['owner','partner']),vs=van.world.store!;vs.van.fuel=74000;const initial=stationStock(van.world,van.station,'petrol');assert.equal(refuelParkedVan(van.world,'owner',van.station),'');assert.equal(vs.van.fuel,75000);assert.equal(stationStock(van.world,van.station,'petrol'),initial-1000);assert.equal(refuelParkedVan(van.world,'owner',van.station),'Бак заполнен')
 console.log('ROTLINE_REAL_CLASS_TANK '+JSON.stringify({suv:[65003,64993,65000],finiteSpent:7,oldOverflowCleared:true,van:[74000,75000],finiteVanSpent:1000,restart:true}))
})

test('Actual fixed-step native authority on true long dry Vaduz asphalt: mapped representative class caps and measured travel fuel, no changed geometry or free artificial route',()=>{
 const results=[]
 for(const kind of ['hatchback','pickup','ambulance'] as const){
  let f;try{f=gripFixture(['driver','observer'],false,112,kind)}catch(e){if(!String(e).includes('No actual explicit asphalt'))throw e;f=gripFixture(['driver','observer'],false,48,kind)}
  const {world:w,v,scene,key,start,road}=f,model=roadClassPrototype(w,kind),id='driver';assert.equal(roadPayload(w,v),0);assert.ok(boardRoad(w,id,v,0,v.revision));assert.equal(vehicleTraction(w,scene,v,kind).terrain,'paved');const prior=v.fuelMl-(v.fuelRemainder??0),map=new Map<string,Input>([[id,{...idle,...key}],['observer',idle]]);let peak=0,metres=0,steps=0,idleTicks=0
  for(;steps<150&&metres<f.length-4;){const before={...v};tick(w,map);steps++;const m=distance(before,v);metres+=m;if(!m)idleTicks++;peak=Math.max(peak,v.speed);assert.ok(peak<=model.speed+.0001);assert.equal(carObstruction(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},model.bounds.halfLength,model.bounds.halfWidth),undefined);if(v.speed>=model.speed-.001||!m&&steps>3)break}
  assert.ok(metres>20&&peak>8);const consumption=prior-(v.fuelMl-(v.fuelRemainder??0));close(consumption,idleTicks*700/3000+metres*model.travelMl);const capReached=peak>=model.speed-.001;assert.ok(verify(w.store!));parkRoad(v);assert.ok(leaveRoad(w,id));results.push({kind,road,realMetres:metres,peakKmh:peak*3.6,capKmh:model.speed*3.6,capReached,consumptionMl:consumption,idleMl:idleTicks*700/3000,measuredL100km:(consumption-idleTicks*700/3000)/metres*100})
 }
 let f;try{f=classVanDriveFixture()}catch(e){if(!String(e).includes('No actual explicit asphalt'))throw e;f=classVanDriveFixture(48)}const {world:w,scene,v,id,key,start,road}=f,s=w.store!,model=vanClassSpec(w);assert.ok(boardVan(w,id));assert.equal(vanPayload(w),0);let peak=0,metres=0,steps=0,idleTicks=0;const energy=s.van.fuel-(s.van.fuelRemainder??0),map=new Map<string,Input>([[id,{...idle,...key}]])
 for(;steps<150&&metres<f.length-4;){const before={...v};tick(w,map);steps++;const m=distance(before,v);metres+=m;if(!m)idleTicks++;peak=Math.max(peak,v.speed??0);assert.ok(peak<=model.speed+.0001);if(peak>=model.speed-.001||!m&&steps>3)break}
 assert.ok(metres>20&&peak>8);const consumption=energy-(s.van.fuel-(s.van.fuelRemainder??0));close(consumption,idleTicks*700/3000+metres*.14);parkVan(w);assert.ok(leaveVan(w,id));assert.ok(verify(s));results.push({kind:'van',road,realMetres:metres,peakKmh:peak*3.6,capKmh:model.speed*3.6,capReached:peak>=model.speed-.001,consumptionMl:consumption,idleMl:idleTicks*700/3000,measuredL100km:(consumption-idleTicks*700/3000)/metres*100})
 assert.ok(results.some(a=>a.capReached),'at least one actual class reaches its GDD free road ceiling');console.log('ROTLINE_REAL_CLASS_DRIVE '+JSON.stringify(results))
})
