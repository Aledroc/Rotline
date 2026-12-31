import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {followStock,populate} from '../infected/origin.ts'
import {grant} from '../inventory/actors.ts'
import {readyActor} from '../inventory/state.ts'
import {snapshotReader} from '../network/snapshots.ts'
const root=mkdtempSync(join(tmpdir(),'rotline-multiroom-')),base=join(root,'world.json'),port=5217
const cohorts=[{key:'training',count:64,c: {x:1013.7,y:971,level:0},crowd:120},{key:'47.14,9.52~forest',count:4,crowd:20},{key:'47.15,9.53~rural',count:4,crowd:20}]
for(const group of cohorts){
 const scene=buildScene(group.key),w=district(group.key,scene),c=group.c??{...scene.map.spawn[0],level:0}
 group.ids=Array.from({length:group.count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
 const cells=[];for(let y=c.y-8;y<=c.y+8;y+=.8)for(let x=c.x-8;x<=c.x+8;x+=.8){const p={x,y,level:0};if(clear(w,p))cells.push(p)}
 assert.ok(cells.length>=group.count)
 for(const [i,id] of group.ids.entries()){const p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i);Object.assign(p,cells[i]);readyActor(w,id);grant(w,id,'ranged_01');grant(w,id,'ammo_08')}
 const mobCells=[];for(let y=c.y-14;y<=c.y+14;y+=.8)for(let x=c.x-14;x<=c.x+14;x+=.8){const p={x,y,level:0};if(Math.hypot(x-c.x,y-c.y)>3&&clear(w,p))mobCells.push(p)}
 assert.ok(mobCells.length>=group.crowd)
 const mobs=[];for(let i=0;i<group.crowd;i++){const m=w.mobs[i]??{...mobCells[i],hp:100,cool:0};Object.assign(m,mobCells[i]);if(m.lootRoot)followStock(w,m);else populate(w,m,'resident');m.sight={yaw:Math.atan2(c.y-m.y,c.x-m.x),progress:{}};m.heard={...c,until:1000,seq:0};mobs.push(m)}w.mobs=mobs
 writeFileSync(base+'.'+group.key+'.world.json',JSON.stringify(w))
}
const server=spawn(process.execPath,['server.ts'],{env:{...process.env,SIM_ONLY:'1',FAST_TEST:'',ROTLINE_PROFILE:'1',PORT:String(port),SAVE:base},stdio:['ignore','pipe','inherit']})
const profiles=[],sockets=[],pulses=[];let buf='',started=0
const ready=new Promise((resolve,reject)=>{server.stdout.on('data',v=>{buf+=v;for(let at;(at=buf.indexOf('\n'))!==-1;){const l=buf.slice(0,at);buf=buf.slice(at+1);if(l.includes('http://127.0.0.1:'))resolve();if(l.startsWith('ROTLINE_PROFILE '))profiles.push(JSON.parse(l.slice(16)))}});server.once('exit',code=>reject(Error('server exit '+code)))})
const quant=(a,q)=>{const s=a.slice().sort((x,y)=>x-y);return Math.round((s[Math.max(0,Math.ceil(q*s.length)-1)]??0)*100)/100}
try{
 await Promise.race([ready,delay(15000,undefined,{ref:false}).then(()=>{throw Error('startup timeout')})])
 for(const group of cohorts){group.stats=[];for(const id of group.ids){
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/play?region='+encodeURIComponent(group.key)+'&id='+id+'&snapshot=1&control=2'+(process.env.ROTLINE_PROFILE_FLOW==='1'?'&flow=1':''));sockets.push(ws)
  const s={frames:0,ack:0,seq:0,last:0,gaps:[],rtts:[],sent:new Map(),resyncs:0};group.stats.push(s)
  let resolveJoined;const joined=new Promise(resolve=>resolveJoined=resolve)
  const read=snapshotReader(()=>{s.resyncs++;ws.send(JSON.stringify({type:'SnapshotRefresh'}))})
  ws.on('message',raw=>{let packet=JSON.parse(raw.toString());if(packet.tiles){ws.send(JSON.stringify({type:'MapReady',serial:packet.tiles.serial}));return}if(packet.snapshotV1===1)packet=read.read(packet);if(packet?.players){resolveJoined();s.lastTick=packet.t}if(!packet?.players||!started||performance.now()<started+1000)return;const now=performance.now();s.frames++;if(s.last)s.gaps.push(now-s.last);s.last=now;const seq=packet.inputAck??0;if(seq>s.ack){const sent=s.sent.get(seq);if(sent)s.rtts.push(now-sent);s.ack=seq;for(const n of s.sent.keys())if(n<=seq)s.sent.delete(n)}})
  await Promise.race([once(ws,'open'),delay(15000,undefined,{ref:false}).then(()=>{throw Error('connect timeout')})]);if(id===group.ids[0])await Promise.race([joined,delay(15000,undefined,{ref:false}).then(()=>{throw Error('join frame timeout')})]);pulses.push(setInterval(()=>{if(ws.readyState!==1)return;const seq=++s.seq;s.sent.set(seq,performance.now());while(s.sent.size>128)s.sent.delete(s.sent.keys().next().value);ws.send(JSON.stringify({x:0,y:0,run:false,slow:false,viewRadius:256,inputSeq:seq,...(process.env.ROTLINE_PROFILE_FLOW==='1'&&s.lastTick!==undefined?{frameAck:s.lastTick}:{})}))},100))
 }}
 started=performance.now();await delay(8500)
 const result=cohorts.map(g=>({region:g.key,count:g.count,framesMin:Math.min(...g.stats.map(s=>s.frames)),gapP95:quant(g.stats.flatMap(s=>s.gaps),.95),gapP99:quant(g.stats.flatMap(s=>s.gaps),.99),ackP95:quant(g.stats.flatMap(s=>s.rtts),.95),ackCount:g.stats.reduce((n,s)=>n+s.rtts.length,0),resyncs:g.stats.reduce((n,s)=>n+s.resyncs,0)}))
 console.log('ROTLINE_MULTIROOM '+JSON.stringify({complete:result.every(s=>s.framesMin>20&&s.ackCount>20),result,profiles:profiles.filter(p=>p.activeRooms===3),flow:process.env.ROTLINE_PROFILE_FLOW??'0'}))
 // Heavy 72-client diagnosis must report incomplete delivery and still run the second arm; never label it sustainable.
 assert.ok(result.every(s=>s.framesMin>5&&s.ackCount>20),'each real room must deliver measurable traffic')
}finally{for(const t of pulses)clearInterval(t);for(const ws of sockets)ws.close();await delay(250);server.kill();if(server.exitCode===null)await once(server,'exit');rmSync(root,{recursive:true,force:true})}
