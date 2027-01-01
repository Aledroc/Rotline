import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,rollDrops} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {deployTent} from '../inventory/tent.ts'
import {tentPoint,underTent} from '../inventory/tent-shape.ts'
import {underBed,bedPoint,bedComfort} from '../inventory/bedding-shape.ts'
import {playtest} from './playtest.mjs'
import {weatherAt} from '../survival/weather.ts'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()];world.mobs=[];world.t=115000;delete world.settlement.day;assert.ok(weatherAt(world.t,world.region,world.geo.seed,world.geo.climateProfile,world.geo.calendarStart).rain>.75)
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);Object.assign(world.players[id],{x:900-i*.35,y:908+i*.15,level:0,alertness:51})}
const s=initialize(world,'real-portable-bed');for(const id of ids)readyActor(world,id)
const tent=grant(world,ids[0],'camp_01');assert.equal(deployTent(world,ids[0],tent),'');const t=rootOf(s,tent),tentPose={...t.where,tentYaw:t.tentYaw};Object.assign(world.players[ids[0]],{...t.where})
const bed=grant(world,ids[0],'camp_02'),cover=grant(world,ids[1],'camp_14'),pillow=grant(world,ids[1],'home_02');rollDrops(world)
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.15){await v.page.bringToFront();const k=v.page.keyboard;await k.down('c');try{for(let i=0;i<65;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y);const next=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const key of next.keys)await k.down(key);await v.page.waitForTimeout(d>.6?130:65);for(const key of next.keys.slice().reverse())await k.up(key);await v.page.waitForTimeout(70)
 }assert.fail('walking to actual bedding failed '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await k.up('c')}}
async function select(v,rail,id){await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('[data-rail="'+rail+'"]').click();await v.page.locator('#kit [data-id="'+id+'"]').click()}
async function act(v,selector='#kitUse'){const start=v.receipts.length;await v.page.locator(selector).click();await v.wait(()=>v.receipts.length>start,'actual bedding action',10000);return v.receipts.at(-1)}
await playtest({world,port:5295,production:true},async({open,read,restart})=>{
 const a=await open('bedding-owner',ids[0]),b=await open('bedding-partner',ids[1]);await select(a,0,bed.id);await a.shot('bedding-packed');assert.equal((await act(a)).code,'OK');const state=read().store,root=rootOf(state,state.items[bed.id]);assert.equal(root.object,'portable-bed');assert.equal(root.contents[0],bed.id);assert.ok(underTent(tentPose,root.where));const pose={...root.where,bedding:{kind:'camp_02',yaw:root.bedYaw,blanket:false,pillow:false}}
 await a.page.keyboard.press('i');await steer(a,bedPoint(pose,0,.98),.12);await a.wait(p=>!underBed(pose,p,.07),'builder leaves actual bed');await steer(b,bedPoint(pose,0,-.70),.12);await select(b,0,cover.id);assert.equal((await act(b)).code,'OK');await select(b,0,pillow.id);assert.equal((await act(b)).code,'OK');assert.deepEqual(read().store.roots[root.id].contents,[bed.id,cover.id,pillow.id]);await b.page.keyboard.press('i')
 await steer(a,pose);await select(a,1,bed.id);assert.match(await a.page.locator('#kitDetail').textContent(),/96%/);await a.shot('bedding-real-quality');const before=a.me.alertness;assert.equal((await act(a,'[data-bed-sleep=true]')).code,'OK');await a.wait(p=>p.wake>0&&p.alertness>before,'actual sleep raises alertness',10000);await a.page.keyboard.press('i');await a.page.mouse.move(640,350);for(let i=0;i<6;i++)await a.page.mouse.wheel(0,-100);await a.shot('bedding-sleeper-under-tent')
 await select(b,1,bed.id);assert.match((await act(b)).message,/освободите постель/);await b.page.keyboard.press('i');await a.page.bringToFront();await a.page.keyboard.down('s');await a.wait(p=>!p.wake,'movement wakes sleeper');await a.page.keyboard.up('s');await steer(a,bedPoint(pose,0,.98),.12);await a.wait(p=>!underBed(pose,p,.07),'bed actually cleared')
 const sockets=[0,0],frames=[a.frames,b.frames];for(const [i,v] of [a,b].entries())v.page.on('websocket',socket=>{if(new URL(socket.url()).pathname==='/play')sockets[i]++});await restart();for(const [i,v] of [a,b].entries())await v.wait((_,w)=>sockets[i]>0&&v.frames>frames[i]&&w.drops.some(d=>d.id===root.id&&d.bedding?.blanket&&d.bedding?.pillow),'same three physical components after restart',25000)
 if(underBed(pose,a.me,.07))await steer(a,bedPoint(pose,0,.98),.12);await a.wait(p=>!underBed(pose,p,.07),'restored position leaves bed');await select(b,1,pillow.id);assert.equal((await act(b)).code,'OK');assert.ok(!read().store.roots[root.id].contents.includes(pillow.id));await select(b,1,bed.id);assert.equal((await act(b)).code,'OK');const final=read().store;assert.equal(final.roots[root.id].bedYaw,undefined);assert.deepEqual(final.roots[root.id].contents,[bed.id,cover.id]);assert.ok(final.items[pillow.id]);assert.ok(verify(final));assert.equal(Object.values(final.items).filter(x=>[bed.id,cover.id,pillow.id].includes(x.id)).length,3)
 console.log('Actual two profiles: same bed deployed under real tent, pillow/blanket moved by partner, 96% quality, real sleeping recovery and lying portrait in rain, occupied fold rejected, movement wakes, all three IDs after restart, detach and fold without duplicates.')
})
