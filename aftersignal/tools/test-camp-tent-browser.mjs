import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,rollDrops} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {tentPlacement} from '../inventory/tent.ts'
import {underTent,tentPoint} from '../inventory/tent-shape.ts'
import {playtest} from './playtest.mjs'
import {weatherAt} from '../survival/weather.ts'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[];world.t=115000;delete world.settlement.day;assert.ok(weatherAt(world.t,world.region,world.geo.seed,world.geo.climateProfile,world.geo.calendarStart).precip>.75)
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);Object.assign(world.players[id],{x:900-i*.35,y:908+i*.15,level:0});world.players[id].vital.wet=40}
const stock=initialize(world,'browser-real-tent');for(const id of ids)readyActor(world,id)
const tent=grant(world,ids[0],'camp_01');rollDrops(world);assert.ok(tentPlacement(world,ids[0]))
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.22){await v.page.bringToFront();const k=v.page.keyboard;await k.down('c');try{for(let i=0;i<65;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y);const next=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const key of next.keys)await k.down(key);await v.page.waitForTimeout(d>.6?130:65);for(const key of next.keys.slice().reverse())await k.up(key);await v.page.waitForTimeout(70)
 }assert.fail('real walking could not reach shelter '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await k.up('c')}}
async function select(v,rail){await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('[data-rail="'+rail+'"]').click();await v.page.locator('#kit [data-id="'+tent.id+'"]').click()}
async function act(v,locator,timeout=10000){const start=v.receipts.length;await locator.click();await v.wait(()=>v.receipts.length>start,'actual tent action',timeout);return v.receipts.at(-1)}
await playtest({world,port:5294,production:true},async({open,read,restart})=>{
 const a=await open('shelter-builder',ids[0]),b=await open('shelter-partner',ids[1]);await select(a,0);await a.shot('tent-packed-ui');assert.equal((await act(a,a.page.locator('#kitUse'))).code,'OK')
 const saved=read().store,root=rootOf(saved,saved.items[tent.id]);assert.equal(root.object,'camp-shelter');const pose={...root.where,tentYaw:root.tentYaw};assert.ok(!underTent(pose,a.me));await a.page.keyboard.press('i');await a.page.mouse.move(640,350);for(let i=0;i<6;i++)await a.page.mouse.wheel(0,-100);await a.shot('tent-world-deployed')
 await steer(b,pose);await b.wait(p=>underTent(pose,p),'partner actually moves inside');const before=[a.me.vital.wet,b.me.vital.wet];await b.wait(p=>p.vital.wet<before[1]-.12,'real drying under shared cover',9000);assert.ok(a.me.vital.wet>before[0]);await b.shot('tent-partner-inside')
 await select(a,1);await a.shot('tent-deployed-ui');const blocked=await act(a,a.page.locator('#kitUse'));assert.match(blocked.message,/освободите палатку/);assert.notEqual(blocked.code,'OK');await a.page.keyboard.press('i')
 await select(b,1);const sleep=await act(b,b.page.locator('[data-tent-sleep=true]'));assert.equal(sleep.code,'OK');await b.wait(p=>p.wake>0,'actual existing sleep state');await b.page.keyboard.press('i');await b.page.keyboard.down('s');await b.wait(p=>!p.wake,'moving interrupts sleep');await b.page.keyboard.up('s');await steer(b,tentPoint(pose,1.5,0),.10);await b.wait(p=>!underTent(pose,p,.05),'partner actually leaves tent')
 const sockets=[0,0],frames=[a.frames,b.frames];for(const [i,v] of [a,b].entries())v.page.on('websocket',socket=>{if(new URL(socket.url()).pathname==='/play')sockets[i]++})
 await restart();for(const [i,v] of [a,b].entries())await v.wait((_,w)=>sockets[i]>0&&v.frames>frames[i]&&w.drops.some(d=>d.id===root.id&&d.tentYaw!==undefined),'same tent after restart',25000)
 assert.equal(read().store.items[tent.id].parent,root.id);assert.ok(verify(read().store));if(underTent(pose,b.me,.05))await steer(b,tentPoint(pose,1.5,0),.10);await b.wait(p=>!underTent(pose,p,.05),'clear footprint after restored position');assert.ok(!underTent(pose,a.me,.05));await select(a,1);assert.equal((await act(a,a.page.locator('#kitUse'))).code,'OK');await a.wait(()=>read().store.roots[root.id].tentYaw===undefined,'folded same physical tent');await a.page.locator('#kit [data-id="'+tent.id+'"]').click();assert.equal((await act(a,a.page.locator('#kitUse'))).code,'OK');const state=read().store;assert.equal(rootOf(state,state.items[tent.id]).owner,ids[0]);assert.ok(verify(state));assert.equal(Object.values(state.items).filter(v=>v.id===tent.id).length,1)
 console.log('Tent: actual 2 profiles, same physical ID deployed and drawn, partner wetness fell while outside profile rose, fold rejected while occupied, native sleep + movement wake, restart and fold/retrieve same ID, no duplication.')
})
