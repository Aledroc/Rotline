import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnHero,interaction,action,type World} from '../sim.ts'
import {naturalFleet} from './road-density-fixture.ts'
import {restore} from '../persistence.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {advanceInventory,beginInventory,ref,byCommand} from '../inventory/commands.ts'
import {adjacent,view,reachables} from '../inventory/access.ts'
import {rootOf,verify,children,used,mass} from '../inventory/ledger.ts'
import {canReachVehicleBay} from '../inventory/van-cargo.ts'
import {initializeRoadCargo,roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roomOptions,useRoom,exactIntentOf,workRoom} from '../interiors/actions.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadBounds,roadPrototype,roadKinds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import type {Request,Root} from '../inventory/model.ts'
import {profiles} from '../inventory/profiles.ts'
import {onMap,traversable} from '../worldgen/scene.ts'
const stableRoot=({lastCold,...r}:Root)=>r
const point=(v:RoadVehicle,x:number,y:number)=>({x:v.x+Math.cos(v.yaw)*x-Math.sin(v.yaw)*y,y:v.y+Math.sin(v.yaw)*x+Math.cos(v.yaw)*y,level:v.level})
function actor(w:World,id:string,at:{x:number,y:number,level?:number}){const p=w.players[id]=spawnHero(w,'mechanic',Object.keys(w.players).length);Object.assign(p,at);readyActor(w,id);return p}
const openCmd=(w:World,id:string,k:string,seq:number):Request=>({v:1,type:'Search',commandId:id+'-search-'+seq,inputSeq:seq,from:ref(w.store!.roots[k]),option:'0'})
function finish(w:World,id:string){const p=w.players[id];if(p.packing){w.t=p.packing.until;advanceInventory(w,id,false)}}
test('all eleven native road cargo roots on actual Vaduz, exact own physical limits, rear access not front/other cars, old van independent',()=>{
 const {world:w,scene}=naturalFleet(),s=w.store!,fleet=w.roadVehicles!;w.mobs=[];assert.deepEqual(fleet.map(v=>v.kind),roadKinds)
 const p=actor(w,'p',roadCargoRear(fleet[0])),van=structuredClone(stableRoot(s.roots['van/trunk'])),vanGlove=structuredClone(stableRoot(s.roots['van/glove']))
 for(const [i,v] of fleet.entries()){
  const key=roadCargoKey(v),spec=roadPrototype(v.kind),r=s.roots[key],b=roadBounds(v)
  assert.ok(r,key);assert.equal(r.kind,'vehicle');assert.equal(r.capacityMl,spec.cargoLitres*1000);assert.equal(r.maxLoadG,spec.cargo.maxLoadG);assert.equal(r.lengthMm,spec.cargo.lengthMm);assert.equal(r.profile,spec.cargo.profile);assert.equal(r.tableVersion,2);assert.ok(!r.open&&!r.opened);assert.ok(used(s,r)<=r.capacityMl&&mass(s,r)<=r.maxLoadG)
  // Actual finite seeded stock is limited by the profile, not a generic van root; empty is valid.
  assert.ok(profiles[spec.cargo.profile]);assert.ok(r.contents.every(k=>s.items[k]?.parent===key))
  Object.assign(p,point(v,b.halfLength+.54,0));assert.ok(!roadCargoPoint(w,'p',v));assert.ok(!canReachVehicleBay(w,'p',key));assert.ok(!adjacent(w,'p').contacts.some(c=>c.id===key))
  Object.assign(p,roadDoorPoint(v,0));assert.ok(!roadCargoPoint(w,'p',v),'driver door is not cargo: '+key)
  Object.assign(p,roadCargoRear(v));assert.ok(onMap(scene,p,.32)&&traversable(scene,w,p,point(v,-b.halfLength-.08,0),'walk'));assert.ok(roadCargoPoint(w,'p',v),key+' reachable rear');assert.ok(canReachVehicleBay(w,'p',key));assert.ok(adjacent(w,'p').contacts.some(c=>c.id===key&&c.vehicle));assert.ok(!view(w,'p').items.some(a=>r.contents.includes(a.id)))
  assert.ok(!canReachVehicleBay(w,'p',fleet[(i+1)%fleet.length].id+'/cargo'));assert.ok(!canReachVehicleBay(w,'p',v.id+'/glove'))
  assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(o=>o.id==='cargo')?.reason,undefined)
  if(spec.cargo.bedEnd!==undefined){Object.assign(p,point(v,(spec.cargo.bedEnd-b.halfLength)/2,b.halfWidth+.52));assert.ok(roadCargoPoint(w,'p',v),'actual open bed side')}
  Object.assign(p,roadCargoRear(v),{level:1});assert.ok(!canReachVehicleBay(w,'p',key));Object.assign(p,roadCargoRear(v))
  const openSeq=w.eventSerial,cmd=openCmd(w,'p',key,i+1);assert.equal(beginInventory(w,'p',cmd),undefined);finish(w,'p');assert.equal(byCommand(s,'p',cmd.commandId)?.code,'OK');assert.ok(v.cargoOpen&&r.open&&r.opened);assert.equal(w.events.some(e=>e.seq>openSeq&&e.action==='open'),spec.cargo.bedEnd===undefined,'actual lid sound only for an enclosed body');assert.ok(reachables(w,'p').allowed.has(key))
  const closeSeq=w.eventSerial,items=r.contents.slice(),option=roomOptions(w,'p').find(o=>o.op==='road-cargo-close:'+v.id)!;assert.ok(option);assert.ok(useRoom(w,'p',exactIntentOf(option)));w.t=p.job!.until;workRoom(w,'p',false);assert.ok(!v.cargoOpen&&!r.open);assert.equal(w.events.some(e=>e.seq>closeSeq&&e.action==='close'),spec.cargo.bedEnd===undefined,'no fake closing hinge on open load bed');assert.deepEqual(r.contents,items)
 }
 assert.deepEqual(stableRoot(s.roots['van/trunk']),van);assert.deepEqual(stableRoot(s.roots['van/glove']),vanGlove);assert.ok(verify(s));console.log('Real Vaduz all 11 road cargo profiles, capacities '+fleet.map(v=>roadPrototype(v.kind).cargoLitres).join('/')+' L, actual rear access and open beds, private finite roots; independent original van.')
})
test('two peers different physical cargo, timed real transfer, stale close by driver, independent saved contents and empty idempotent legacy addition',()=>{
 const {world:w,scene}=naturalFleet(),s=w.store!;w.mobs=[];const a=w.roadVehicles!.find(v=>v.kind==='ambulance')!,b=w.roadVehicles!.find(v=>v.kind==='boxtruck')!,ka=roadCargoKey(a),kb=roadCargoKey(b)
 const p=actor(w,'p',roadCargoRear(a)),q=actor(w,'q',roadCargoRear(b)),d=actor(w,'d',roadDoorPoint(a,0));const first=grant(w,'p','salvage_11'),second=grant(w,'q','salvage_12'),pending=grant(w,'p','tools_02')
 const transfer=(id:string,v:typeof first,k:string,n:number):Request=>({v:1,type:'MoveItem',commandId:id+'-move-'+n,inputSeq:n,from:ref(s.roots[v.parent]??s.items[v.parent]),to:ref(s.roots[k]),itemId:v.id,itemRev:v.rev,count:1})
 for(const [id,k] of [['p',ka],['q',kb]]){const cmd=openCmd(w,id,k,1);beginInventory(w,id,cmd);finish(w,id);assert.equal(byCommand(s,id,cmd.commandId)?.code,'OK')}
 assert.ok(!reachables(w,'p').allowed.has(kb)&&!reachables(w,'q').allowed.has(ka));assert.equal(beginInventory(w,'p',transfer('p',first,kb,2))?.code,'NO_ACCESS')
 for(const [id,v,k] of [['p',first,ka],['q',second,kb]] as const){const cmd=transfer(id,v,k,3);beginInventory(w,id,cmd);finish(w,id);assert.equal(byCommand(s,id,cmd.commandId)?.code,'OK');assert.equal(rootOf(s,v).id,k)}
 const oldRev=s.roots[ka].rev;const cmd=transfer('p',pending,ka,4);beginInventory(w,'p',cmd);assert.ok(p.packing)
 const ticket=interaction(w,'d')!;assert.ok(ticket&&!ticket.reason);assert.notEqual(action(w,'d','KeyE',{x:0,y:0},false,undefined,Math.random,undefined,ticket.context),false);assert.equal(a.driver,'d');assert.ok(!a.cargoOpen&&!s.roots[ka].open);assert.ok(s.roots[ka].rev>oldRev);assert.ok(b.cargoOpen&&s.roots[kb].open);finish(w,'p');assert.notEqual(byCommand(s,'p',cmd.commandId)?.code,'OK');assert.equal(rootOf(s,pending).owner,'p')
 const roots=Object.fromEntries(w.roadVehicles!.map(v=>{const k=roadCargoKey(v);return [k,structuredClone(s.roots[k])]})),stock=Object.fromEntries([first,second].map(v=>[v.id,structuredClone(v)]));const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 for(const [k,r] of Object.entries(roots))assert.deepEqual(saved.store!.roots[k],r)
 for(const [k,v] of Object.entries(stock))assert.deepEqual(saved.store!.items[k],v)
 const legacy=JSON.parse(JSON.stringify(saved)) as World,keep=roadCargoKey(b),before=structuredClone(legacy.store!.roots[keep]);for(const v of legacy.roadVehicles!){const k=roadCargoKey(v);if(k===keep)continue;const remove=(id:string)=>{for(const child of legacy.store!.items[id].contents)remove(child);delete legacy.store!.items[id]};for(const item of children(legacy.store!,legacy.store!.roots[k]))remove(item.id);delete legacy.store!.roots[k];delete v.cargoOpen}
 const poses=structuredClone(legacy.roadVehicles),oldVan=structuredClone(legacy.store!.roots['van/trunk']),migrated=restore(legacy,w.region,scene);assert.deepEqual(migrated.roadVehicles,poses);assert.deepEqual(migrated.store!.roots[keep],before);assert.deepEqual(migrated.store!.roots['van/trunk'],oldVan)
 for(const v of migrated.roadVehicles!){const r=migrated.store!.roots[roadCargoKey(v)];assert.equal(r.tableVersion,2);if(r.id!==keep)assert.equal(r.contents.length,0)}
 const once=JSON.stringify(migrated.store);initializeRoadCargo(migrated,true);assert.equal(JSON.stringify(migrated.store),once);assert.ok(verify(migrated.store!));const migratedA=migrated.roadVehicles!.find(v=>v.id===a.id)!;const oldActor=migrated.players.p;oldActor.online=true;Object.assign(oldActor,roadCargoRear(migratedA));const empty=openCmd(migrated,'p',ka,50);beginInventory(migrated,'p',empty);finish(migrated,'p');assert.equal(byCommand(migrated.store!,'p',empty.commandId)?.code,'OK');assert.equal(migrated.store!.roots[ka].contents.length,0,'legacy opening does not reroll');assert.ok(q.online);console.log('Two different real cargo bins preserved after actual authority transfers and driver closes only own trunk; legacy missing roots added EMPTY idempotently; previous root contents and poses exact.')
})
