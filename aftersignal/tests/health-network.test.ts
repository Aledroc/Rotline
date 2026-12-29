import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {roomTest} from './room.ts'
import {baseProfile,encodeProfile} from '../characters/creation.ts'
import {district,spawnHero} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {grant,owned} from '../inventory/actors.ts'
import {validateLives,collapse,expire} from '../survival/lifecycle.ts'
import {wound} from '../survival/trauma.ts'
import {verify} from '../inventory/ledger.ts'
import {buildScene} from '../worldgen/loader.ts'

test('Здоровье WS · 4 игрока, сигнал, два спасателя, восстановление после двух аварий и преемник',async()=>{
 const w=district('training',buildScene('training')),port=5248
 const [a,b,c,d]=Array.from({length:4},()=>randomUUID())
 for(const id of [a,b,c,d])w.players[id]=spawnHero(w,'mechanic')
 w.mobs=[];w.rules.spread='strict'
 const s=initialize(w,'secret')
 for(const id of [b,c])grant(w,id,'clinic_07')
 const originals=owned(s,a).map(v=>v.id)
 wound(w,a,2,6,'cut');collapse(w,a)
 wound(w,b,2,4,'bite')
 const risk=w.players[b].vital.exposures[0]
 expire(w,d)
 const key=w.players[d].vital.deceased!
 const room=await roomTest(w,port)
 const host='127.0.0.1:'+port
 try{
  const rule=await (await fetch('http://'+host+'/world-rules?region=training')).json()
  assert.deepEqual(rule,{exists:true,rules:w.rules})
  assert.equal((await fetch('http://'+host+'/world-rules?region=not-a-place')).status,400)
  const denied=async(query:string)=>{
   const ws=new WebSocket('ws://'+host+'/play?id='+randomUUID()+'&region=training'+query)
   return new Promise<number>(done=>ws.onclose=e=>done(e.code))
  }
  assert.equal(await denied('&mode=first&spread=normal'),4005)
  assert.equal(await denied('&spread=unknown'),4005)
  const [patient,helper,rival,heir]=await Promise.all([a,b,c,d].map(id=>room.join(id,'&mode=first&spread=strict')))
  type Client=typeof patient
  async function select(x:Client,who:string){
   x.health=undefined;x.send({type:'Health',open:true,who,zone:2})
   await room.until(()=>x.health?.who===who&&x.health.zone===2,'Выбор пациента')
  }
  function aid(x:Client,op:string){
   const data=x.health!,action=data.actions.find(o=>o.op===op)!
   assert.ok(action&&!action.reason)
   return {type:'Aid',key:action.key,who:data.who,zone:data.zone}
  }
  await select(patient,a)
  const down=patient.world!.players[a].vital.down!
  assert.ok(down&&!('loadout' in down)&&!('root' in down))
  assert.equal(patient.world!.dead.length,1)
  assert.equal(patient.world!.players[b].vital.syndrome,undefined)
  assert.ok(!JSON.stringify(patient.world).includes('exposures'))
  patient.send(aid(patient,'signal'))
  await room.until(()=>rival.world!.players[c].mark?.label.includes('Нужна помощь'),'Сигнал')
  await helper.open()
  assert.ok(!helper.view!.items.some(v=>originals.includes(v.id)))
  await select(helper,a)
  const intent=aid(helper,'help')
  helper.send(intent)
  await room.until(()=>helper.world!.players[b].vital.job&&room.read().players[b].vital.job,'Начало спасения до обрыва')
  await room.restart()
  const [second,third,last]=await Promise.all([b,c,d].map(id=>room.join(id)))
  assert.equal(second.world!.players[b].vital.job,undefined)
  assert.ok(second.world!.players[a].vital.down)
  await Promise.all([select(second,a),select(third,a)])
  second.send(intent)
  second.send(aid(second,'help'));third.send(aid(third,'help'))
  await room.until(()=>second.world!.players[b].vital.job&&second.world!.players[c].vital.job,'Два активных спасателя')
  await room.until(()=>third.world!.players[a].hp===20,'Спасти отключённого напарника')
  const after=room.read()
  assert.equal(after.players[a].hp,20)
  assert.ok(!after.players[a].vital.down)
  assert.deepEqual(owned(after.store!,a).map(v=>v.id),originals)
  assert.equal([b,c].flatMap(id=>owned(after.store!,id,'clinic_07')).length,1)
  assert.deepEqual(after.players[b].vital.exposures[0],risk)
  verify(after.store!);validateLives(after)
  await select(last,d)
  const packet={type:'Successor',record:key,build:encodeProfile(baseProfile('medic',2))}
  last.send({...packet,record:'forged'})
  last.send({...packet,build:'bad'})
  const start=last.world!.t
  await room.until(()=>last.world!.t>=start+3,'Отказ в подмене')
  assert.equal(last.world!.players[d].vital.deceased,key)
  last.send(packet);last.send(packet)
  await room.until(()=>last.world!.players[d].vital.life===2,'Однократная смена героя')
  assert.equal(last.world!.players[d].role,'medic')
  await room.restart()
  const restored=await room.join(d)
  const again=restored.world!
  assert.equal(again.players[d].vital.life,2)
  assert.equal(again.players[d].role,'medic')
  assert.equal(again.players[a].hp,20)
  assert.equal(again.dead.length,1)
  assert.equal(again.rules.spread,'strict')
  assert.equal(heir.world!.players[d].hp,0)
  verify(room.read().store!)
 }finally{await room.dispose()}
})
