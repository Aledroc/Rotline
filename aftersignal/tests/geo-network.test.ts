import {readCheckpoint} from '../persistence/checkpoint-record.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join as path} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {OSM} from '../worldgen/catalog.ts'
import {decodeTiles,receiveTiles,type PackedTiles} from '../worldgen/sync.ts'
import {type World,doorRequest} from '../sim.ts'
import {bindScene,type Scene} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'

type Client={
 id:string,ws:WebSocket,scene?:Scene,w?:World,packet?:PackedTiles,bytes:number,boundary:number,conflict:number
}
async function waitFor(done:()=>unknown,label:string){
 const t=performance.now()
 while(!done()){
  if(performance.now()-t>15000)assert.fail(label)
  await delay(20)
 }
}
test('GEO-07 • четыре сокета, подтверждение ячеек, спор за дверь, перезапуск, неподготовленная суша',async()=>{
 const root=mkdtempSync(path(tmpdir(),'rotline-geo-'))
 const file=path(root,'world.json'),key=OSM[0].map.id
 const url='ws://127.0.0.1:5203/play?region='
 const players=[randomUUID(),randomUUID(),randomUUID(),randomUUID()]
 let server:ReturnType<typeof spawn>|undefined
 async function start(){
  const p=server=spawn(process.execPath,['server.ts'],{env:{...process.env,PORT:'5203',SAVE:file,SIM_ONLY:'1'},stdio:['ignore','pipe','inherit']})
  await Promise.race([once(p.stdout!,'data'),once(p,'exit').then(()=>{throw Error('server exit')})])
 }
 async function stop(){
  if(!server||server.exitCode!==null||server.killed)return
  const exit=once(server,'exit')
  server.kill()
  await exit
 }
 const send=(c:Client,data:object)=>c.ws.send(JSON.stringify(data))
 async function join(id:string,auto=true){
  const ws=new WebSocket(url+encodeURIComponent(key)+'&id='+id)
  const c:Client={id,ws,boundary:0,conflict:0,bytes:0}
  ws.onmessage=e=>{
   const msg=JSON.parse(String(e.data))
   if(msg.tiles){
    c.bytes+=Buffer.byteLength(e.data)
    c.packet=msg.tiles
    c.scene=receiveTiles(c.scene,decodeTiles(msg.tiles))
    if(auto)send(c,{type:'MapReady',serial:msg.tiles.serial})
   }else if(msg.boundary)c.boundary++
   else if(msg.conflict)c.conflict++
   else if(msg.players){bindScene(msg,c.scene!);c.w=msg}
  }
  await waitFor(()=>c.w,'Нет первого состояния')
  return c
 }
 try{
  await start()
  const wrong=new WebSocket(url+'0%2C0~rural&id='+players[0])
  const [closed]=await once(wrong,'close')
  assert.equal(closed.code,4002)
  const a=await join(players[0],false)
  const b=await join(players[1])
  const [c,d]=await Promise.all(players.slice(2).map(id=>join(id)))
  const all=[a,b,c,d]
  await waitFor(()=>all.every(c=>Object.values(c.w!.players).filter(p=>p.online).length===4),'Четыре героя')
  assert.ok(all.every(c=>c.packet?.warm.length===81&&c.bytes>0&&c.bytes<=8e6))
  const p=a.w!.players[a.id],s=a.w!.sites[0]
  send(a,{type:'MapReady',serial:999999})
  send(a,{x:s.x-p.x,y:s.y-p.y})
  await waitFor(()=>a.boundary,'Нет предупреждения о незагруженном месте')
  assert.equal(distance(p,a.w!.players[a.id]),0)
  send(a,{x:0,y:0})
  send(a,{type:'MapReady',serial:a.packet!.serial})
  const ref=doorRequest(a.w!,a.id)!
  assert.deepEqual(ref,doorRequest(b.w!,b.id))
  for(const q of [a,b])send(q,{x:0,y:0,key:'KeyE',door:ref})
  await waitFor(()=>all.every(c=>c.w!.sites[0].open)&&a.conflict+b.conflict===1,'Спор за дверь')
  assert.equal(a.w!.geo!.changes[ref.id].rev,1)
  send(a,{x:s.x-p.x,y:s.y-p.y})
  await waitFor(()=>distance(p,a.w!.players[a.id])>1,'Движение с подтверждённым пакетом')
  send(a,{x:0,y:0})
  const after=a.w!.t
  await waitFor(()=>all.every(c=>c.w!.t>after+2),'Синхронизация')
  await Promise.all(all.map(c=>{const wait=once(c.ws,'close');c.ws.close();return wait}))
  await stop()
  const state=readCheckpoint(file+'.'+key+'.world.json').state
  assert.ok(state.sites[0].open)
  assert.ok(!state.geo.plans&&!state.plans)
  await start()
  const resumed=await join(a.id)
  assert.deepEqual(resumed.w!.geo,state.geo)
  assert.deepEqual(resumed.w!.sites,state.sites)
  assert.equal(distance(resumed.w!.players[a.id],state.players[a.id]),0)
  resumed.ws.close()
  await once(resumed.ws,'close')
  console.log('Вадуц • 4 сокета, начальная геометрия на клиента',a.bytes,'байт без сжатия, сохранение',Buffer.byteLength(JSON.stringify(state)))
 }finally{await stop();rmSync(root,{recursive:true,force:true})}
})
