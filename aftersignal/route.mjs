import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {unlinkSync,existsSync,writeFileSync,readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
const SAVE='test-'+randomUUID()+'-world.json'
let server
async function start(){
server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',FAST_TEST:'1',PORT:'5198',SAVE},windowsHide:true,stdio:['ignore','pipe','inherit']})
await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server stopped')})])
}
async function stop(){server.kill();await once(server,'exit')}
async function join(id,role){
 const socket=new WebSocket('ws://127.0.0.1:5198/play?id='+id+'&role='+role)
 socket.onmessage=e=>socket.world=JSON.parse(e.data)
 await once(socket,'message')
 return socket
}

const ids=[randomUUID(),randomUUID()]
const connect=()=>Promise.all(ids.map((id,i)=>join(id,i?'medic':'mechanic')))
function controller(s,i){
 const me=()=>s.world.players[ids[i]]
 const next=()=>once(s,'message',{signal:AbortSignal.timeout(3000)})
 async function send(x=0,y=0,key=undefined){
 s.send(JSON.stringify({x,y,key,run:true}))
 await next()
 }
 const use=(key='KeyE')=>send(0,0,key)
 async function go(x,y){
 for(let j=0;j<600;j++){
 const p=me(),dx=x-p.x,dy=y-p.y
 if(Math.hypot(dx,dy)<.34)return send()
 if(!p.cool&&s.world.mobs.some(z=>Math.hypot(z.x-p.x,z.y-p.y)<2.35))
 s.send(JSON.stringify({x:dx,y:dy,key:'hit'}))
 await send(dx,dy)
 }
 assert.fail(JSON.stringify({x,y,p:me()}))
 }
 async function path(...points){for(const [x,y] of points)await go(x,y)}
 async function visit(i){
 const {x,y}=s.world.sites[i]
 await go(x,y-7.5)
 if(!s.world.sites[i].open)await use()
 await go(x,y);await use();await go(x,y-8)
 }
 return {go,path,visit,use,me,next}
}
try{
 await start()
 const [a,b]=await connect()
 const {go,path,visit,use}=controller(a,0),m=controller(b,1)
 await use();await go(900,920);await use()
 await path([900,911],[919,921],[966,934]);await visit(2)
 await path([920,923],[912,928]);await use();assert.ok(a.world.fixed);await use()
 await Promise.all([ (async()=>{
 await path([921,921],[1009,955]);await use();await visit(3)
 await go(1009,955);await use();await go(1090,985);await use();await visit(4)
 await go(1090,985);await use();await path([1009,955],[919,921],[900,910]);await use()
 await go(900,920);await use();await use('Digit1');await use('Digit2')
 assert.ok(a.world.power&&a.world.radio&&a.world.fridge)
 })(),(async()=>{
 await m.path([900,910],[919,921],[979,933],[1009,955],[1090,985],[1090,996],[1093,996])
 await m.use();assert.equal(m.me().bag.clinic_12,1)
 await m.path([1090,996],[1090,985],[1009,955],[979,933],[919,921],[900,910],[900,920])
 await m.use()
 })()])
 await use();await m.next()
 for(const s of [a,b]){
 assert.ok(s.world.sent&&s.world.stored&&!s.world.spoiled)
 assert.equal(s.world.dead.length,0)
 }
 const before=a.world
 await stop();await start()
 const sockets=await connect()
 for(const {world:w} of sockets){
 assert.deepEqual(w.sites,before.sites)
 assert.ok(w.fixed&&w.power&&w.sent&&w.stored&&!w.spoiled&&w.charge>0)
 for(const id of ids)assert.deepEqual(w.players[id].bag,before.players[id].bag)
 }
 console.log('OK • два клиента, помощь в пути, доставка, эфир и аварийный рестарт',before.t)
}finally{
 if(server?.exitCode===null&&!server.killed)await stop()
 for(const f of [SAVE,SAVE+'.tmp'])if(existsSync(f))unlinkSync(f)
}
