import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import test from 'node:test'
import {district,spawnHero,type World} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {roomTest} from './room.ts'

test('NET-01 WS · heartbeat, watchdog, stale input, legacy and one-shot action',async()=>{
 const w=district(''),ids=[randomUUID(),randomUUID()]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,'mechanic',i)
  Object.assign(p,{x:870,y:886+i*2})
 }
 w.mobs=[];initialize(w)
 const room=await roomTest(w,5397)
 let timer:ReturnType<typeof setInterval>|undefined
 try{
  const modern=await room.join(ids[0],'&control=2'),legacy=await room.join(ids[1])
  const actor=()=>modern.world!.players[ids[0]],other=()=>modern.world!.players[ids[1]]
  const tick=()=>modern.world!.t
  const ack=()=> (modern.world! as World&{inputAck?:number}).inputAck??0
  let seq=0
  const pulse=()=>modern.send({x:1,y:0,run:false,slow:false,aiming:true,aimX:1,aimY:0,inputSeq:++seq})
  const first=actor().x
  legacy.send({x:1,y:0,run:false,slow:false})
  pulse();timer=setInterval(pulse,80)
  await room.until(()=>ack()>0&&actor().aiming&&actor().x>first,'Первый принятый ввод')
  clearInterval(timer);timer=undefined
  await room.until(()=>ack()===seq,'Последний свежий ввод подтверждён')
  await room.until(()=>!actor().aiming,'Watchdog не сбросил прицеливание')
  const stopped=actor().x,stoppedTick=tick(),legacyStart=other().x
  await room.until(()=>tick()>=stoppedTick+4,'Нет тиков после watchdog')
  assert.equal(actor().x,stopped,'Watchdog не остановил движение')
  assert.ok(other().x>legacyStart,'Старый клиент потерял управление без heartbeat')
  modern.send({x:1,y:0,aiming:true,aimX:1,aimY:0,inputSeq:seq})
  modern.send({x:1,y:0,aiming:true,aimX:1,aimY:0})
  const staleTick=tick()
  await room.until(()=>tick()>=staleTick+4,'Нет тиков после старого ввода')
  assert.equal(actor().x,stopped);assert.equal(actor().aiming,false);assert.equal(ack(),seq)
  const previousSeq=seq
  pulse();timer=setInterval(pulse,80)
  await delay(450)
  await room.until(()=>ack()>previousSeq+2&&actor().aiming&&actor().x>stopped+.9,'Свежие heartbeat не поддерживают движение')
  clearInterval(timer);timer=undefined
  modern.send({x:0,y:0,run:false,slow:false,aiming:false,inputSeq:++seq})
  await room.until(()=>ack()===seq&&!actor().aiming,'Не принят нейтральный ввод')
  const released=actor().x,releasedTick=tick()
  await room.until(()=>tick()>=releasedTick+4,'Нет тиков после отпускания')
  assert.equal(actor().x,released)
  assert.equal(actor().light,false)
  modern.send({x:0,y:0,key:'KeyF'})
  await room.until(()=>actor().light,'Дискретная команда не выполнена')
  for(let i=0;i<3;i++)modern.send({x:0,y:0,inputSeq:++seq})
  await room.until(()=>ack()===seq,'Нейтральные heartbeat не подтверждены')
  assert.equal(actor().light,true,'Heartbeat повторил одиночную команду')
  modern.ws.close();legacy.ws.close()
 }finally{if(timer!==undefined)clearInterval(timer);await room.dispose()}
})
