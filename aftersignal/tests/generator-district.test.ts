import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene,idle} from './ward.ts'
import {generatorFixture} from './generator-fixture.ts'
import {applyItem} from '../inventory/use.ts'
import {generatorPublic} from '../inventory/generator-state.ts'
import {roomOptions,useRoom,exactIntentOf,workRoom} from '../interiors/actions.ts'
import {verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {tick,loadWatts} from '../sim.ts'
import {advanceGenerator} from '../inventory/generator.ts'
import {rootOf} from '../inventory/ledger.ts'
import type {Thing} from '../inventory/model.ts'

test('Actual district: two players install physical generator, one tank, timed switch, stored power and fuel, maintenance and restart',()=>{
 const {w,s,p,q,inputs}=ward(),{machine,bucket,battery,grease,where}=generatorFixture(w,['p','q'])
 const use=(id:string,v:Thing)=>applyItem(w,id,v,undefined,{v:1,type:'UseItem',commandId:'generator-'+v.id,inputSeq:1,from:{id:v.parent,rev:1}}).code
 assert.equal(use('p',machine),'')
 const info=generatorPublic(w)!
 assert.ok(info&&!info.running);assert.deepEqual(info.where,where)
 assert.equal(machine.parent,'home/power')
 assert.equal(s.equipment.power_15,machine.id)
 assert.equal(s.base.heat,0,'installation is not a fake heat bonus')
 assert.match(roomOptions(w,'p').find(x=>x.op==='generator-start')!.reason!,/дизель/)
 assert.equal(use('q',bucket),'')
 assert.equal(s.van.diesel,1000);assert.equal(bucket.fluid!.ml,1000)
 function start(id:string,op:string){
  const option=roomOptions(w,id).find(x=>x.op===op)!
  assert.ok(option,op);assert.ok(!option.reason,option.reason)
  assert.ok(useRoom(w,id,exactIntentOf(option)))
  return option
 }
 // Two valid simultaneous switch requests refer to one exact revision.
 const one=start('p','generator-start'),two=start('q','generator-start')
 assert.equal(one.rev,two.rev)
 w.t+=Math.ceil(one.seconds*20)
 workRoom(w,'p',false);workRoom(w,'q',false)
 assert.ok(generatorPublic(w)!.running)
 assert.equal(q.job,undefined);assert.match(q.notice!.text,/изменился/)
 assert.match(use('q',bucket),/остановите/);assert.equal(bucket.fluid!.ml,1000)
 const before=w.charge,oil=s.van.diesel
 for(let i=0;i<300;i++)tick(w,inputs)
 assert.ok(w.charge>before&&s.van.diesel<oil)
 const used=s.van.diesel
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 saved.players.p.online=true;saved.players.q.online=true
 assert.equal(saved.store!.equipment.power_15,machine.id);assert.equal(saved.store!.items[machine.id].active,true)
 assert.equal(saved.store!.van.diesel,used);assert.ok(generatorPublic(saved)!.running)
 assert.ok(verify(saved.store!))
 const on=saved.charge
 for(let i=0;i<30;i++)tick(saved,new Map([['p',idle],['q',idle]]))
 assert.ok(saved.charge>on)
 const stop=roomOptions(saved,'p').find(x=>x.op==='generator-stop')!
 assert.ok(useRoom(saved,'p',exactIntentOf(stop)))
 saved.t+=Math.ceil(stop.seconds*20);workRoom(saved,'p',false)
 assert.equal(generatorPublic(saved)!.running,false)
 const amount=saved.store!.van.diesel,power=saved.charge
 tick(saved,new Map([['p',idle],['q',idle]]))
 assert.equal(saved.store!.van.diesel,amount);assert.ok(saved.charge<power)
 const service=roomOptions(saved,'q').find(x=>x.op==='generator-service')!
 assert.ok(!service.reason,service.reason)
 const condition=saved.store!.items[machine.id].durability,greaseCount=saved.store!.items[grease.id].count
 assert.ok(useRoom(saved,'q',exactIntentOf(service)))
 saved.t+=Math.ceil(service.seconds*20);workRoom(saved,'q',false)
 assert.ok(saved.store!.items[machine.id].durability>condition)
 assert.equal(saved.store!.items[grease.id]?.count??0,greaseCount-1)
 assert.equal(saved.store!.equipment.power_05,battery.id)
 assert.ok(verify(saved.store!))
 const again=roomOptions(saved,'p').find(x=>x.op==='generator-start')!
 assert.ok(useRoom(saved,'p',exactIntentOf(again)))
 saved.t+=Math.ceil(again.seconds*20);workRoom(saved,'p',false)
 for(let t=0;t<15000&&generatorPublic(saved)?.running;t++){saved.t++;advanceGenerator(saved,loadWatts(saved))}
 assert.equal(saved.store!.van.diesel,0);assert.equal(generatorPublic(saved)!.running,false)
 const take=roomOptions(saved,'p').find(x=>x.op==='generator-remove')!
 assert.ok(!take.reason,take.reason);assert.ok(useRoom(saved,'p',exactIntentOf(take)))
 saved.t+=Math.ceil(take.seconds*20);workRoom(saved,'p',false)
 assert.equal(saved.store!.equipment.power_15,undefined);assert.equal(generatorPublic(saved),undefined)
 assert.equal(rootOf(saved.store!,saved.store!.items[machine.id]).kind,'ground')
 assert.ok(verify(saved.store!))
})
