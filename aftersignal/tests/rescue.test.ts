import test from 'node:test'
import assert from 'node:assert/strict'
import {verify,rootOf,touch,bin,move} from '../inventory/ledger.ts'
import {carrying,grant,owned,personal,onFoot,refresh} from '../inventory/actors.ts'
import {initialize,recover} from '../inventory/state.ts'
import {beginInventory,ref,byCommand} from '../inventory/commands.ts'
import {reachables} from '../inventory/access.ts'
import {restore} from '../persistence.ts'
import {available,healthView,startAid} from '../survival/aid.ts'
import {collapse,disconnect,expire,followTurned,successor,validateLives} from '../survival/lifecycle.ts'
import {wound} from '../survival/trauma.ts'
import {baseProfile} from '../characters/creation.ts'
import {hour,practice} from '../characters/growth.ts'
import {buildScene} from '../worldgen/loader.ts'
import {stepRoom,clear,dist,visible,tick,action,bed,district,spawnHero} from '../sim.ts'
import {ward,scene,idle,begin} from './ward.ts'

test('Падение · два спасателя, один комплект, исходные предметы и ровно одна награда',()=>{
 const {w,s,p,q,r,run}=ward(3)
 const initial=owned(s,'p').map(t=>[t.id,t.parent])
 grant(w,'q','clinic_07')
 grant(w,'r','clinic_07')
 wound(w,'p',1,12,'deep')
 const injury=p.body[1].trauma
 p.hp=0;run(1)
 const d=p.vital.down!
 assert.equal(d.until-w.t,1200)
 assert.deepEqual(owned(s,'p'),[])
 assert.equal(w.dead.length,1)
 assert.equal(reachables(w,'q').allowed.has(d.root),false)
 const stock=s.roots[d.root].contents.slice()
 recover(w,'q',w.dead[0])
 assert.deepEqual(s.roots[d.root].contents,stock)
 const a=begin(w,'q','help','p')
 assert.equal(a.ms,6000)
 assert.equal(startAid(w,'q','p',1,a.key),false)
 begin(w,'r','help','p')
 run(119)
 assert.equal(p.hp,0)
 run(1)
 assert.equal(p.hp,20)
 assert.equal(p.body[1].trauma,injury)
 assert.equal(p.body[1].bandaged,true)
 assert.equal(p.body[1].loss,0)
 assert.deepEqual(owned(s,'p').map(t=>[t.id,t.parent]),initial)
 assert.equal(w.dead.length,0)
 assert.equal(s.roots[d.root],undefined)
 assert.equal(owned(s,'q','clinic_07').length+owned(s,'r','clinic_07').length,1)
 assert.equal([q,r].filter(a=>a.book.recent.some(entry=>entry.source==='Стабилизация')).length,1)
 assert.equal(startAid(w,'r','p',1,a.key),false)
 verify(s);validateLives(w)
})
test('Помощь · этаж, стена, ползком 25 см/с, сигнал и отмена при движении или уходе',()=>{
 const {w,s,p,q,inputs,run}=ward()
 const kit=grant(w,'q','clinic_07')
 collapse(w,'p')
 const a=available(w,'q','p').find(v=>v.op==='help')!
 assert.ok(a)
 q.level=1
 assert.equal(startAid(w,'q','p',1,a.key),false)
 assert.deepEqual(healthView(w,'q','p').people,['q'])
 q.level=0
 const pos=onFoot(p)
 Object.assign(q,{x:900,y:912.4})
 Object.assign(p,{x:900,y:913.6})
 assert.ok(dist(p,q)<1.4&&!visible(w,q,p,false))
 assert.equal(startAid(w,'q','p',1,a.key),false)
 Object.assign(p,pos);Object.assign(q,pos)
 begin(w,'p','signal')
 assert.match(q.mark!.label,/Нужна помощь/)
 assert.ok(available(w,'p').find(v=>v.op==='signal')!.reason)
 inputs.get('p')!.x=1
 run(20)
 assert.ok(Math.abs(dist(pos,p)-.25)<1e-6)
 assert.equal(dist(s.roots[p.vital.down!.root].where!,p),0)
 inputs.get('p')!.x=0
 begin(w,'q','help','p')
 inputs.get('q')!.x=-1
 run(1)
 assert.equal(q.vital.job,undefined)
 inputs.get('q')!.x=0
 begin(w,'q','help','p')
 run(60);disconnect(w,'q');q.online=false;run(65)
 assert.ok(p.vital.down)
 q.online=true
 assert.equal(carrying(s,'q','clinic_07').id,kit.id)
 begin(w,'q','help','p')
 run(112);q.level=1;run(8);q.level=0
 assert.ok(p.vital.down)
 begin(w,'q','help','p')
 touch(s,kit);run(120)
 assert.ok(p.vital.down)
 assert.equal(carrying(s,'q','clinic_07').id,kit.id)
 begin(w,'q','help','p')
 action(w,'q','Escape',idle)
 assert.equal(q.vital.job,undefined)
})
test('Самопомощь · предварительная отметка, перезапуск, расход на 10-й секунде, повтор и отдых',()=>{
 const {w,s,p,run}=ward(1)
 const kit=grant(w,'p','clinic_07')
 const parent=bin(s,kit.parent)!
 beginInventory(w,'p',{v:1,type:'Pin',commandId:'star',inputSeq:1,from:ref(parent),itemId:kit.id,itemRev:kit.rev})
 run(10)
 assert.equal(byCommand(s,'p','star')?.code,'OK')
 assert.ok(p.pinned?.includes(kit.id))
 collapse(w,'p')
 assert.equal(p.vital.down?.loadout.kit,kit.id)
 begin(w,'p','self')
 run(110)
 const next=restore(w,w.region,scene),hero=next.players.p
 assert.equal(hero.vital.job,undefined)
 assert.equal(hero.hp,0)
 assert.equal(hero.vital.down!.until-next.t,1090)
 hero.online=true
 begin(next,'p','self')
 const inputs=new Map([['p',idle]])
 for(let i=0;i<199;i++)tick(next,inputs)
 assert.equal(hero.hp,0)
 tick(next,inputs)
 assert.equal(hero.hp,20)
 assert.equal(next.store!.items[kit.id],undefined)
 assert.ok(!hero.pinned?.includes(kit.id))
 const more=grant(next,'p','clinic_07');hero.pinned=[more.id]
 collapse(next,'p')
 assert.equal(hero.vital.down!.until-next.t,600)
 assert.match(available(next,'p').find(v=>v.op==='self')!.reason!,/использовано/)
 verify(next.store!);validateLives(next)
})
test('Первая смена · вызов соседей только соло, физический долг, повторное падение и пауза',()=>{
 const {w,s,p,run}=ward(1)
 grant(w,'p','clinic_07')
 collapse(w,'p')
 assert.match(available(w,'p').find(v=>v.op==='self')!.reason!,/звёздочкой/)
 begin(w,'p','neighbour')
 run(120)
 assert.equal(p.hp,20)
 assert.equal(w.settlement.debt,1)
 Object.assign(p,onFoot(w.sites[0]))
 const before=p.bag.pantry_07
 begin(w,'p','settle')
 run(24)
 assert.equal(p.bag.pantry_07??0,before-1)
 assert.equal(w.settlement.debt,0)
 collapse(w,'p')
 assert.match(available(w,'p').find(v=>v.op==='neighbour')!.reason!,/уже помогали/)
 const t=w.t;for(let i=0;i<80;i++)stepRoom(w,new Map());assert.equal(w.t,t)
 run(599);assert.ok(p.vital.down)
 run(1);assert.ok(p.vital.deceased)
 assert.equal(w.settlement.records.length,1)
 verify(s)
 const team=ward();collapse(team.w,'p')
 assert.match(available(team.w,'p').find(v=>v.op==='neighbour')!.reason!,/одиночном/)
})
test('Дневник · точка, мораль, сообщество, новый профиль, бонус к двум навыкам и однократное чтение',()=>{
 const {w,s,p,q,run}=ward()
 const original=owned(s,'p').map(v=>v.id)
 p.skills.medicine.level=7;p.skills.stealth.level=6;p.knowledge=['paper_05']
 const morale=q.morale!
 expire(w,'p')
 const b=w.dead[0],record=w.settlement.records[0],diary=s.items[record.diary]
 assert.deepEqual(record.last,onFoot(p))
 assert.equal(q.morale,morale-8)
 assert.equal(healthView(w,'q').journal[0].call,p.profile.call)
 assert.ok(original.every(key=>rootOf(s,s.items[key]).id===b.root))
 assert.equal(successor(w,'p','stale',baseProfile('medic')),false)
 assert.equal(successor(w,'p',record.key,baseProfile('medic')),true)
 assert.equal(successor(w,'p',record.key,baseProfile('medic')),false)
 assert.equal(p.vital.life,2)
 assert.equal(w.players.p,p)
 assert.equal(p.role,'medic')
 assert.ok(p.skills.medicine.level<7)
 assert.deepEqual(p.knowledge,['paper_05'])
 assert.equal(p.hp,100)
 assert.ok(clear(w,p)&&dist(p,q)>.75)
 assert.ok(owned(s,'p').every(v=>!original.includes(v.id)))
 assert.equal(move(s,diary,personal(s,'q','pocket')).code,'')
 refresh(w,'q')
 for(let i=1;i<=2;i++){
  const commandId='read'+i
  beginInventory(w,'q',{v:1,type:'UseItem',commandId,inputSeq:i,from:ref(bin(s,diary.parent)!),itemId:diary.id,itemRev:diary.rev})
  run(120)
  assert.equal(byCommand(s,'q',commandId)?.code,'OK')
  assert.match(q.notes!.at(-1)!,i===1?/\+20%/:/уже изучен/)
 }
 assert.deepEqual(q.book.mentored,['medicine','stealth'])
 assert.equal(record.read,'q/1')
 const work={op:'recover',object:'1',source:'Уход',skill:'stealth'} as const
 assert.equal(practice(w,'q',work),3.6)
 q.skills.stealth.level=3
 assert.equal(practice(w,'q',{...work,object:'2'}),3)
 const copy=restore(w,w.region,scene)
 assert.equal(copy.settlement.records[0].read,'q/1')
 assert.deepEqual(copy.players.q.book.mentored,['medicine','stealth'])
 assert.ok(original.every(key=>rootOf(copy.store!,copy.store!.items[key]).id===b.root))
})
test('Обращение · груз остаётся на заражённом до гибели, перенос и обрыв освобождают рюкзак',()=>{
 const {w,s,p,q,run}=ward()
 w.rules.spread='strict'
 const token=owned(s,'p')[0].id
 wound(w,'p',2,3,'bite')
 const syndrome=p.vital.syndrome!
 assert.ok(syndrome.strict&&syndrome.end>=24*hour&&syndrome.end<=48*hour)
 w.t=syndrome.end-1;run(1)
 const b=w.dead[0],m=w.mobs.find(a=>a.uid===b.converted)!
 assert.ok(p.vital.deceased&&b.converted)
 assert.equal(reachables(w,'q').allowed.has(b.root!),false)
 m.x+=1;followTurned(w)
 assert.equal(b.x,m.x);assert.equal(s.roots[b.root!].where!.x,m.x)
 const next=restore(w,w.region,scene)
 assert.equal(next.dead[0].converted,b.converted)
 assert.equal(rootOf(s,s.items[token]).id,b.root)
 m.hp=0;followTurned(w)
 assert.equal(b.converted,undefined)
 assert.ok(reachables(w,'q').allowed.has(b.root!))
 begin(w,'q','drag')
 run(20)
 assert.equal(b.carrier,'q')
 assert.equal(q.cleanliness,10)
 assert.ok(s.roots[b.root!].unavailable)
 disconnect(w,'q')
 assert.ok(!b.carrier&&!s.roots[b.root!].unavailable)
 verify(s);validateLives(w)
})

test('Полная гибель и занятые входы · новый герой на проходимой безопасной точке четырёх районов',()=>{
 for(const key of ['training','55.79,49.12~city','osm-47.141,9.521~map','osm-47.231,9.546~fill']){
  const area=key==='training'?scene:buildScene(key),w=district(key,area)
  for(const id of ['a','b','c','d'])w.players[id]=spawnHero(w,'mechanic')
  initialize(w,'siege')
  for(const id of Object.keys(w.players))expire(w,id)
  w.mobs=[...area.map.spawn,w.sites[0],w.sites[0].outside!].map(a=>({...onFoot(a),hp:100,cool:0}))
  for(const id of Object.keys(w.players)){
   const p=w.players[id]
   assert.ok(successor(w,id,p.vital.deceased!,baseProfile()),key)
   assert.ok(clear(w,p)&&w.mobs.every(m=>dist(m,p)>=10||!visible(w,p,m)),key)
   assert.ok(Object.values(w.players).every(q=>q===p||q.vital.deceased||dist(q,p)>.75),key)
  }
  assert.equal(w.dead.length,4)
  assert.equal(w.settlement.records.length,4)
  verify(w.store!);validateLives(restore(w,key,area))
 }
})
test('Тишина · попытка спасения, четыре часа сна восстанавливают шанс, сон не ускоряет окно',()=>{
 const {w,s,p,run}=ward()
 w.rules.mode='silence'
 grant(w,'q','clinic_07')
 const kit=grant(w,'p','clinic_07')
 p.pinned=[kit.id]
 collapse(w,'p')
 assert.ok(!available(w,'p').some(a=>a.op==='neighbour'))
 begin(w,'p','self')
 run(200)
 assert.ok(p.vital.saved&&p.vital.selfUsed)
 assert.equal(s.items[kit.id],undefined)
 const alt=restore(w,w.region,scene)
 alt.players.p.online=alt.players.q.online=true
 collapse(alt,'p')
 assert.match(available(alt,'q','p').find(v=>v.op==='help')!.reason!,/шанс уже использован/)
 const now=alt.t
 alt.players.q.wake=alt.t+4*hour;alt.players.p.online=false
 stepRoom(alt,new Map([['q',idle]]))
 assert.equal(alt.t,now+1)
 Object.assign(p,onFoot(bed(w)))
 action(w,'p','KeyT',idle)
 assert.ok(p.wake)
 run(4*hour-1)
 assert.ok(p.vital.saved)
 run(1)
 assert.ok(!p.vital.selfUsed&&!p.vital.saved)
 collapse(w,'p')
 assert.equal(p.vital.down!.until-w.t,1200)
})
test('Обрыв при переноске, повреждённое сохранение и отклонение повторной травмы',()=>{
 const {w,p,run}=ward()
 expire(w,'p')
 begin(w,'q','drag');run(20)
 const next=restore(w,w.region,scene)
 assert.equal(next.dead[0].carrier,undefined)
 assert.equal(next.store!.roots[next.dead[0].root!].unavailable,false)
 assert.equal(wound(w,'p',1,12,'deep'),0)
 assert.ok(p.vital.deceased)
 const trial=ward(1)
 collapse(trial.w,'p')
 trial.p.vital.down!.until++
 assert.throws(()=>restore(trial.w,'training',scene),/срок спасения/)
})
