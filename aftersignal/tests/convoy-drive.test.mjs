import assert from 'node:assert/strict'
import test from 'node:test'
import {convoyReliefFixture} from './convoy-relief-fixture.ts'
import {move as walk} from '../sim.ts'
import {convoyCurb,convoyReceipt,convoyRead,convoyRoute,convoyTotalReward,certifyConvoyArrival,recordConvoyDrive,validateConvoy} from '../community/convoy.ts'
import {market,caravan} from '../inventory/market.ts'
import {beginInventory,advanceInventory,byCommand,ref} from '../inventory/commands.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {personal,refresh,grant,owned} from '../inventory/actors.ts'
import {issue,verify,rootOf,touch} from '../inventory/ledger.ts'
import {worldFrame,commonState} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {tickHour} from '../inventory/catalog.ts'
import {distance} from '../worldgen/spatial.ts'
import {metres} from '../worldgen/route.ts'
import {removedWheel,wheelHardware,spareDefinition} from '../worldgen/wheel-hardware-state.ts'
import {hardwareView} from '../inventory/wheel-hardware-service.ts'
import {roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {boardRoad,driveRoad,leaveRoad,roadDoorPoint} from '../worldgen/road-control.ts'
import {roadCargoRear} from '../inventory/road-cargo.ts'
import {roadGuide,steerGuide,guideWorld,vaduzCurb} from '../tools/convoy-drive-guide.mjs'

test('Actual native repaired V17 physically drives original manifest to real legal curb and four hand-ins grant only maximum trust difference',()=>{
 const {world:w,scene,v,c,root,rear}=convoyReliefFixture(['owner','peer']),s=w.store,a=w.players.owner,b=w.players.peer,base=s.market.relation,slot=removedWheel(s,v.id),jack=wheelHardware(s,v.id).removed.jack
 assert.ok(slot);const wheel=roadWheelPoint(v,slot,.56),door=roadDoorPoint(v,0),passenger=roadDoorPoint(v,1),origin={x:v.x,y:v.y};const key=owned(s,'owner','tools_04')[0]??grant(w,'owner','tools_04'),spare=issue(s,personal(s,'owner','hands'),spareDefinition);spare.durability=95;touch(s,spare);refresh(w,'owner');assert.ok(verify(s))
 let n=0
 function inventory(id,request){const p=w.players[id],commandId='convoy-drive-'+(++n),r=beginInventory(w,id,{...request,v:1,commandId,inputSeq:n});if(!p.packing)return r?.code;w.t=p.packing.until;advanceInventory(w,id,false);return byCommand(s,id,commandId)?.code}
 function path(id,target){const p=w.players[id];if(distance(p,target)<.025)return;const points=convoyRoute(w,p,target);assert.ok(points,'actual walking route '+JSON.stringify({p:[p.x,p.y],target}));for(const q of points.slice(1)){let stalled=0;for(let j=0;distance(p,q)>.025;j++){
  assert.ok(j<3000,'walk bounded');const d=distance(p,q);walk(w,p,{x:q.x-p.x,y:q.y-p.y},Math.min(3.6,d*20));const after=distance(p,q);stalled=after<d-.001?0:stalled+1;assert.ok(stalled<12,'actual foot route stalled '+JSON.stringify({p:[p.x,p.y],q}))
 }}}
 function use(id,thing,op){const view=hardwareView(w,id);assert.equal(view.slot,slot);assert.equal(inventory(id,{type:'UseItem',itemId:thing.id,itemRev:thing.rev,from:ref(s.roots[thing.parent]??s.items[thing.parent]),option:view.options[op]}),'OK')}
 path('owner',wheel);assert.equal(boardRoad(w,'owner',v,0,v.revision),false);use('owner',spare,'spare');assert.equal(wheelHardware(s,v.id).removed.phase,'fitted');assert.equal(s.roadWheels[v.id].mounted[slot],spare.id);use('owner',key,'finish');assert.equal(wheelHardware(s,v.id).removed,undefined);assert.equal(rootOf(s,s.items[jack]).kind,'ground');assert.equal(c.trip,undefined)
 path('owner',door);path('peer',passenger);assert.ok(boardRoad(w,'owner',v,0,v.revision));assert.ok(boardRoad(w,'peer',v,1,v.revision));const guide=roadGuide(scene,w,v,vaduzCurb);assert.ok(guide?.route.distance>700);let travelled=0,steps=0,completed=false,mid=false
 for(let n=0;n<1500;n++){
  const aim=steerGuide(scene,guideWorld(w,v),guide,v);if(aim.done){completed=true;break}const before={x:v.x,y:v.y};for(let k=0;k<4;k++){w.t++;driveRoad(w,'owner',v,aim.input,undefined,20)}travelled+=distance(before,v);steps+=4
  assert.ok(distance(v,a)<.001&&distance(v,b)<.001,'actual passengers follow same authoritative vehicle');assert.equal(s.market.relation,base)
  if(!mid&&guide.progress>300){mid=true;const loaded=restore(structuredClone(w),w.region,scene);assert.deepEqual(loaded.campaign.convoy.trip,c.trip);assert.equal(loaded.store.market.relation,base);assert.equal(loaded.campaign.convoy.trip.arrival,undefined);const lv=loaded.roadVehicles.find(o=>o.id===v.id);assert.equal(lv.driver,'');recordConvoyDrive(loaded,lv,{x:lv.x-1,y:lv.y,level:0},true);assert.equal(loaded.campaign.convoy.trip,undefined,'no tow or discontinuous false receipt')}
 }
 assert.ok(completed,'native actual driver could not park at real curb '+JSON.stringify({progress:guide.progress,vehicle:[v.x,v.y,v.yaw,v.speed],steps,travelled}));assert.ok(mid&&travelled>700&&c.trip.metres>=travelled-.01);assert.ok(convoyCurb(w,v));assert.ok(v.fuelMl>0);assert.equal(c.trip.crates.length,6);assert.ok(c.rows.every(row=>s.items[row.crate].parent===root.id&&s.items[row.payload].rev===row.payloadRev));assert.equal(c.trip.arrival,undefined)
 assert.ok(leaveRoad(w,'peer'));assert.ok(leaveRoad(w,'owner'));const at=roadCargoRear(v);path('owner',at);assert.match(convoyRead(w,'owner').arrival.offer.reason,/откройте/);assert.equal(inventory('owner',{type:'Search',from:ref(root),option:'0'}),'OK');const offer=()=>roomOptions(w,'owner').find(o=>o.op==='convoy-arrival');assert.ok(offer()&&!offer().reason,offer()?.reason)
 const stale=offer();touch(s,root);assert.match(certifyConvoyArrival(w,'owner',stale.subject),/изменились/);assert.equal(c.trip.arrival,undefined)
 const cancel=offer();assert.ok(useRoom(w,'owner',exactIntentOf(cancel)));assert.ok(workRoom(w,'owner',true));assert.equal(c.trip.arrival,undefined)
 const valid=offer();assert.ok(useRoom(w,'owner',exactIntentOf(valid)));w.t=a.job.until;assert.ok(workRoom(w,'owner',false));assert.ok(c.trip.arrival,'actual physical arrival '+a.notice?.text);assert.equal(c.trip.arrival.crates.length,6);assert.ok(c.trip.arrival.footMetres<=35);assert.equal(s.market.relation,base);assert.equal(offer(),undefined);assert.match(certifyConvoyArrival(w,'owner',valid.subject),/изменились/)
 assert.equal(JSON.stringify(commonState(w)).includes('"convoy"'),false);assert.equal(JSON.stringify(worldFrame(w,'peer')).includes(c.rows[0].payload),false);const prior=restore(structuredClone(w),w.region,scene);assert.deepEqual(prior.campaign.convoy,c);assert.equal(prior.store.market.relation,base)
 const reward=[2,4,6,12,12,12];let shortFoot=0
 for(let i=0;i<6;i++){
  const id=i%2?'peer':'owner',p=w.players[id],row=c.rows[i],box=s.items[row.crate],hands=personal(s,id,'hands');path(id,at);assert.equal(inventory(id,{type:'MoveItem',from:ref(root),to:ref(hands),itemId:box.id,itemRev:box.rev,count:1}),'OK');assert.equal(box.parent,hands.id);assert.equal(s.items[row.payload].rev,row.payloadRev);const leg=convoyRoute(w,p,c.receiver);shortFoot+=metres(leg);path(id,c.receiver);const action=roomOptions(w,id).find(o=>o.op==='convoy-deliver');assert.ok(action&&!action.reason);assert.ok(useRoom(w,id,exactIntentOf(action)));w.t=p.job.until;assert.ok(workRoom(w,id,false));assert.equal(box.parent,convoyReceipt);assert.equal(row.vehicle,true);assert.equal(s.market.relation,base+reward[i]);assert.equal(convoyTotalReward(c),reward[i]);if(i===3){const fake=structuredClone(c);fake.rows[0].vehicle=undefined;assert.equal(convoyTotalReward(fake),7,'three certified plus one manual still only manual levels');fake.rows[4].delivered=w.t;fake.rows[4].vehicle=true;assert.equal(convoyTotalReward(fake),12,'only genuine fourth certified settles maximum, not add12')}
 }
 assert.ok(verify(s));validateConvoy(w);const day=Math.floor(w.t/(tickHour*24))+1;w.t=day*tickHour*24;caravan(w);assert.ok(c.rows.every(r=>r.delivered!==undefined&&r.released===w.t&&s.items[r.payload].parent===market));const saved=restore(structuredClone(w),w.region,scene);assert.deepEqual(saved.campaign.convoy,c);assert.equal(saved.store.market.relation,base+12);assert.ok(verify(saved.store));const bad=structuredClone(w);bad.campaign.convoy.trip.arrival.crates=[c.rows[0].crate];assert.throws(()=>restore(bad,w.region,scene),/V17|G4/);console.log('ROTLINE_CONVOY_DRIVE_FOCUS '+JSON.stringify({vehicle:v.id,slot,spare:spare.id,jack,origin,curb:[v.x,v.y,v.yaw],driveMetres:c.trip.metres,actualSteered:travelled,ticks:steps,graph:c.trip.arrival.roadMetres,foot:c.trip.arrival.footMetres,shortFoot,certified:c.trip.arrival.crates.length,delivered:c.rows.length,trust:12,mixedDifference:true,stale:true,cancel:true,towDenied:true,restart:true,sameIds:true}))
})
