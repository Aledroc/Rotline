import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {unlinkSync,existsSync,writeFileSync,readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
const SAVE='test-'+randomUUID()+'-world.json'
let server
async function start(){
server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',PORT:'5197',SAVE},windowsHide:true,stdio:['ignore','pipe','inherit']})
await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server stopped')})])
}
async function stop(){server.kill();await once(server,'exit')}
async function join(id,key=""){
 const socket=new WebSocket('ws://127.0.0.1:5197/play?id='+id+'&region='+key)
 socket.conflicts=0
 socket.onmessage=e=>{const packet=JSON.parse(e.data);if(packet.conflict)socket.conflicts++;else socket.world=packet}
 await once(socket,'message')
 return socket
}
import {regions,revision} from './regions.ts'
const region='55.79,49.12'
const ids=[randomUUID(),randomUUID()]
const use=JSON.stringify({x:0,y:0,key:'KeyE'})
try{
await start()
const [a,b]=await Promise.all(ids.map(id=>join(id)))
for(const key of Object.keys(regions)){
 const client=await join(ids[0],key)
 const base=client.world.sites[0]
 assert.equal(client.world.players[ids[0]].x,base.x)
 assert.equal(client.world.players[ids[0]].y,base.y-5)
 client.send(use);await delay(160)
 assert.ok(client.world.sites[0].open)
 client.close()
}
const other=await join(ids[0],region)
assert.ok(other.world.region===region&&other.world.sites.length>5)
other.send(use)
await delay(180)
assert.ok(other.world.sites[0].open&&!a.world.sites[0].open)
other.close()
a.send(use)
await delay(160)
for(const s of [a,b])s.send(JSON.stringify({x:0,y:1}))
await delay(1350)
const loot=JSON.stringify({x:0,y:0,key:'KeyE',loot:{site:'laundry',revision:0}})
for(const s of [a,b]){s.send(JSON.stringify({x:0,y:0}));s.send(loot)}
await delay(180)
assert.equal(a.conflicts+b.conflicts,1)
a.send(loot);b.send(loot)
await delay(160)
assert.equal(a.conflicts+b.conflicts,3)
await delay(200)
for(const socket of [a,b])for(const id of ids)assert.ok(socket.world.players[id].y>918)
assert.deepEqual(JSON.parse(readFileSync(SAVE)).players[ids[0]].bag,a.world.players[ids[0]].bag)
assert.ok(a.world.sites[0].empty&&b.world.sites[0].empty)
assert.equal(Object.values(a.world.players).reduce((n,p)=>n+(p.bag.signal_01||0),0),1)
const extra=[randomUUID(),randomUUID()]
const [c,d]=await Promise.all(extra.map(id=>join(id)))
const fifth=new WebSocket('ws://127.0.0.1:5197/play?id='+randomUUID())
const [denied]=await once(fifth,'close')
assert.equal(denied.code,4001)
const previous=b.world.t
a.close()
await delay(200)
for(const socket of [b,c,d]){
 assert.ok(socket.world.t>previous&&!socket.world.players[ids[0]].online)
 assert.equal(Object.values(socket.world.players).filter(p=>p.online).length,3)
}
const again=await join(ids[0])
assert.deepEqual(again.world.players[ids[0]].bag,a.world.players[ids[0]].bag)
again.close();b.close();c.close();d.close()
await delay(200)
await stop()
await start()
for(const key of Object.keys(regions)){
 const client=await join(ids[0],key)
 assert.ok(client.world.sites[0].open)
 client.close()
}
const restored=await join(ids[0],region)
assert.ok(restored.world.sites[0].open&&!restored.world.sites[0].empty)
restored.close()
const r=await join(ids[0])
assert.ok(r.world.sites[0].empty&&r.world.sites[0].open)
assert.deepEqual(r.world.players[ids[0]].bag,a.world.players[ids[0]].bag)
r.close()
await delay(200)
await stop()
const fixture=JSON.parse(readFileSync(SAVE))
fixture.version=2
for(const z of fixture.mobs)z.hp=3
for(const p of Object.values(fixture.players))delete p.body
delete fixture.players[ids[0]].water
fixture.players[ids[1]].x=905
Object.assign(fixture,{power:true,charge:100,caseTaken:true,stored:true,cold:2,radio:true})
writeFileSync(SAVE,JSON.stringify(fixture))
await start()
const warm=await join(ids[0])
await delay(200)
assert.equal(warm.world.players[ids[0]].body.length,12)
assert.ok(warm.world.spoiled)
assert.ok(warm.world.players[ids[0]].water>99)
warm.send(JSON.stringify({key:'Digit1',x:0,y:0}))
await delay(200)
warm.send(use)
await delay(200)
assert.ok(warm.world.sent&&warm.world.spoiled)
warm.send(use)
await delay(200)
assert.ok(warm.world.campaign.antenna)
warm.close()
await delay(200)
await stop()
await start()
const back=await join(ids[0])
assert.ok(back.world.players[ids[0]].water<warm.world.players[ids[0]].water)
assert.ok(back.world.campaign.antenna)
assert.ok(back.world.sent&&back.world.spoiled&&back.world.charge<100)
back.close()
console.log('OK: два сокета, общий обыск, единственный приёмник и рестарт')
}finally{if(server?.exitCode===null&&!server.killed)await stop();for(const f of [SAVE,SAVE+'.'+region+'.world.json',...Object.keys(regions).map(key=>SAVE+'.'+key+'.'+revision+'.world.json')])for(const path of [f,f+'.tmp'])if(existsSync(path))unlinkSync(path)}


