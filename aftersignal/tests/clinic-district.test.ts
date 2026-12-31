import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene,idle} from './ward.ts'
import {clinicFixture} from './clinic-fixture.ts'
import {clinicKey,clinicStock,clinicReady,nearClinic} from '../community/clinic.ts'
import {roomOptions,useRoom,exactIntentOf,workRoom} from '../interiors/actions.ts'
import {available,startAid,advanceAid} from '../survival/aid.ts'
import {serviceNames,mission,updateCampaign} from '../campaign.ts'
import {children,rootOf,verify} from '../inventory/ledger.ts'
import {grant} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import {caseSpot} from '../sim.ts'
import {change,floorAt} from '../worldgen/scene.ts'

test('Green Lamp: real clinic detour, two independent deliveries, one opening, finite use, restock and restart',()=>{
 const {w,s,p,q}=ward(),{clinic,water,dressing}=clinicFixture(w,['p','q'])
 assert.ok(nearClinic(w,'p')&&nearClinic(w,'q'))
 assert.equal(w.campaign.aid,false)
 assert.match(mission(w,'p').text,/Лампа/)
 assert.match(available(w,'p').find(x=>x.op==='clinic')!.reason!,/не готова/)
 assert.equal(children(s,s.roots[clinicStock]).length,0)
 const begin=(id:string,op:string,world=w)=>{
  const o=roomOptions(world,id).find(x=>x.op===op)!
  assert.ok(o,op);assert.ok(!o.reason,o.reason);assert.ok(useRoom(world,id,exactIntentOf(o)))
  return o
 }
 const waterJob=begin('p','clinic-water'),dressJob=begin('q','clinic-dressing')
 assert.notEqual(waterJob.subject,dressJob.subject)
 w.t+=Math.ceil(Math.max(waterJob.seconds,dressJob.seconds)*20)
 workRoom(w,'p',false);workRoom(w,'q',false)
 assert.equal(clinic.water,1);assert.equal(clinic.dressing,1)
 assert.equal(rootOf(s,s.items[water.id]).id,clinicStock)
 assert.equal(rootOf(s,s.items[dressing.id]).id,clinicStock)
 assert.ok(!p.bag.drink_01&&!q.bag.med_01)
 assert.equal(w.campaign.aid,false,'delivery alone does not open the service')
 const a=begin('p','clinic-open'),b=begin('q','clinic-open')
 assert.equal(a.subject,clinicKey);assert.equal(a.rev,b.rev)
 w.t+=Math.ceil(a.seconds*20)
 workRoom(w,'p',false);workRoom(w,'q',false)
 assert.ok(w.campaign.aid&&clinicReady(w));assert.match(q.notice!.text,/изменился/)
 assert.ok(serviceNames(w).includes('Помощь'))
 assert.ok(!mission(w,'p').text.includes('Лампа'))
 const health=(id:string,world=w)=>{
  const op=available(world,id).find(x=>x.op==='clinic')!
  assert.ok(op&&!op.reason,op?.reason)
  assert.ok(startAid(world,id,id,1,op.key))
 }
 health('p');health('q')
 w.t+=120;advanceAid(w,'p',false);advanceAid(w,'q',false)
 assert.equal(p.vital.syndrome,undefined);assert.ok(q.vital.syndrome)
 assert.equal(clinic.served,1);assert.equal(clinic.water,0);assert.equal(clinic.dressing,0)
 assert.equal(s.items[water.id],undefined);assert.equal(s.items[dressing.id],undefined)
 assert.ok(!clinicReady(w)&&!serviceNames(w).includes('Помощь'))
 updateCampaign(w)
 assert.equal(w.campaign.uptime,0)
 assert.match(mission(w,'q').text,/Лампа/)
 const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 restored.players.p.online=true;restored.players.q.online=true
 assert.equal(restored.campaign.clinic!.served,1)
 assert.deepEqual(restored.campaign.clinic!.where,clinic.where)
 assert.equal(restored.store!.items[water.id],undefined)
 const extra=grant(restored,'p','med_01')
 const water2=begin('q','clinic-water',restored),dress2=begin('p','clinic-dressing',restored)
 restored.t+=Math.ceil(Math.max(water2.seconds,dress2.seconds)*20)
 workRoom(restored,'q',false);workRoom(restored,'p',false)
 assert.ok(clinicReady(restored),'replenishment restores the same service, without reopening')
 assert.equal(rootOf(restored.store!,restored.store!.items[extra.id]).id,clinicStock)
 assert.ok(restored.campaign.clinic!.history.length<=5)
 health('q',restored);restored.t+=120;advanceAid(restored,'q',false)
 assert.equal(restored.players.q.vital.syndrome,undefined)
 assert.equal(restored.campaign.clinic!.served,2)
 assert.equal(restored.store!.items[extra.id],undefined)
 assert.ok(verify(restored.store!))
})

test('Green Lamp keeps an existing completed aid branch, unspoiled route and relocates if the real cot is lost',()=>{
 const {w}=ward()
 w.sent=true;w.spoiled=true;w.campaign.aid=true
 updateCampaign(w)
 assert.equal(w.campaign.clinic,undefined)
 assert.ok(serviceNames(w).includes('Помощь'))
 const {w:unspoiled}=ward()
 unspoiled.sent=true
 updateCampaign(unspoiled)
 assert.equal(unspoiled.campaign.clinic,undefined)
 assert.ok(serviceNames(unspoiled).includes('Помощь'))
 const {w:damaged,s}=ward()
 const {clinic,water}=clinicFixture(damaged,['p','q'])
 const o=roomOptions(damaged,'p').find(x=>x.op==='clinic-water')!
 assert.ok(useRoom(damaged,'p',exactIntentOf(o)))
 damaged.t+=Math.ceil(o.seconds*20);workRoom(damaged,'p',false)
 const previous=clinic.cot
 change(damaged,previous,{broken:true})
 updateCampaign(damaged)
 assert.notEqual(clinic.cot,previous)
 assert.deepEqual(s.roots[clinicStock].where,clinic.where)
 assert.equal(rootOf(s,s.items[water.id]).id,clinicStock)
 assert.equal(clinic.water,1);assert.ok(verify(s))
 for(const bed of floorAt(damaged,{...caseSpot(damaged),level:0})!.fixtures)if(bed.kind==='cot')change(damaged,bed.id,{broken:true})
 updateCampaign(damaged)
 assert.ok(clinic.field&&clinic.cot==='','all cots lost, real accessible alternative')
 assert.equal(rootOf(s,s.items[water.id]).id,clinicStock)
 assert.equal(clinic.water,1);assert.ok(verify(s))
})
