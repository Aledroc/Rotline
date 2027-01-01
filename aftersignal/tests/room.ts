import {readCheckpoint} from '../persistence/checkpoint-record.ts'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join as path} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import type {HealthView} from '../survival/aid.ts'
import type {Sheet} from '../characters/growth.ts'
import type {World} from '../sim.ts'
import type {InventoryView,Receipt} from '../inventory/model.ts'

/** Actual WS clients and a disposable copy of a save. Server restarts do not drain commands. */
export async function roomTest(world:World,port:number,options:{newWorld?:boolean}={}){
 const dir=mkdtempSync(path(tmpdir(),'rotline-world-')),base=path(dir,'save.world.json')
 const key=world.region,file=key?base+'.'+key+'.world.json':base
 if(!options.newWorld)writeFileSync(file,JSON.stringify(world))
 let proc:ReturnType<typeof spawn>|undefined
 const errors:string[]=[]
 const read=()=>readCheckpoint(file).state as World
 async function start(){
  const p=proc=spawn(process.execPath,['server.ts'],{env:{...process.env,PORT:String(port),SAVE:base,SIM_ONLY:'1'},stdio:['ignore','pipe','pipe']})
  p.stderr!.on('data',data=>errors.push(String(data)))
  await Promise.race([once(p.stdout!,'data'),once(p,'exit').then(()=>{throw Error(errors.join('\n')||'Server closed')})])
 }
 async function stop(){
  if(!proc||proc.exitCode!==null||proc.killed)return
  const exit=once(proc,'exit')
  proc.kill('SIGKILL')
  await exit
 }
 async function until(fn:()=>unknown,label:string){
  const limit=performance.now()+12000
  while(!fn()){
   assert.deepEqual(errors,[])
   if(performance.now()>limit)assert.fail(label)
   await delay(12)
  }
 }
 async function join(id:string,query='',inspect?:(wire:string)=>void){
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?region='+encodeURIComponent(key)+'&id='+id+query)
  const send=(packet:object)=>ws.send(JSON.stringify(packet))
  const c={id,ws,send,health:undefined as HealthView|undefined,sheet:undefined as Sheet|undefined,world:undefined as World|undefined,view:undefined as InventoryView|undefined,receipts:[] as Receipt[],
   receipt:(key:string)=>c.receipts.find(v=>v.commandId===key),open:async()=>{
    send({type:'Inventory',open:true})
    await until(()=>c.view,'Нет инвентаря')
   }}
  ws.onmessage=e=>{
   const packet=JSON.parse(String(e.data))
   if(packet.tiles)send({type:'MapReady',serial:packet.tiles.serial})
   else {
    inspect?.(String(e.data))
    if(packet.players)c.world=packet
    if(packet.health)c.health=packet.health
    if(packet.sheet)c.sheet=packet.sheet
    if(packet.inventory)c.view=packet.inventory
    if(packet.receipt)c.receipts.push(packet.receipt)
   }
  }
  await until(()=>c.world,'Нет первого состояния у '+id)
  return c
 }
 await start()
 return {join,read,until,restart:async()=>{await stop();await start()},dispose:async()=>{
  await stop()
  rmSync(dir,{recursive:true,force:true})
  assert.deepEqual(errors,[])
 }}
}
