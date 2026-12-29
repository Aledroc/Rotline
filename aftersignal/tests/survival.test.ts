import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene,begin} from './ward.ts'
import {day,hour} from '../characters/growth.ts'
import {metabolism,waterSupply,canSprint,panic} from '../survival/conditions.ts'
import {body,parseRules} from '../survival/model.ts'
import {bleed,wound,lossRate,localHit,clean,dress,protection} from '../survival/trauma.ts'
import {available,healthView} from '../survival/aid.ts'
import {grant,owned,carrying,onFoot} from '../inventory/actors.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {beginInventory,ref} from '../inventory/commands.ts'
import {supplyCharge} from '../inventory/loadout.ts'
import {nourishment} from '../inventory/care.ts'
import {worldFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {dist} from '../sim.ts'

const near=(x:number,y:number,d=.0001)=>assert.ok(Math.abs(x-y)<d,`${x} вместо ${y}`)
test('Суточный баланс · жажда, сон, усталость, два дня на четверых и расход в жару',()=>{
 const {w,s,p,run}=ward(4)
 run(hour)
 near(p.water,97);near(p.food,98);near(p.alertness,96)
 assert.deepEqual(p.vital.drain,[75])
 const supply=waterSupply(w)
 assert.equal(supply.perHour,300);assert.equal(supply.party,4)
 assert.equal(supply.perHour*48,14400)
 Object.assign(p,onFoot(w.sites[0]))
 assert.deepEqual(healthView(w,'p').water,waterSupply(w))
 w.settlement.day={tempC:31,rain:0}
 for(let i=0;i<hour;i++){w.t++;metabolism(w,'p',true,true)}
 near(p.water,97-3*1.3*1.4)
 assert.deepEqual(p.vital.drain,[75,136.5])
 assert.equal(p.energy,0);assert.ok(p.winded)
 const drink=carrying(s,'p','drink_01'),ml=drink.fluid!.ml
 const before=p.water
 assert.equal(nourishment(w,'p',drink),'')
 near(p.water,before+4);assert.equal(drink.fluid!.ml,ml-100)
 p.alertness=0;p.wake=w.t+hour;p.water=0;p.energy=0;p.rest=0
 const hp=p.hp
 for(let i=0;i<hour;i++){w.t++;metabolism(w,'p',false,false)}
 near(p.alertness,11);near(p.hp,hp-4)
 assert.equal(canSprint(p,w.t),true)
 p.alertness=8
 assert.equal(canSprint(p,w.t),true);assert.equal(canSprint(p,w.t+32),false)
 assert.equal(canSprint(p,w.t+112),true)
})
test('Силы · 1 с паузы, восстановление в покое и на ходу, паника, совместный ужин',()=>{
 const {w,s,p,q}=ward()
 p.energy=80
 for(let i=0;i<20;i++){w.t++;metabolism(w,'p',true,true)}
 near(p.energy,69)
 for(let i=0;i<20;i++){w.t++;metabolism(w,'p',false,false)}
 near(p.energy,69)
 for(let i=0;i<20;i++){w.t++;metabolism(w,'p',false,false)}
 near(p.energy,78)
 p.water=20
 for(let i=0;i<20;i++){w.t++;metabolism(w,'p',true,false)}
 near(p.energy,80.1)
 panic(p,15,w.t)
 for(let i=0;i<39;i++){w.t++;metabolism(w,'p',false,false)}
 near(p.panic!,12)
 for(let i=0;i<2;i++)for(const id of ['p','q']){
  const diner=w.players[id],meal=i?grant(w,id,'pantry_07'):carrying(s,id,'pantry_07')
  diner.food=40;meal.cooked=true;meal.born=w.t
  assert.equal(nourishment(w,id,meal),'')
  assert.ok(diner.food>=52&&diner.food<=68)
 }
 assert.equal(p.morale,64);assert.equal(q.morale,64)
})
test('Дождь, ткань, крыша, тепло · сухая масса неизменна, мокрая ткань тяжелее',()=>{
 const {w,p,q,s,run}=ward()
 w.settlement.day={rain:1,tempC:3}
 Object.assign(p,onFoot(w.sites[0].outside!));Object.assign(q,onFoot(p))
 grant(w,'q','wear_06')
 assert.equal(q.clothing.coat,'wear_06')
 const mass=p.carry.massG
 run(hour)
 near(p.vital.wet,12);near(q.vital.wet,4.2)
 assert.ok(p.carry.massG>mass)
 near(carrying(s,'p','wear_02').wet,12)
 Object.assign(p,onFoot(w.sites[0]));run(hour)
 near(p.vital.wet,4)
 p.heatUntil=w.t+hour+1;run(hour)
 near(p.vital.wet,0)
 assert.equal(p.carry.massG,mass)
 assert.equal(p.vital.cold,0)
})
test('Глава 08 · проверка брони по зоне и прочности, без двойного вычета травмы',()=>{
 near(localHit(30,[{protection:.5,durability:.8}],.25),21)
 near(localHit(30,[{protection:1,durability:1},{protection:.8,durability:1}],0),6)
 near(localHit(30,[{protection:.5,durability:1},{protection:.25,durability:1}],0),11.25)
 const {w,p}=ward(1)
 const helmet=grant(w,'p','guard_01')
 helmet.durability=80
 assert.ok(protection(w,'p',0).some(a=>a.item===helmet))
 assert.ok(!protection(w,'p',1).some(a=>a.item===helmet))
 const local=wound(w,'p',0,30,'bruise',.25)
 near(local,22.8);near(p.hp,100-1.5*local)
 near(p.body[0].trauma,local)
 const after=helmet.durability
 assert.ok(after<80)
 wound(w,'p',2,5,'bruise')
 assert.equal(helmet.durability,after)
 near(p.hp,100-1.5*local-5*.7)
 near(p.body[2].function,95)
})
test('Кровопотеря · ссадина 40 с, след разреза, глубокая рана, удержание и помощь бинтом или набором',()=>{
 const {w,p,q,run}=ward()
 wound(w,'p',2,2,'graze')
 const hp=p.hp
 run(799);near(lossRate(p),.03)
 run(1);near(lossRate(p),0);near(p.hp,hp-1.2)
 wound(w,'p',3,4,'cut');run(20)
 assert.equal(w.settlement.blood.length,1)
 assert.equal(JSON.parse(worldFrame(w,'q')).blood.length,1)
 const roll=grant(w,'q','med_01')
 const choice=begin(w,'q','treat','p',3,roll.id)
 run(Math.ceil(choice.ms/50))
 assert.equal(p.body[3].loss,0)
 assert.equal(q.bag.med_01,0)
 wound(w,'p',1,20,'deep')
 begin(w,'p','pressure')
 near(lossRate(p),.15)
 const blocked=grant(w,'p','auto_01')
 assert.equal(rootOf(w.store!,blocked).kind,'ground')
 const before=p.hp
 run(20);near(p.hp,before-.15)
 const regular=grant(w,'q','med_01')
 assert.ok(!available(w,'q','p',1).some(a=>a.item===regular.id))
 const kit=grant(w,'q','med_14')
 const help=begin(w,'q','treat','p',1,kit.id)
 run(Math.ceil(help.ms/50))
 near(lossRate(p),0)
 assert.equal(p.vital.pressure,undefined)
 assert.equal(q.bag.med_14,0)
 assert.equal(p.body[1].bandaged,true)
})
test('Ушиб руки · выпадение тяжёлой вещи, ранение ноги и опора, без копий',()=>{
 const {w,s,p,run,inputs}=ward(1)
 const v=grant(w,'p','auto_01')
 assert.equal(p.carry.hands,2)
 wound(w,'p',3,71,'bruise')
 run(1)
 assert.equal(rootOf(s,v).kind,'ground')
 assert.equal(p.carry.hands,0);assert.equal(w.lost.auto_01.x,p.x)
 beginInventory(w,'p',{v:1,type:'Retrieve',from:ref(rootOf(s,v)),commandId:'take',inputSeq:1,itemId:v.id})
 run(50)
 assert.equal(rootOf(s,v).kind,'ground')
 assert.equal(Object.values(s.items).filter(k=>k.id===v.id).length,1)
 p.hp=100
 wound(w,'p',8,82,'bruise',1)
 assert.ok(p.body[8].healedAt!>=w.t+day*2&&p.body[8].healedAt!<=w.t+day*5)
 Object.assign(p,{x:900,y:903})
 const input=inputs.get('p')!
 input.x=1;input.run=true
 const start=onFoot(p)
 run(10);near(dist(start,p),3.6*.65*.5)
 input.x=0;input.run=false
 const brace=grant(w,'p','med_04')
 const opt=begin(w,'p','treat','p',8,brace.id);run(Math.ceil(opt.ms/50))
 input.run=true;input.x=1
 const after=onFoot(p)
 run(10);near(dist(after,p),3.6*.5)
 verify(s)
})
test('Износ мокрой повязки, отдельное местное осложнение и постепенный уход',()=>{
 const {w,p}=ward(1)
 p.cleanliness=100
 let z=p.body[2]
 for(let i=0;i<18&&!z.contaminated;i++)wound(w,'p',2,.8,'deep')
 assert.ok(z.contaminated!>=6*hour&&z.contaminated!<=18*hour)
 near(z.loss,.5)
 dress(z,w.t)
 p.vital.wet=85
 for(let n=0;n<4*hour;n++){w.t++;bleed(w,'p')}
 assert.ok(!z.bandaged)
 near(z.loss,.5)
 dress(z,w.t)
 w.t=Math.ceil(z.contaminated!/20)*20
 bleed(w,'p')
 assert.ok(z.complication)
 assert.equal(p.vital.syndrome,undefined)
 clean(z,w.t)
 p.wake=w.t+hour
 for(let n=0;n<hour;n++){w.t++;bleed(w,'p')}
 assert.equal(z.complication,undefined)
})
test('Синдром · базовый бросок сохраняется, окно 4+20 ч, скрытая фаза и два пути лечения',()=>{
 const {w,p,s,run}=ward(1)
 assert.equal(parseRules('common','__proto__'),undefined)
 for(let i=0;i<40&&!p.vital.syndrome;i++)wound(w,'p',2,.05,'bite')
 const syndrome=p.vital.syndrome!
 assert.ok(syndrome)
 for(const e of p.vital.exposures){assert.equal(e.chance,.35);assert.equal(e.affected,e.roll<.35)}
 assert.equal(syndrome.symptoms,4*hour);assert.equal(syndrome.end,day)
 assert.ok(!worldFrame(w,'p').includes('exposures'))
 assert.ok(!JSON.parse(worldFrame(w,'p')).players.p.vital.syndrome)
 const copy=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 assert.deepEqual(copy.players.p.vital.exposures,p.vital.exposures)
 assert.deepEqual(copy.players.p.vital.syndrome,syndrome)
 w.t=syndrome.symptoms
 assert.ok(JSON.parse(worldFrame(w,'p')).players.p.vital.syndrome)
 dress(p.body[2],w.t)
 Object.assign(p,onFoot(w.sites[4]))
 begin(w,'p','clinic');run(120)
 assert.equal(p.vital.syndrome,undefined)
 assert.equal(p.fever,0)
 Object.assign(p,{x:900,y:903})
 p.vital.syndrome={...syndrome}
 const ration=carrying(s,'p','pantry_07')
 const radio=grant(w,'p','signal_02')
 assert.ok(available(w,'p').find(a=>a.op==='medic')?.reason)
 for(let i=0;i<2;i++)assert.equal(supplyCharge(w,'p',grant(w,'p','power_01'),radio),'')
 const charge=radio.charge
 begin(w,'p','medic')
 run(240)
 assert.equal(p.vital.syndrome,undefined)
 assert.equal(s.items[ration.id],undefined)
 assert.equal(radio.charge,charge-2)
 w.rules.spread='none'
 wound(w,'p',2,.1,'bite')
 assert.equal(p.vital.exposures.at(-1)?.chance,0);assert.equal(p.vital.syndrome,undefined)
 w.rules.spread='normal';wound(w,'p',2,.1,'scratch')
 assert.equal(p.vital.exposures.at(-1)?.chance,.02)
})
test('Мыло, вода и горячая зона · огонь локален, поражает стопы, гель снимает боль',()=>{
 const {w,p,s,run}=ward(1)
 p.cleanliness=100
 grant(w,'p','wash_01')
 const water=carrying(s,'p','drink_01')
 begin(w,'p','wash');run(60)
 assert.equal(water.fluid?.ml,400)
 assert.equal(p.cleanliness,35)
 Object.assign(p,{x:900,y:903})
 const lighter=grant(w,'p','camp_12')
 beginInventory(w,'p',{v:1,type:'UseItem',from:ref(rootOf(s,lighter)),itemId:lighter.id,commandId:'fire',inputSeq:1})
 run(150)
 const fire=s.spots?.find(q=>q.kind==='fire')
 assert.ok(fire)
 assert.equal(p.hp,100)
 Object.assign(p,onFoot(fire))
 run(20)
 const i=p.body.findIndex(z=>z.kind==='burn')
 assert.ok(i>=10)
 p.x+=1
 const gel=grant(w,'p','med_11')
 const care=begin(w,'p','treat','p',i,gel.id);run(Math.ceil(care.ms/50))
 assert.equal(p.body[i].bandaged,true)
 assert.equal(p.body[i].pain,0)
})
test('Версия 12 → 13 · сохранены травма, ключи, настройки, исходная сумка, отклонено повреждение',()=>{
 const {w,p,s}=ward(1)
 wound(w,'p',1,8,'cut')
 p.knowledge=['paper_05']
 const old=JSON.parse(JSON.stringify(w))
 old.version=12
 delete old.rules;delete old.settlement;delete old.players.p.vital
 for(const z of old.players.p.body){delete z.function;delete z.kind}
 const copy=restore(old,'training',scene)
 const hero=copy.players.p
 assert.equal(hero.body[1].kind,'cut')
 near(hero.body[1].function,100-hero.body[1].trauma)
 assert.equal(hero.hp,p.hp)
 assert.deepEqual(copy.settlement.knowledge,['paper_05'])
 assert.equal(copy.rules.mode,'first')
 assert.deepEqual(owned(copy.store!,'p').map(v=>v.id),owned(s,'p').map(v=>v.id))
 assert.deepEqual(restore(copy,'training',scene).players.p.vital,hero.vital)
 assert.equal(old.players.p.vital,undefined)
 hero.body=body().slice(1)
 assert.throws(()=>restore(copy,'training',scene),/здоровье/)
})
