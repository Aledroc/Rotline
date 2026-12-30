import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {weaponTurnStep} from '../combat/turning.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

const angular=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
test('Ствол WS · оба клиента видят ограниченный поворот на 180°',async()=>{
 const map=buildScene('training'),w=district('training',map),id=randomUUID(),other=randomUUID()
 w.players[id]=spawnHero(w,'mechanic');w.players[other]=spawnHero(w,'medic')
 Object.assign(w.players[id],{x:930,y:910,weaponYaw:0,aimYaw:0})
 w.players[id].motion.yaw=0
 Object.assign(w.players[other],{x:930,y:908});w.mobs=[];initialize(w,'turning-network')
 const room=await roomTest(w,5282),first:{t:number,yaw:number}[]=[],second:{t:number,yaw:number}[]=[]
 const inspect=(list:typeof first)=>(wire:string)=>{
  const packet=JSON.parse(wire),p=packet.players?.[id]
  if(p?.aiming&&angular(p.aimYaw,Math.PI)<.001)list.push({t:packet.t,yaw:p.weaponYaw})
 }
 try{
  const a=await room.join(id,'',inspect(first)),b=await room.join(other,'',inspect(second))
  a.send({x:0,y:0,aiming:true,aimX:1,aimY:0})
  await room.until(()=>a.world!.players[id].aiming&&angular(a.world!.players[id].weaponYaw,0)<.01,'Исходный прицел')
  a.send({x:0,y:0,aiming:true,aimX:-1,aimY:0})
  await room.until(()=>angular(b.world!.players[id].aimYaw,Math.PI)<.001&&angular(b.world!.players[id].weaponYaw,Math.PI)<.01,'Поворот завершён')
  assert.ok(first.some(v=>angular(v.yaw,Math.PI)>.3),'У стрелка виден неполный поворот')
  assert.ok(second.some(v=>angular(v.yaw,Math.PI)>.3),'У напарника виден неполный поворот')
  for(const list of [first,second])for(let i=1;i<list.length;i++){
   const dt=list[i].t-list[i-1].t
   assert.ok(dt>=0&&angular(list[i].yaw,list[i-1].yaw)<=dt*weaponTurnStep+1e-6)
  }
  const common=first.find(v=>second.some(q=>q.t===v.t))
  assert.ok(common)
  assert.ok(angular(common.yaw,second.find(v=>v.t===common.t)!.yaw)<1e-9)
 }finally{await room.dispose()}
})
