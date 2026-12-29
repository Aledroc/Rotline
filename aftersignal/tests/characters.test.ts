import test from 'node:test'
import assert from 'node:assert/strict'
import {baseProfile,decodeProfile,encodeProfile,forecast,randomized,rank,validateProfile} from '../characters/creation.ts'
import {equipment,jobs,points,roles,skillKeys,traits,tutorial,type Profile,type Skill} from '../characters/catalog.ts'
import {practice,talent,workTime,stepNoise,panicFactor,heatLoss,day,hour,cost,pickBonus,recoveryBoost,checkCharacter} from '../characters/growth.ts'
import {trackProgress} from '../characters/motion.ts'
import {fresh,district,spawnHero,injure,action,tick} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {approachMs} from '../inventory/access.ts'
import {children,verify,load,bin} from '../inventory/ledger.ts'
import {carrying,personal} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'

const scene=buildScene('training')
function world(draft:Profile=baseProfile()){
 const w=district('training',scene)
 const p=w.players.p=spawnHero(w,draft.role,0,draft)
 w.mobs=[]
 const s=initialize(w)
 const idle=new Map([['p',{x:0,y:0,run:false,slow:false}]])
 function run(t:number){
  for(let i=0;i<t;i++)tick(w,idle)
 }
 return {w,p,s,run}
}
test('Профиль • 12 профессий, вклад каждого навыка, стартовое снаряжение и цвета',()=>{
 assert.equal(roles.length,12);assert.equal(skillKeys.length,18);assert.equal(Object.keys(traits).length,8)
 for(const role of roles){
  const job=jobs[role],draft=baseProfile(role)
  draft.bonus=[job.primary,'strength']
  assert.equal(validateProfile(draft),'')
  assert.equal(!validateProfile(draft,true),tutorial.includes(role))
  const {w,s,p}=world(draft)
  assert.equal(p.role,role)
  assert.equal(p.skills[job.primary].level,3)
  assert.equal(p.skills[job.second].level,job.second==='strength'?2:1)
  assert.equal(Object.values(p.skills).reduce((a,v)=>a+v.level,0),5)
  assert.equal(p.carry.comfortG,forecast(draft).weight*1000)
  assert.equal(p.bag.drink_01,1);assert.equal(p.bag.pantry_07,1)
  for(const [id,n] of Object.entries(job.kit))assert.equal(p.bag[id],n)
  assert.ok(p.clothing.pants&&p.clothing.feet&&p.clothing.shirt)
  assert.ok(!children(s,personal(s,'p','overflow')).length)
  assert.ok(verify(s))
  const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
  assert.deepEqual(saved.players.p.profile,draft)
  assert.deepEqual(saved.players.p.skills,p.skills)
  assert.deepEqual(saved.players.p.clothing,p.clothing)
  const another=structuredClone(draft)
  Object.assign(another.look,{skin:3,build:0,beard:2,hand:1,topColor:4,hair:5})
  assert.deepEqual(forecast(another),forecast(draft))
  assert.deepEqual(equipment(another),equipment(draft))
 }
})
test('Сборка • 2500 случайных героев, воспроизведение кода, предельные бюджеты, ошибки формата',()=>{
 const picked=new Set()
 for(let n=0;n<2500;n++){
  const p=randomized('код '+n,n%2===0)
  assert.deepEqual(p,randomized('код '+n,n%2===0))
  assert.equal(validateProfile(p,n%2===0),'')
  assert.deepEqual(p,decodeProfile(encodeProfile(p),n%2===0))
  assert.ok(Math.max(...skillKeys.map(k=>rank(p,k)))<=3&&points(p.traits)>=0)
  picked.add(p.role)
 }
 assert.equal(picked.size,12)
 const valid=baseProfile()
 valid.name='Иван-Пётр Жёлтый';valid.call='Гром 12'
 for(const wrong of [
  {call:'<img>'},{name:'\u202eподмена'},{name:'Л'.repeat(33)},{call:''},{bonus:['strength','strength']},
  {traits:['soft','clumsy']},{traits:['nervous','calm']},{traits:['calm']},{traits:['soft','soft']},
  {traits:['organized','sleeper','chilly','coffee','nervous']},{role:'__proto__'},
  {bonus:['strength','toString']},{look:{...valid.look,skin:99}},{look:{...valid.look,hand:-1}}
 ])assert.ok(validateProfile({...valid,...wrong} as Profile),JSON.stringify(wrong))
 for(const wrong of ['','R1-','R1-_','R1-___','A3','R1-'+('a'.repeat(320)),encodeProfile(valid)+'='])assert.equal(decodeProfile(wrong),undefined)
 assert.equal(points(['nervous','clumsy','chilly']),6)
 assert.equal(points(['soft','organized','chilly']),0)
 assert.equal(decodeProfile(encodeProfile(baseProfile('courier')),true),undefined)
})
test('Практика • 3 / 8 / 20, четверть, затухание, новый час, наставник и граница суток',()=>{
 const {w,p}=world(),def={op:'work',object:'a',source:'Ремонт',skill:'repair' as Skill}
 const add=(object:string)=>practice(w,'p',{...def,object})
 assert.equal(add('a'),3);assert.equal(add('a'),.75);assert.equal(add('a'),0)
 w.t+=hour-1
 assert.equal(add('a'),0);w.t++
 assert.equal(add('a'),.75)
 w.t+=hour
 assert.equal(add('a'),3)
 assert.equal(practice(w,'p',{...def,object:'b',kind:'expert'}),8)
 assert.equal(practice(w,'p',{...def,object:'job',kind:'order'}),20)
 w.t+=hour
 assert.equal(practice(w,'p',{...def,object:'job',kind:'order'}),0)
 assert.equal(practice(w,'p',{...def,object:'lamp',useful:false}),0)
 const q=w.players.q=spawnHero(w,'medic',1)
 q.skills.repair.level=p.skills.repair.level+3
 Object.assign(q,{x:p.x,y:p.y})
 for(const i of [1,2,3])assert.equal(add('guided/'+i),3.6)
 assert.equal(p.book.lessons,3)
 assert.equal(add('alone'),3)
 w.t=day
 q.level=1
 assert.equal(add('other-floor'),3)
 q.level=0
 assert.equal(add('tomorrow'),3.6)
 assert.equal(p.book.lessons,1)
})
test('Рост • пороги до 10-го уровня, остаток, специализация только в двух направлениях',()=>{
 const {w,p}=world()
 const g=p.skills.medicine
 for(let l=0;l<10;l++){
  const need=cost(l)
  assert.equal(need,60+30*l+10*l*l)
  assert.equal(workTime(p,'medicine',2000),Math.max(.65,1-.035*l)*2000)
  g.xp=need-1
  assert.ok(!pickBonus(p,'medicine',l+1,1))
  assert.equal(practice(w,'p',{skill:'medicine',op:'dress',object:String(l),source:'Рана'}),3)
  assert.equal(g.level,l+1)
  assert.equal(g.xp,l===9?0:2)
  if((l+1)%2===0){
   assert.ok(pickBonus(p,'medicine',l+1,1))
   assert.ok(talent(p,'medicine',l+1,1))
   assert.ok(!pickBonus(p,'medicine',l+1,0))
  }
 }
 assert.equal(practice(w,'p',{skill:'medicine',op:'dress',object:'next',source:'Ещё'}),0)
 assert.equal(g.perks.length,5)
 assert.ok(pickBonus(p,'mechanics',2,0))
 assert.ok(!pickBonus(p,'mechanics',4,0))
 checkCharacter(p,'mechanic')
 const next=restore(w,'training',scene)
 assert.deepEqual(next.players.p.book,p.book)
 assert.deepEqual(next.players.p.skills,p.skills)
 const corrupt=structuredClone(w)
 corrupt.players.p.skills.mechanics.level=20
 assert.throws(()=>restore(corrupt,'training',scene))
})

test('Черты, лечение, отмена, установленная лампа и реальные шаги',()=>{
 const draft=baseProfile('medic')
 draft.traits=['chilly','nervous','soft','organized']
 const {p,w,s,run}=world(draft)
 const pack=carrying(s,'p','carry_01')!
 assert.equal(approachMs(w,'p',pack),960)
 assert.equal(heatLoss(p),1.2);assert.equal(panicFactor(p),1.25)
 assert.equal(stepNoise(p,false,false,false),4.25)
 assert.equal(forecast(draft).noise,4.25)
 assert.equal(stepNoise(p,false,true,false),1.7)
 const alt=world({...draft,traits:['calm','clumsy','sleeper','chilly']})
 assert.equal(recoveryBoost(alt.p),1.15);assert.equal(panicFactor(alt.p),.75)
 assert.equal(stepNoise(alt.p,false,false,false),6)
 const previous=load(s,'p')
 injure(p,1,6,true)
 action(w,'p','KeyH',p)
 const root=bin(s,carrying(s,'p','med_01')!.parent)!
 const ticks=Math.ceil((approachMs(w,'p',root)+2400*.93)/50)
 assert.equal(p.packing!.until,ticks)
 run(12);action(w,'p','Escape',p);run(ticks)
 assert.ok(p.body[1].loss);assert.equal(p.skills.medicine.xp,0)
 action(w,'p','KeyH',p);run(ticks)
 assert.ok(p.body[1].bandaged)
 assert.equal(p.skills.medicine.xp,8)
 assert.equal(load(s,'p'),previous-60)
 p.water=50;action(w,'p','KeyV',p);run(60)
 assert.equal(carrying(s,'p','drink_01')?.fluid?.ml,400)
 const pos=w.sites[0]
 Object.assign(p,{x:pos.x,y:pos.y})
 w.power=true;w.charge=100
 for(let j=0;j<20;j++)action(w,'p','Digit3',p)
 assert.equal(p.skills.electrical.xp,3)
 const initial=p.motion.distance
 for(let i=0;i<200;i++)trackProgress(w,'p',p.x,p.y,false,true,false)
 assert.equal(p.motion.distance,initial)
 p.carry.massG=19000
 for(let i=0;i<820;i++){
  const prev=p.x;p.x+=.1
  trackProgress(w,'p',prev,p.y,false,false,false)
 }
 assert.ok(p.motion.distance>=81)
 assert.equal(p.skills.endurance.xp,3)
})
test('Миграция 11 → 12 • сохранить вещи и назначить профессию без второй выдачи',()=>{
 const w=fresh()
 w.version=11
 const p=w.players.p=spawnHero(w,'medic')
 const s=initialize(w)
 const bag=structuredClone(p.bag),contents=Object.keys(s.items)
 for(const key of ['profile','book','skills','motion','clothing'])Reflect.deleteProperty(p,key)
 const next=restore(w,'')
 assert.equal(w.version,11)
 assert.equal(next.players.p.profile.role,'medic')
 assert.equal(next.players.p.skills.medicine.level,2)
 assert.deepEqual(next.players.p.bag,bag)
 assert.deepEqual(Object.keys(next.store!.items),contents)
 assert.deepEqual(restore(JSON.parse(JSON.stringify(next)),'').players.p.book,next.players.p.book)
})

function encounter(draft:Profile=baseProfile()){
 const w=fresh(),p=w.players.x=spawnHero(w,draft.role,0,draft)
 Object.assign(p,{x:930,y:910})
 const m=w.mobs[0]
 Object.assign(m,{x:929.3,y:910})
 w.mobs=[m]
 const input={x:0,y:0,run:false,slow:false}
 const people=new Map([['x',input]])
 const run=(n:number)=>{for(let i=0;i<n;i++)tick(w,people)}
 const push=()=>action(w,'x','Space',{x:-1,y:0})
 initialize(w)
 return {w,p,m,input,run,push}
}
test('Толчок • контакт на четвёртом тике, только по угрозе, цена, стойка и тренировка',()=>{
 const {p,m,run,push}=encounter()
 run(1);assert.ok(m.strike)
 push();assert.equal(p.energy,91)
 run(3);assert.equal(m.x,929.3)
 run(1);assert.ok(Math.abs(m.x-928.46)<.001);assert.ok(!m.strike)
 assert.equal(p.skills.melee.xp,3)
 assert.equal(m.hp,100)
 push();assert.equal(p.energy,91)
 run(7);assert.equal(p.cool,0);assert.ok(!p.push)
 assert.equal(p.hp,100)
 const guard=encounter(baseProfile('guard'))
 guard.run(1);guard.push();guard.run(4)
 assert.ok(guard.m.x<m.x)
 const skilled=encounter()
 skilled.p.skills.melee.level=7
 skilled.push();skilled.run(4)
 assert.equal(skilled.p.energy,93)
 assert.equal(skilled.p.cool,5)
 const weak=encounter()
 weak.p.energy=0
 weak.run(1);weak.push();weak.run(4)
 assert.ok(weak.m.x>929&&weak.m.x<929.3)
 assert.ok(weak.p.cool>11)
 const miss=encounter()
 miss.run(1)
 action(miss.w,'x','Space',{x:1,y:0})
 miss.run(10)
 assert.equal(miss.p.skills.melee.xp,0)
 assert.ok(miss.p.hp<100)
 const lost=encounter()
 lost.run(1);lost.push();lost.run(2)
 lost.m.level=1
 lost.run(2)
 assert.equal(lost.p.skills.melee.xp,0)
 assert.equal(lost.m.x,929.3)
})
test('Скрытность • пройти мимо отвлечённой угрозы, обнаружение не даёт опыта',()=>{
 for(const distracted of [true,false]){
  const {w,m,p,run,input}=encounter()
  m.x=920
  p.motion.crouch=1
  if(distracted)w.noise={x:911,y:m.y,end:200}
  input.slow=true;input.x=1
  run(65)
  assert.equal(p.skills.stealth.xp,distracted?3:0)
  assert.ok(m.uid)
 }
})
