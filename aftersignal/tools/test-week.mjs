import assert from 'node:assert/strict'
import {action,bed,canSleep,district,spawnHero,stepRoom} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {day,hour} from '../characters/growth.ts'
import {initialize} from '../inventory/state.ts'
import {ground,owned} from '../inventory/actors.ts'
import {bin,issue,verify} from '../inventory/ledger.ts'
import {beginInventory,byCommand,ref} from '../inventory/commands.ts'
import {restore} from '../persistence.ts'

// A fixed real stock, followed only by actions available to a connected player.
const key='training',scene=buildScene(key),idle={x:0,y:0,run:false,slow:false}
let w=district(key,scene),p=w.players.first=spawnHero(w,'mechanic')
Object.assign(p,bed(w),{water:70,food:70})
const inputs=new Map([['first',idle]])
let s=initialize(w,'seven-days')
const reserve=ground(s,p,'Запас на неделю')
for(let i=0;i<25;i++)issue(s,reserve,'drink_01')
for(const n of [12,11])issue(s,reserve,'pantry_07',n)
const stock=()=>Object.values(s.items).filter(v=>v.parent===reserve.id)
const carried=d=>owned(s,'first',d)
const all=()=>[...owned(s,'first'),...stock()]
const water=()=>all().reduce((n,v)=>n+(v.fluid?.ml??0),0)
const food=()=>all().reduce((n,v)=>n+(v.definitionId==='pantry_07'?v.count:0),0)
const initial={water:water(),food:food()}
assert.deepEqual(initial,{water:13000,food:24})
let serial=0,restarts=0,slept=0
function request(type,v){
 assert.ok(v,'Израсходован запас '+type)
 const commandId='week-'+(++serial)
 beginInventory(w,'first',{v:1,type,commandId,inputSeq:serial,from:ref(bin(s,v.parent)),itemId:v.id,itemRev:v.rev})
 for(let i=0;i<400&&!byCommand(s,'first',commandId);i++)stepRoom(w,inputs)
 const result=byCommand(s,'first',commandId)
 assert.equal(result?.code,'OK',type+' '+v.definitionId+' '+result?.code)
}
function resupply(d){
 if(d==='drink_01')for(const v of carried(d))if(!v.fluid)request('Drop',v)
 const suitable=v=>v.definitionId===d&&(d!=='drink_01'||v.fluid)
 if(!carried(d).some(suitable))request('Retrieve',stock().find(suitable))
 request('UseItem',carried(d).find(suitable))
}
for(let n=0;n<7;n++){
 while(w.t<n*day+16*hour){
  if(p.water<67)resupply('drink_01')
  if(p.food<59)resupply('pantry_07')
  stepRoom(w,inputs)
  assert.ok(p.hp>0)
 }
 for(let j=0;j<2;j++){
  assert.ok(canSleep(w,p))
  const from=w.t
  action(w,'first','KeyT',idle)
  assert.ok(p.wake)
  while(p.wake)stepRoom(w,inputs)
  slept+=w.t-from
  assert.equal(w.t-from,4*hour)
 }
 assert.equal(p.hp,100)
 assert.ok(p.food>20&&p.water>20&&p.alertness>90)
 const paused=JSON.stringify(w)
 for(let t=0;t<500;t++)stepRoom(w,new Map())
 assert.equal(JSON.stringify(w),paused)
 w=restore(JSON.parse(paused),key,scene)
 p=w.players.first;p.online=true;s=w.store;verify(s);restarts++
}
const ml=initial.water-water(),portions=initial.food-food()
assert.ok(Math.abs((70+ml*.04-3*w.t/hour)-p.water)<.01)
assert.ok(Math.abs((70+portions*15-2*w.t/hour)-p.food)<.01)
assert.equal(slept,56*hour)
assert.ok(w.t>=7*day&&w.t<7*day+hour)
console.log('Неделя в прачечной ·',w.t,'тиков · сон',slept/hour,'ч ·',serial,'команд ·',ml,'мл · порций',portions,'из заготовленного запаса ·',restarts,'пауз и повторных загрузок ·',p.hp,'HP')
