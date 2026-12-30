import assert from 'node:assert/strict'
import test from 'node:test'
import {call,chooseForm,pace,type Form} from '../infected/forms.ts'
import {action,tick,type Mob} from '../sim.ts'
import {ward} from './ward.ts'

test('Состояния тела · воспроизводимые пропорции и скорости',()=>{
 const counts:Record<Form,number>={ordinary:0,fresh:0,limping:0,heavy:0,crawling:0,caller:0}
 for(let i=0;i<20000;i++)counts[chooseForm('fixed','body-'+i)]++
 for(const [form,share] of Object.entries({ordinary:.56,fresh:.14,limping:.12,heavy:.08,crawling:.06,caller:.04}))
  assert.ok(Math.abs(counts[form as Form]/20000-share)<.012,form)
 const {w}=ward(0)
 for(const [form,speed] of Object.entries({ordinary:1.35,limping:.85,heavy:1.05,crawling:.65,caller:1.2}))
  assert.equal(pace(w,{x:0,y:0,hp:100,cool:0,form:form as Form},false),speed)
 const fresh:Mob={x:0,y:0,hp:100,cool:0,form:'fresh'}
 w.t=10;assert.equal(pace(w,fresh,true),2.7)
 w.t=69;assert.equal(pace(w,fresh,true),2.7)
 w.t=70;assert.equal(pace(w,fresh,true),1.35)
 w.t=169;assert.equal(pace(w,fresh,true),1.35)
 w.t=170;assert.equal(pace(w,fresh,true),2.7)
})

test('Зовущий · вдох, однократный крик и слышимое оповещение другого заражённого',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const caller:Mob={x:925,y:910,hp:100,cool:0,form:'caller'}
 const listener:Mob={x:920,y:910,hp:100,cool:0,form:'ordinary',sight:{yaw:Math.PI,progress:{}}}
 w.mobs=[caller,listener]
 const observed=new Map<number,{type:string,t:number}>()
 let selfCall=false,heardCall=false
 for(let i=0;i<100;i++){
  tick(w,inputs)
  for(const event of w.events)if(event.type==='breath'||event.type==='call'){
   observed.set(event.seq,event)
   if(event.type==='call'&&caller.heard?.seq===event.seq)selfCall=true
   if(event.type==='call'&&listener.heard?.seq===event.seq)heardCall=true
  }
 }
 const cues=[...observed.values()]
 assert.deepEqual(cues.map(e=>e.type),['breath','call'])
 assert.equal(cues[1].t-cues[0].t,20)
 assert.ok(listener.heard)
 assert.ok(listener.heard!.seq>0)
 assert.equal(selfCall,false)
 assert.equal(heardCall,true)
})

test('Тяжёлый · одиночный толчок слабо смещает и не отменяет замах',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:929.3,y:910,hp:100,cool:0,form:'heavy',strike:{start:w.t,target:'p',x:1,y:0,hit:false}}
 w.mobs=[z]
 action(w,'p','Space',{x:-1,y:0})
 for(let i=0;i<4;i++)tick(w,inputs)
 assert.ok(z.x<929.3&&z.x>928.95)
 assert.ok(z.strike)
})

test('Зовущий · между криками проходит 18 секунд',()=>{
 const {w}=ward(0)
 const z:Mob={x:925,y:910,hp:100,cool:0,form:'caller'}
 w.t=1;call(w,z,true)
 w.t=21;call(w,z,false)
 const first=w.events.find(e=>e.type==='call')!
 w.t=360;call(w,z,true)
 assert.equal(z.callAt,undefined)
 w.t=361;call(w,z,true)
 w.t=381;call(w,z,false)
 const shouts=w.events.filter(e=>e.type==='call')
 assert.equal(shouts.length,2)
 assert.equal(shouts[1].t-first.t,360)
})

test('Ползущий · контакт поражает ноги',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:929.3,y:910,hp:100,cool:0,form:'crawling',strike:{start:w.t,target:'p',x:1,y:0,hit:false}}
 w.mobs=[z]
 for(let i=0;i<12;i++)tick(w,inputs)
 assert.equal(p.body.slice(0,6).some(part=>part.trauma>0),false)
 assert.ok(p.body.slice(6).some(part=>part.trauma>0))
})
