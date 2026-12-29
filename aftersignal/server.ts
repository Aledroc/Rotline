import {weapon} from './reload.ts'
import {campaign,dropCargo} from './campaign.ts'
import {regions,revision} from './regions.ts'
import {createServer} from 'node:http'
import {existsSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {WebSocketServer} from 'ws'
import {createServer as vite} from 'vite'
import {locationKey} from "./earth.ts"
import {give,answer,body,lootRequest,district,checkLots,needs,spawnHero,stepRoom,action,cfg,type Input,type World} from './sim.ts'
const app=process.env.SIM_ONLY?undefined:await vite({server:{fs:{deny:['**/*.osm.pbf','**/*world.json*','**/.env*','**/.git/**']},middlewareMode:true,hmr:false,ws:{port:Number(process.env.PORT||5173)+10000,host:'127.0.0.1'}},appType:'spa'})
const server=createServer(app?.middlewares)
const sockets=new WebSocketServer({server,path:'/play',maxPayload:1024})
function room(key:string){
const base=process.env.SAVE||'world.json'
const file=key?base+'.'+key+(regions[key]?'.'+revision:'')+'.world.json':base
const journal=file+'.wal'
const latest=existsSync(journal)&&(!existsSync(file)||JSON.parse(readFileSync(journal,'utf8')).t>=JSON.parse(readFileSync(file,'utf8')).t)?journal:file
const w:World=existsSync(latest)?JSON.parse(readFileSync(latest,'utf8')):district(key)
w.exchange??=0;w.offers=[]
if(w.version===1){
 Object.assign(w,{version:2,caseTaken:w.sites[4].empty,stored:w.sent,spoiled:false,cold:18000,charge:w.power?600:0,fridge:w.power,radio:w.power})
 if(w.sent)for(const p of [...Object.values(w.players),...w.dead])for(const k of ['clinic_05','clinic_06','clinic_12'])delete p.bag[k]
}
if(w.version===2){
 for(const p of Object.values(w.players))Object.assign(p,needs())
 w.version=3
}
if(w.version===3){
 for(const p of Object.values(w.players))p.body=body()
 w.version=4
}
if(w.version===4){w.campaign=campaign();w.version=5}
if(w.version===5){for(const z of w.mobs)z.hp=Math.ceil(z.hp*100/3);w.version=6}
if(w.version===6){
 for(const p of Object.values(w.players)){
 const ammo=p.ammo
 const inserted=!!ammo&&!!p.bag.ammo_08
 if(inserted)p.bag.ammo_08--
 Object.assign(p,weapon(),{ammo,chamber:ammo>0,inserted})
 }
 w.version=7
}
if(w.version===7){
 // Старый общий резерв не имел владельца. Возвращаем его на склад.
 const legacy=w.campaign as typeof w.campaign & {reserve?:boolean}
 delete legacy.reserve
 legacy.reserveUsed=false
 w.version=8
}
if(w.version!==cfg.version)throw Error('Несовместимый мир')
for(const p of Object.values(w.players)){p.online=false;p.wake=0;p.alertness??=100}
dropCargo(w,w.campaign.carrier)
w.driver=''
w.lamps??=false
w.region??=''
checkLots(w)
function spawn(role:string){
 const p=spawnHero(w,role)
 p.x+=([0,-1.15,1.15,0][inputs.size]||0)
 if(inputs.size===3)p.y+=.9
 return p
}
const inputs=new Map<string,Input>()
function commit(path:string){
 writeFileSync(path+'.tmp',JSON.stringify(w),{flush:true})
 renameSync(path+'.tmp',path)
}
function save(){
 commit(file)
 if(existsSync(journal))unlinkSync(journal)
}
let dirty=false
const clients=new Set<import('ws').WebSocket>()
function join(ws:import('ws').WebSocket,req:import('node:http').IncomingMessage){
 const url=new URL(req.url!,'http://localhost'),id=url.searchParams.get('id')||''
 if(!/^[a-f0-9-]{36}$/.test(id)||inputs.has(id)||inputs.size>=4){ws.close(4001);return}
 const p=w.players[id]??=spawn(url.searchParams.get('role')==='medic'?'medic':'mechanic')
 clients.add(ws)
 p.online=true
 inputs.set(id,{x:0,y:0,run:false,slow:false})
 let last=-1
 ws.on('message',raw=>{
 try{
 const {x,y,run,slow,key,loot,head,item,serial}=JSON.parse(raw.toString())
 if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)+Math.abs(y)>10000)return
 if(key==='KeyP'){if(last!==w.t&&typeof item==='string'){give(w,id,item);last=w.t}return}
 if(key==='KeyY'||key==='KeyN'){
 if(!inputs.get(id)?.run&&answer(w,id,serial,key==='KeyY')){
 try{commit(journal)}catch(err){console.error(err);process.exit(1)}
 }
 return
 }
 if(key==='KeyE'&&loot){
 const expected=lootRequest(w,id)
 if(!expected||expected.site!==loot.site||expected.revision!==loot.revision){
 ws.send(JSON.stringify({conflict:true}));return
 }
 }
 if(key){if(last!==w.t){action(w,id,key,{x,y},head===true);dirty=true;last=w.t}}
 else inputs.set(id,{x,y,run:!!run,slow:!!slow})
 }catch{return}
 })
 ws.on('close',()=>{clients.delete(ws);inputs.delete(id);p.online=false;p.wake=0;w.offers=w.offers.filter(o=>o.from!==id&&o.to!==id);dropCargo(w,id);if(w.driver===id)w.driver='';save();if(!clients.size)rooms.delete(key)})
}
function step(){
 if(!inputs.size)return
 const prev=w.t
 stepRoom(w,inputs)
 if(dirty||Math.floor(prev/20)!==Math.floor(w.t/20)){save();dirty=false}
 const msg=JSON.stringify(w)
 for(const ws of clients)if(ws.readyState===1&&ws.bufferedAmount<65536)ws.send(msg)

}
return {join,step}
}

const rooms=new Map<string,ReturnType<typeof room>>()
sockets.on('connection',(ws,req)=>{
 const key=new URL(req.url!,'http://localhost').searchParams.get('region')||''
 if(key&&!Object.hasOwn(regions,key)){
 const [a,b]=key.split(',').map(Number)
 if(key.length>24||locationKey(a,b)!==key){ws.close(4002);return}
 }
 if(!rooms.has(key))rooms.set(key,room(key))
 rooms.get(key)!.join(ws,req)
})
setInterval(()=>{for(const r of rooms.values())r.step()},process.env.SIM_ONLY && process.env.FAST_TEST ? 6 : 1000/cfg.hz)
server.listen(Number(process.env.PORT||5173),'127.0.0.1',()=>console.log('После сигнала • http://127.0.0.1:'+ (process.env.PORT||5173)))
