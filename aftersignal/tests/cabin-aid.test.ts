import test from 'node:test'
import assert from 'node:assert/strict'
import {sedanFourFixture} from './sedan-four-fixture.ts'
import {distance} from './road-density-fixture.ts'
import {ward,scene,idle} from './ward.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {boardRoad,driveRoad,switchRoadSeat,leaveRoad,roadDoorPoint} from '../worldgen/road-control.ts'
import {roadSeat,roadSeatCount} from '../worldgen/road-vehicle-state.ts'
import {boardVan,boardPassenger} from '../worldgen/van-control.ts'
import {beltPrompt} from '../worldgen/vehicle-belts.ts'
import {available,startAid,advanceAid,incomingAid,healthView} from '../survival/aid.ts'
import {cabinAidGate} from '../survival/cabin-aid.ts'
import {wound} from '../survival/trauma.ts'
import {grant,owned} from '../inventory/actors.ts'
import {definition} from '../inventory/catalog.ts'
import {verify} from '../inventory/ledger.ts'
import {commonState} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {tick,clear,visible,type World,type Input} from '../sim.ts'
import {disconnect} from '../survival/lifecycle.ts'

function supplies(w:World,id:string){
 const s=w.store!;if(!owned(s,id,'med_01').length)grant(w,id,'med_01')
 const v=owned(s,id,'med_01')[0];assert.ok(v);return v
}
const select=(w:World,id:string,patient:string,zone=3)=>{const a=available(w,id,patient,zone).find(o=>o.item&&w.store!.items[o.item]?.definitionId==='med_01');assert.ok(a&&!a.reason,a?.reason);return a}
function begin(w:World,id:string,patient:string){const a=select(w,id,patient);assert.ok(startAid(w,id,patient,3,a.key));assert.ok(w.players[id].vital.job?.cabin);return a}

test('actual road seats: adjacent stopped passenger uses finite dressing, private refusal, movement on completion tick/seat/belt/wound/disconnect fences, exact recovery',()=>{
 const {world:w,v,scene,route}=sedanFourFixture(['p','q','r','s']),s=w.store!,patient='p',helper='r',observer='q',[p,h]=[w.players[patient],w.players[helper]]
 const dressing=supplies(w,helper),count=dressing.count,units=()=>s.items[dressing.id]?.count??0
 for(const [i,id] of ['p','q','r'].entries())assert.ok(boardRoad(w,id,v,i,v.revision))
 wound(w,patient,3,7,'cut');const initialLoss=p.body[3].loss;assert.equal(initialLoss,.18)
 assert.ok('cabin' in cabinAidGate(w,helper,patient)!);assert.match(available(w,patient,helper,3)[0].reason!,/Водитель/);assert.ok(!available(w,'s',patient,3).some(o=>!o.reason))
 assert.ok(available(w,helper,patient,3).every(o=>!o.item||['dress','compress','patch','wipe'].includes(definition(s.items[o.item].definitionId).action)))
 const first=begin(w,helper,patient);assert.equal(first.item,dressing.id);assert.equal(incomingAid(w,patient).length,1);assert.equal(healthView(w,observer,patient).incoming.length,0);assert.ok(!JSON.stringify(incomingAid(w,patient)).includes(dressing.id))
 const publicJob=commonState(w).players[helper].vital.job;assert.ok(publicJob&&!Object.hasOwn(publicJob,'cabin')&&!Object.hasOwn(publicJob,'who')&&!Object.hasOwn(publicJob,'item'))
 const refusal=incomingAid(w,patient)[0];assert.ok(!startAid(w,observer,observer,3,refusal.key));assert.ok(startAid(w,patient,patient,3,refusal.key));assert.equal(units(),count);assert.equal(p.body[3].loss,initialLoss);assert.ok(!h.vital.job)
 // Deliberately process helper BEFORE driver on the exact completion tick.
 // Cabin job must wait for all actual vehicle motion before consuming.
 begin(w,helper,patient);w.t=h.vital.job!.until-1;const before={...v}
 const inputs=new Map<string,Input>([[helper,{...idle}],[patient,{...idle,...route}],[observer,{...idle}]])
 tick(w,inputs);assert.ok(distance(v,before)>0&&Math.abs(v.speed)>.05);assert.ok(!h.vital.job);assert.equal(units(),count);assert.equal(p.body[3].loss,initialLoss);assert.match(available(w,helper,patient,3)[0].reason!,/остановки/)
 for(let i=0;i<60&&v.speed!==0;i++)driveRoad(w,patient,v,{x:0,y:0,resist:true},undefined,20);assert.equal(v.speed,0)
 begin(w,helper,patient);const unchanged=select(w,helper,patient).key;assert.ok(beltPrompt(w,patient)!.run());advanceAid(w,helper,false);assert.ok(!h.vital.job);assert.equal(units(),count)
 // A continuing actual wound is not a new hit. Eight real ticks of blood
 // loss permit fastening; new trauma still interrupts the reverse action.
 const still=new Map<string,Input>([[helper,{...idle}],[patient,{...idle}],[observer,{...idle}]]),beltHp=p.hp
 for(let i=0;i<8;i++)tick(w,still)
 const knownBleed=beltHp-p.hp;assert.ok(knownBleed>0&&p.vehicleBelt?.seat===0&&!p.vehicleBeltWork)
 assert.match(available(w,helper,patient,3)[0].reason!,/отстегнуть/);assert.ok(!startAid(w,helper,patient,3,unchanged))
 assert.ok(beltPrompt(w,patient)!.run());wound(w,patient,6,1,'bruise');tick(w,still);assert.ok(p.vehicleBelt&&!p.vehicleBeltWork)
 assert.ok(beltPrompt(w,patient)!.run());for(let i=0;i<8;i++)tick(w,still);assert.ok(!p.vehicleBelt&&!p.vehicleBeltWork)
 begin(w,helper,patient);assert.ok(switchRoadSeat(w,patient,v,0,3,v.revision));advanceAid(w,helper,false);assert.ok(!h.vital.job);assert.equal(units(),count);assert.ok(switchRoadSeat(w,patient,v,3,0,v.revision))
 begin(w,helper,patient);wound(w,patient,6,1,'bruise');advanceAid(w,helper,false);assert.ok(!h.vital.job);assert.equal(units(),count)
 begin(w,helper,patient);const resumed=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(resumed.players[helper].vital.job,undefined);assert.equal(resumed.store!.items[dressing.id].count,count)
 // No free HP; one original finite item consumed only when actual job completes.
 const hp=p.hp;w.t=h.vital.job!.until;advanceAid(w,helper,false);assert.ok(!h.vital.job);assert.equal(p.body[3].loss,0);assert.equal(p.body[3].bandaged,true);assert.equal(p.hp,hp);assert.equal(units(),count-1)
 const completedLoss=p.body[3].loss,actualMotion=distance(v,before);const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(restored.players[patient].body[3].bandaged,true);assert.equal(restored.store!.items[dressing.id]?.count??0,count-1);assert.ok(verify(restored.store!))
 // Disconnect cancellation and cross-row reach with a real multirow bus.
 wound(w,patient,3,4,'cut');supplies(w,helper);const next=begin(w,helper,patient);disconnect(w,patient);w.players[patient].online=false;advanceAid(w,helper,false);assert.ok(!h.vital.job);assert.ok(s.items[next.item!])
 const bus=w.roadVehicles!.find(a=>a.kind==='minibus')!;assert.equal(roadSeatCount(bus),8);assert.ok(leaveRoad(w,helper,true));assert.ok(leaveRoad(w,observer,true))
 for(const id of [helper,observer]){Object.assign(w.players[id],roadDoorPoint(bus,2));assert.ok(clear(w,w.players[id])&&visible(w,w.players[id],bus,false))}
 assert.ok(boardRoad(w,helper,bus,2,bus.revision));assert.ok(boardRoad(w,observer,bus,3,bus.revision));assert.ok(switchRoadSeat(w,observer,bus,3,7,bus.revision));assert.match(available(w,helper,observer,3)[0].reason!,/слишком далеко/)
 console.log('ROTLINE_REAL_CABIN_AID '+JSON.stringify({vehicle:v.id,helperSeat:2,patientSeat:0,loss:[initialLoss,completedLoss],refusalNoDebit:true,exactCompletionTickMotion:actualMotion,beltSeatNewWoundDisconnect:true,ongoingBeltBleed:knownBleed,newBeltWoundInterrupted:true,farBusDenied:true,unitsConsumed:1,privateIncoming:true,restartDressing:true,noHpGrant:true}))
})

test('actual original van: passenger beside driver can dress, rear diagonal and driver helper denied; same physical item and no magic HP',()=>{
 const {w,s}=ward(3);w.fixed=true;s.items[s.equipment.auto_01].charge=80;const f=brakeFixture(w,scene,'p');s.van.fuel=5000
 const dressing=supplies(w,'q'),count=dressing.count;Object.assign(w.players.q,f.at(.72,-1.55));Object.assign(w.players.r,f.at(-1.15,1.55))
 assert.ok(boardVan(w,'p'));assert.ok(boardPassenger(w,'q'));assert.ok(boardPassenger(w,'r'));wound(w,'p',3,5,'cut')
 assert.match(available(w,'r','p',3)[0].reason!,/слишком далеко/);assert.match(available(w,'p','q',3)[0].reason!,/Водитель/)
 const a=begin(w,'q','p');assert.equal(a.item,dressing.id);const hp=w.players.p.hp;w.t=w.players.q.vital.job!.until;advanceAid(w,'q',false)
 assert.equal(w.players.p.body[3].loss,0);assert.equal(w.players.p.body[3].bandaged,true);assert.equal(w.players.p.hp,hp);assert.equal(s.items[dressing.id]?.count??0,count-1);assert.ok(verify(s))
 console.log('ROTLINE_REAL_VAN_CABIN_AID '+JSON.stringify({helperSeat:1,patientSeat:0,lossStopped:true,diagonalAndDriverDenied:true,consumed:1,noHpGrant:true}))
})
