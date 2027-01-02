import test from 'node:test'
import assert from 'node:assert/strict'
import {wagonFoldFixture} from './wagon-fold-fixture.ts'
import {roadCargoDimensions} from '../worldgen/road-prototypes.ts'
import {roadAvailableSeatCount,roadSeatCount,roadSeat,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {boardRoad,leaveRoad,roadDoorPoint,switchRoadSeat,roadInteraction} from '../worldgen/road-control.ts'
import {roadCargoRear,roadCargoKey,wagonFoldRead,wagonFoldReason,setWagonRearFold,closeRoadCargo} from '../inventory/road-cargo.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {beginInventory,advanceInventory,byCommand,ref} from '../inventory/commands.ts'
import {used,mass,issue,move,verify,children} from '../inventory/ledger.ts'
import {cargoUsableVolume} from '../inventory/cargo-volume.ts'
import {impactCargoRear} from '../inventory/cargo-damage.ts'
import {commonState} from '../inventory/public.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {restore} from '../persistence.ts'
import {definition} from '../inventory/catalog.ts'
import type {Request,Root,Thing} from '../inventory/model.ts'
const stableRoot=({lastCold,...r}:Root)=>r

test('actual wagon rear configuration and exact existing cargo, timed stale protection, long and deformed volume denied on unfold, rear seats unavailable, strict restart',()=>{
 const {world:w,scene,v,key,root,floor,board}=wagonFoldFixture(['p','q']),s=w.store!,p=w.players.p,q=w.players.q
 const original=roadCargoDimensions('wagon'),expanded=roadCargoDimensions('wagon',true),oldIDs=root.contents.slice(),oldStore=structuredClone(s.roadWindows),van=structuredClone(stableRoot(s.roots['van/trunk']))
 assert.deepEqual(original,{capacityMl:650000,lengthMm:1550,maxLoadG:320000});assert.deepEqual(expanded,{capacityMl:1030000,lengthMm:2200,maxLoadG:320000});assert.equal(definition(board.definitionId).lengthMm,1800)
 const legacy=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(legacy.roadVehicles!.find(x=>x.id===v.id)?.rearFolded,undefined);assert.equal(legacy.store!.roots[key].capacityMl,650000);assert.deepEqual(legacy.store!.roots[key].contents,oldIDs)
 let n=0
 function inv(c:Request){let r=beginInventory(w,'p',c);if(p.packing){w.t=p.packing.until;advanceInventory(w,'p',false);r=byCommand(s,'p',c.commandId)}assert.ok(r);return r.code}
 const open=()=>inv({v:1,type:'Search',commandId:'wagon-open-'+(++n),inputSeq:n,from:ref(root),option:'0'})
 const transfer=(item:Thing,from:Root,to:Root)=>inv({v:1,type:'MoveItem',commandId:'wagon-move-'+(++n),inputSeq:n,from:ref(from),to:ref(to),itemId:item.id,itemRev:item.rev,count:item.count})
 const choice=()=>roomOptions(w,'p').find(o=>o.op==='wagon-rear-fold')!
 function fold(){const o=choice();assert.ok(o&&!o.reason,o?.reason);assert.ok(useRoom(w,'p',exactIntentOf(o)));assert.ok(p.job);w.t=p.job.until;workRoom(w,'p',false);assert.equal(p.job,undefined)}
 assert.equal(open(),'OK');assert.ok(v.cargoOpen&&root.open);assert.equal(wagonFoldRead(w,v)?.revision,root.rev)
 assert.ok(boardRoad(w,'q',v,2,v.revision));assert.match(choice().reason!,/места заняты/);assert.notEqual(setWagonRearFold(w,'p',v,v.revision,root.rev,true),'');assert.equal(root.capacityMl,650000);assert.ok(leaveRoad(w,'q'))
 assert.equal(transfer(board,floor,root),'TOO_LONG');assert.equal(board.parent,floor.id);assert.equal(root.capacityMl,650000)
 const stale=choice();assert.ok(useRoom(w,'p',exactIntentOf(stale)));assert.ok(p.job)
 const stock=issue(s,floor,'salvage_07');assert.equal(move(s,stock,root).code,'');w.t=p.job.until;workRoom(w,'p',false);assert.equal(v.rearFolded,undefined);assert.equal(root.capacityMl,650000)
 const revision=v.revision,cargoRev=root.rev;fold();assert.equal(v.rearFolded,true);assert.equal(v.revision,revision+1);assert.equal(root.rev,cargoRev+1);assert.equal(root.capacityMl,1030000);assert.equal(root.lengthMm,2200);assert.equal(root.maxLoadG,320000);assert.equal(roadAvailableSeatCount(v),2);assert.equal(roadSeatCount(v),4);assert.deepEqual(root.contents,[...oldIDs,stock.id])
 Object.assign(q,roadDoorPoint(v,2));assert.match(roadInteraction(w,'q')!.reason!,/ряд сложен/);assert.ok(!boardRoad(w,'q',v,2,v.revision))
 Object.assign(q,roadDoorPoint(v,1));assert.ok(boardRoad(w,'q',v,1,v.revision));assert.ok(!switchRoadSeat(w,'q',v,1,2,v.revision));assert.match(roomOptions(w,'q').find(o=>o.op==='road-seat-2')!.reason!,/ряд сложен/);assert.ok(leaveRoad(w,'q'))
 assert.equal(transfer(board,floor,root),'OK');assert.equal(board.parent,key);assert.match(choice().reason!,/длинные/);assert.equal(wagonFoldRead(w,v)?.blocked,'long');const blockedRow=quickOptions(w,'p',view(w,'p'),false).options.find(o=>o.id==='rear-fold');assert.ok(blockedRow&&!blockedRow.action);assert.match(blockedRow.reason!,/длинные/)
 const publicCar=commonState(w).roadVehicles!.find(x=>x.id===v.id)!;assert.equal(publicCar.cargoRevision,root.rev);assert.equal(publicCar.rearFoldBlock,'long');assert.ok(!Object.hasOwn(publicCar,'contents'))
 const saved=JSON.parse(JSON.stringify(w)),restored=restore(saved,w.region,scene),r=restored.roadVehicles!.find(x=>x.id===v.id)!,rr=restored.store!.roots[key];assert.equal(r.rearFolded,true);assert.equal(rr.capacityMl,1030000);assert.equal(rr.lengthMm,2200);assert.equal(rr.maxLoadG,320000);assert.equal(restored.store!.items[board.id].parent,key);assert.deepEqual(rr.contents,root.contents);assert.ok(verify(restored.store!))
 for(const mut of [
  (x:typeof saved)=>{delete x.roadVehicles.find((a:RoadVehicle)=>a.id===v.id).rearFolded},
  (x:typeof saved)=>{x.roadVehicles.find((a:RoadVehicle)=>a.id===v.id).rearPassengers[0]='q'},
  (x:typeof saved)=>{x.players.q.vehicleBelt={vehicle:v.id,seat:2}},
  (x:typeof saved)=>{x.roadVehicles.find((a:RoadVehicle)=>a.kind==='sedan').rearFolded=true}
 ]){const bad=JSON.parse(JSON.stringify(w));mut(bad);assert.throws(()=>restore(bad,w.region,scene))}
 const hands=s.roots['p/p/hands'];assert.equal(transfer(board,root,hands),'OK');assert.equal(board.parent,hands.id);assert.equal(inv({v:1,type:'Drop',commandId:'wagon-drop-'+(++n),inputSeq:n,from:ref(hands),itemId:board.id,itemRev:board.rev,count:board.count}),'OK');assert.equal(s.roots[board.parent].kind,'ground');assert.equal(wagonFoldRead(w,v)?.blocked,undefined)
 // Reuse the established rear damage effect in focused isolated state
 // (not a claim of a new live collision). Short cargo fits nominal upright
 // but not its physically deformed available volume.
 impactCargoRear(w,v,-4,true);assert.ok(root.cargoBlocked);const target=cargoUsableVolume({...root,...original}),extra:string[]=[]
 while(used(s,root)<=target){const x=issue(s,floor,'home_05');assert.equal(move(s,x,root).code,'');extra.push(x.id)}
 assert.ok(used(s,root)>target&&mass(s,root)<=root.maxLoadG);assert.equal(wagonFoldRead(w,v)?.blocked,'volume');assert.match(choice().reason!,/лишний объём/)
 const kept=root.contents.slice();assert.notEqual(setWagonRearFold(w,'p',v,v.revision,root.rev,false),'');assert.deepEqual(root.contents,kept)
 // Real unload only as much as required, retain every physical item ID.
 while(used(s,root)>target){const item=s.items[extra.pop()??root.contents.at(-1)!];assert.equal(move(s,item,floor).code,'')}
 assert.equal(wagonFoldRead(w,v)?.blocked,undefined);fold();assert.equal(v.rearFolded,undefined);assert.equal(root.capacityMl,650000);assert.equal(root.lengthMm,1550);assert.equal(root.maxLoadG,320000);assert.equal(roadAvailableSeatCount(v),4);assert.ok(oldIDs.every(id=>s.items[id]));assert.ok(s.items[board.id]);assert.deepEqual(s.roadWindows,oldStore);assert.deepEqual(stableRoot(s.roots['van/trunk']),van)
 closeRoadCargo(w,v);const closed=commonState(w).roadVehicles!.find(x=>x.id===v.id)!;assert.equal(closed.cargoRevision,undefined);assert.equal(closed.rearFoldBlock,undefined)
 Object.assign(q,roadDoorPoint(v,2));assert.ok(boardRoad(w,'q',v,2,v.revision));assert.equal(roadSeat(w,'q')?.seat,2);assert.ok(verify(s))
 console.log('ROTLINE_REAL_WAGON_FOLD '+JSON.stringify({vehicle:v.id,capacity:[650,1030,650],length:[1550,2200,1550],mass:320,boardLength:1800,oldTooLong:true,exactLongTransfer:true,staleRootDenied:true,occupiedDenied:true,rearSeatsRestored:true,damagePct:root.cargoBlocked,damagedUprightUsableL:target/1000,volumeDenied:true,allIDsRetained:true,foldedRestart:true,legacyUpright:true,invalidSavedStatesRejected:true,coarseProjectionOnly:true}))
})
