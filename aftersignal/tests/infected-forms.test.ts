import assert from 'node:assert/strict'
import test from 'node:test'
import {call,chooseForm,pace,takeRushWindup,finishRushMotion,type Form} from '../infected/forms.ts'
import {action,tick,move,clear,type Mob} from '../sim.ts'
import {ward,scene} from './ward.ts'
import {commonState} from '../inventory/public.ts'
import {populate} from '../infected/origin.ts'
import {restore} from '../persistence.ts'
import {axis,leftNormal,lerp,offset} from '../worldgen/shape.ts'
import {planAt} from '../worldgen/scene.ts'

test('Состояния тела · воспроизводимые пропорции и скорости',()=>{
 const counts:Record<Form,number>={ordinary:0,fresh:0,limping:0,heavy:0,crawling:0,caller:0}
 for(let i=0;i<20000;i++)counts[chooseForm('fixed','body-'+i)]++
 for(const [form,share] of Object.entries({ordinary:.56,fresh:.14,limping:.12,heavy:.08,crawling:.06,caller:.04}))
  assert.ok(Math.abs(counts[form as Form]/20000-share)<.012,form)
 const {w}=ward(0)
 for(const [form,speed] of Object.entries({ordinary:1.35,limping:.85,heavy:1.05,crawling:.65,caller:1.2}))
  assert.equal(pace(w,{x:0,y:0,hp:100,cool:0,form:form as Form},false),speed)
 const fresh:Mob={x:0,y:0,hp:100,cool:0,form:'fresh'}
 for(let t=10;t<20;t++){w.t=t;assert.equal(pace(w,fresh,true),1.35);assert.equal(fresh.rushWindupUntil,20);assert.equal(fresh.rushWindupTick,t);assert.equal(fresh.rushUntil,undefined)}
 for(let t=20;t<80;t++){w.t=t;assert.equal(pace(w,fresh,true),2.7);assert.equal(fresh.rushUntil,80);assert.equal(fresh.rushReady,180);assert.equal(fresh.rushWindupUntil,undefined)}
 for(let t=80;t<180;t++){w.t=t;assert.equal(pace(w,fresh,true),1.35);assert.equal(fresh.rushWindupUntil,undefined)}
 for(let t=180;t<190;t++){w.t=t;assert.equal(pace(w,fresh,true),1.35);assert.equal(fresh.rushWindupUntil,190)}
 w.t=190;assert.equal(pace(w,fresh,true),2.7);assert.equal(fresh.rushUntil,250);assert.equal(fresh.rushReady,350)
})

test('Свежий · actual consecutive chase warning cancels on loss, stagger and public receipt is current/private tick hidden',()=>{
 const {w,p,inputs}=ward(1);Object.assign(p,{x:930,y:910,online:true})
 const z:Mob={x:925,y:910,hp:100,cool:0,form:'fresh',sight:{yaw:0,progress:{p:1}}};w.mobs=[z]
 let previous={x:z.x,y:z.y};for(let i=0;i<5;i++){
  tick(w,inputs);const v=commonState(w).mobs[0]
  assert.ok(Math.hypot(z.x-previous.x,z.y-previous.y)>.001);assert.equal(z.rushWindupTick,w.t);assert.equal('rushWindupUntil' in v?v.rushWindupUntil:undefined,z.rushWindupUntil);assert.ok(!('rushWindupTick' in v));assert.equal(z.rushUntil,undefined)
  previous={x:z.x,y:z.y}
 }
 const first=z.rushWindupUntil;assert.ok(first)
 p.online=false;tick(w,inputs);assert.equal(z.rushWindupUntil,undefined);assert.equal(z.rushWindupTick,undefined);assert.equal(z.rushUntil,undefined);assert.ok(!('rushWindupUntil' in commonState(w).mobs[0]))
 p.online=true
 for(let i=0;i<40&&z.rushWindupUntil===undefined;i++)tick(w,inputs)
 assert.equal(z.rushWindupUntil,w.t+10);assert.notEqual(z.rushWindupUntil,first)
 z.stagger=w.t+20;tick(w,inputs);assert.equal(z.rushWindupUntil,undefined);assert.equal(z.rushWindupTick,undefined);assert.equal(z.rushUntil,undefined)
})

test('Свежий · existing actual wall denies motion, warning and just-attempted burst cancel without altering an old rush',()=>{
 const {w}=ward(0)
 let chosen:{at:{x:number,y:number,level:number},d:{x:number,y:number}}|undefined
 find:for(const plan of scene.map.plans.filter(p=>p.level===0))for(const wall of plan.walls){
  if(wall.kind!=='wall'||Math.hypot(wall.a.x-wall.b.x,wall.a.y-wall.b.y)<2||Math.abs(wall.a.x-wall.b.x)>.00001&&Math.abs(wall.a.y-wall.b.y)>.00001)continue
  const n=leftNormal(axis(wall.a,wall.b)),mid=lerp(wall.a,wall.b,.5)
  for(const sign of [-1,1]){
   const at={...offset(mid,n,.43*sign),level:0},d={x:-n.x*sign,y:-n.y*sign}
   if(planAt(scene,at)||!clear(w,at))continue
   const probe={...at};move(w,probe,d,1.35)
   if(Math.hypot(probe.x-at.x,probe.y-at.y)<=.001){chosen={at,d};break find}
  }
 }
 assert.ok(chosen,'actual native wall and zero movement from legal outside position')
 const z:Mob={...chosen.at,hp:100,cool:0,form:'fresh'}
 w.t=100;assert.equal(pace(w,z,true),1.35);assert.equal(z.rushWindupUntil,110)
 move(w,z,chosen.d,1.35);let moved=Math.hypot(z.x-chosen.at.x,z.y-chosen.at.y);assert.ok(moved<=.001);finishRushMotion(w,z,moved)
 assert.equal(z.rushWindupUntil,undefined);assert.equal(z.rushWindupTick,undefined)
 w.t=110;z.rushWindupUntil=110;z.rushWindupTick=109;const receipt=takeRushWindup(w,z)
 assert.equal(receipt,110);const old={until:z.rushUntil,ready:z.rushReady};assert.equal(pace(w,z,true,receipt),2.7)
 move(w,z,chosen.d,2.7);moved=Math.hypot(z.x-chosen.at.x,z.y-chosen.at.y);assert.ok(moved<=.001);finishRushMotion(w,z,moved,old)
 assert.equal(z.rushUntil,undefined);assert.equal(z.rushReady,undefined)
 console.log('ROTLINE_REAL_FRESH_BLOCKED '+JSON.stringify({wall:chosen.at,moved,warningCancelled:true,firstBurstCancelled:true}))
})

test('Свежий · old active saved timers exact, current pending warning optional across restart, stale gap must restart ten ticks',()=>{
 const {w}=ward(0);w.t=100
 const z:Mob={x:925,y:910,hp:100,cool:0,form:'fresh',rushUntil:125,rushReady:225};populate(w,z,'resident');z.form='fresh';w.mobs=[z]
 const old=restore(JSON.parse(JSON.stringify(w)),w.region,scene),body=old.mobs.find(m=>m.uid===z.uid)!
 assert.ok(body);assert.equal(body.rushUntil,125);assert.equal(body.rushReady,225)
 assert.equal(pace(old,body,false),2.7);finishRushMotion(old,body,0);assert.equal(body.rushUntil,125);assert.equal(body.rushReady,225)
 old.t=225;assert.equal(pace(old,body,true),1.35);assert.equal(body.rushWindupUntil,235)
 const saved=restore(JSON.parse(JSON.stringify(old)),old.region,scene),fresh=saved.mobs.find(m=>m.uid===body.uid)!
 assert.equal(fresh.rushWindupUntil,235);assert.equal(fresh.rushWindupTick,225)
 saved.t=226;const previous=takeRushWindup(saved,fresh);assert.equal(previous,235);assert.equal(pace(saved,fresh,true,previous),1.35);assert.equal(fresh.rushWindupUntil,235)
 saved.t=228;assert.equal(pace(saved,fresh,true),1.35);assert.equal(fresh.rushWindupUntil,238,'missed eligibility tick resets full warning')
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
