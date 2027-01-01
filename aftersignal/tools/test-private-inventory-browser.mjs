import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {playtest} from './playtest.mjs'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {initialize} from '../inventory/state.ts'
import {grant,carrying,refresh} from '../inventory/actors.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[]
const room=floorOf(scene,scene.plans.get(world.sites[4].plan)),cart=room.fixtures.find(v=>v.kind==='trolley'),target=cart.stand
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
const far=Array.from({length:32},(_,i)=>{const a=i*Math.PI/16;return {x:target.x+Math.cos(a)*3.1,y:target.y+Math.sin(a)*3.1,level:target.level??0}}).find(p=>clear(world,p)&&traversable(scene,world,p,target,'walk'))
assert(far,'existing native hospital room has actual remote safe position and a walkable approach')
for(const [i,id] of ids.entries()){const p=world.players[id]=spawnHero(world,i?'mechanic':'medic',i);Object.assign(p,i?far:target)}
const s=initialize(world,'browser-exact-private-inventory'),cup=grant(world,ids[0],'camp_06'),remote=grant(world,ids[1],'power_05'),pack=carrying(s,ids[0],'carry_01')
for(const id of ids)refresh(world,id)
const semantic=v=>JSON.stringify({...v,rev:0})
const watch=rows=>async page=>page.on('websocket',ws=>{
 if(new URL(ws.url()).pathname!=='/play')return
 let tick=-1
 ws.on('framereceived',({payload})=>{const p=JSON.parse(payload.toString());if(Number.isSafeInteger(p.snapshotTick))tick=p.snapshotTick;else if(Number.isSafeInteger(p.t)&&p.players)tick=p.t;if(p.inventory)rows.push({tick,rev:p.inventory.rev,semantic:semantic(p.inventory),bytes:Buffer.byteLength(payload)})})
})
async function steer(v,q){
 await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur())
 const kb=v.page.keyboard;await kb.down('c')
 try{for(let i=0;i<60;i++){
  const dx=q.x-v.me.x,dy=q.y-v.me.y,d=Math.hypot(dx,dy);if(d<.22)return
  const dot=e=>(e.x*dx+e.y*dy)/Math.hypot(e.x,e.y),next=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
  for(const key of next.keys)await kb.down(key);await v.page.waitForTimeout(d>.6?120:60);for(const key of next.keys.slice().reverse())await kb.up(key);await v.page.waitForTimeout(60)
 }assert.fail('native real approach '+JSON.stringify({target:q,actual:v.me}))}finally{await kb.up('c')}
}
await playtest({world,port:5499,production:true},async({open,read})=>{
 const aRows=[],bRows=[],a=await open('exact-private-a',ids[0],{beforeGoto:watch(aRows)}),b=await open('exact-private-b',ids[1],{beforeGoto:watch(bRows)})
 const bag=async(v)=>{await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor();await v.wait(()=>v.inventory,'actual private inventory')}
 const pick=(v,d)=>v.page.locator('#kit [data-id="'+d.id+'"]').click()
 const click=(v,label)=>v.page.locator(label==='На землю'?'#kitDetail button':'#kit button').filter({hasText:label}).first().click()
 const command=async(v,label,code='OK')=>{const n=v.receipts.length;await click(v,label);await v.wait(()=>v.receipts.length>n,'actual native '+label);const r=v.receipts.at(-1);assert.equal(r.code,code,JSON.stringify(r));await v.wait(()=>v.inventory.rev>=r.state&&!v.inventory.work,'actual private refresh '+label);return r}
 await bag(a);await bag(b);await a.wait(p=>distance(p,b.me)>2.8,'actual separated actors')
 assert(!a.inventory.items.some(v=>v.id===remote.id))
 // No input/interaction on A. B really changes its own private inventory.
 // The native panel for A is visibly open. Observe actual full packets, not
 // invented samples or an arbitrary global revision stamp.
 await b.page.bringToFront();await pick(b,remote)
 await b.page.waitForTimeout(650)
 const before=aRows.length,t=a.world.t,old=a.inventory.rev,receipt=await command(b,'На землю')
 assert(receipt.state>old,'actual unrelated ledger revision advanced')
 await a.wait((_,w)=>w.t>=t+45&&a.inventory.rev>=receipt.state,'bounded fresh scalar keepalive',8000)
 const idle=aRows.slice(before),duplicates=idle.slice(1).filter((r,i)=>r.semantic===idle[i].semantic)
 assert(idle.length>=1&&idle.length<14,'bounded private view still refreshed but no 5Hz unchanged spam: '+JSON.stringify(idle.map(r=>[r.tick,r.rev])))
 assert(duplicates.every(r=>{const i=idle.indexOf(r);return r.tick-idle[i-1].tick>=16}),'unchanged native complete view only on bounded keepalive')
 assert(!a.inventory.items.some(v=>v.id===remote.id),'unrelated private item never leaks')
 const remoteStock=read().store;assert.equal(rootOf(remoteStock,remoteStock.items[remote.id]).kind,'ground')
 await a.page.bringToFront();await pick(a,cup);await a.page.locator('#kitDest').selectOption(pack.id)
 const moved=await command(a,'Перенести')
 assert.equal(a.inventory.items.find(v=>v.id===cup.id).parent,pack.id,'own actual physical transfer refreshes immediately')
 await a.shot('actual-private-inventory-owned-transfer')
 // B walks a genuine approach to the same actual searchable trolley.
 await b.page.bringToFront();await b.page.keyboard.press('i');await steer(b,target);await bag(b)
 await a.page.bringToFront();await command(a,'Осмотреть · Перевязочная тележка · Полка')
 const tray=()=>a.inventory.roots.find(r=>r.object===cart.id&&r.opened)
 await a.wait(()=>tray()?.contents.length,'actual shared opened shelf')
 const item=tray().contents[0]
 await b.wait(()=>b.inventory.items.some(v=>v.id===item),'other native profile sees the same shelf')
 // Use actual two native UI selections and two authoritative requests with
 // exactly the same previously observed physical revision.
 await Promise.all([a,b].map(async v=>{await v.page.keyboard.press('x');await pick(v,{id:item})}))
 const counts=[a.receipts.length,b.receipts.length]
 await Promise.all([a,b].map(v=>click(v,/^Забрать$/)))
 await Promise.all([a,b].map((v,i)=>v.wait(()=>v.receipts.length>counts[i],'actual shared stale result')))
 const results=[a,b].map(v=>v.receipts.at(-1))
 assert.deepEqual(results.map(r=>r.code).sort(),['OK','STALE_CONTAINER'])
 await Promise.all([a,b].map((v,i)=>v.wait(()=>v.inventory.rev>=results[i].state&&!v.inventory.work,'actual exact private receipt refresh')))
 const durable=read().store;assert(verify(durable));assert.equal(Object.values(durable.items).filter(v=>v.id===item).length,1)
 await a.page.bringToFront();await a.shot('actual-private-inventory-shared-receipt')
 const prior=aRows.length,oldWorld=a.frames;await a.page.reload();await a.page.locator('#enter').waitFor();await a.enter();await bag(a);await a.wait(()=>a.frames>oldWorld&&aRows.length>prior,'actual reconnect initial private frame')
 assert.equal(a.inventory.items.find(v=>v.id===cup.id).parent,pack.id)
 console.log('ROTLINE_PRIVATE_BROWSER '+JSON.stringify({separation:distance(far,target),idleTicks:idle.at(-1)?.tick-t,idlePackets:idle.length,identicalKeepalives:duplicates.length,unrelatedRevision:receipt.state,ownRevision:moved.state,stale:results.map(r=>r.code),actualReconnect:true,privateLeak:false}))
})
