import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {roadRearGlassFixture} from '../tests/road-rear-glass-fixture.ts'
import {vanHeadlightFixture} from '../tests/van-headlight-fixture.ts'
import {roadMuffler,vanMuffler,mufflerDef} from '../worldgen/vehicle-exhaust.ts'
import {roadMufflerReach,vanMufflerReach,exhaustServicePoint} from '../inventory/muffler-service.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {clear} from '../sim.ts'
import {traversable} from '../worldgen/scene.ts'
import {grant,owned,personal,refresh} from '../inventory/actors.ts'
import {issue,verify} from '../inventory/ledger.ts'
import {engineSamples} from '../sound/scene-sfx.ts'
import {playtest} from './playtest.mjs'
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.16){await v.page.bringToFront();const kb=v.page.keyboard;await kb.down('c');try{for(let i=0;i<80;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),n=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const a of n.keys)await kb.down(a);await v.page.waitForTimeout(d>.6?130:65);for(const a of n.keys.slice().reverse())await kb.up(a);await v.page.waitForTimeout(70)
 }assert.fail('native real service route unreachable '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await kb.up('c')}}
async function shot(x,name){await x.page.bringToFront();await x.page.waitForTimeout(150);await x.shot(name)}
const state=(w,id)=>w.roadVehicles.find(v=>v.id===id)
function donor(w,id,def,condition){const s=w.store;if(!owned(s,id,'tools_04').length)grant(w,id,'tools_04');const v=issue(s,personal(s,id,'hands'),def);v.durability=condition;refresh(w,id);return v}
const ids=[randomUUID(),randomUUID()],{world,a:car,b:truck}=roadRearGlassFixture(ids,'hatchback'),s=world.store,oldA=roadMuffler(s,car),oldB=roadMuffler(s,truck);oldA.durability=0;oldB.durability=20
const ds=[donor(world,ids[0],mufflerDef(car.kind),94),donor(world,ids[1],mufflerDef(truck.kind),91)];assert.ok(roadMufflerReach(world,ids[0],car)&&roadMufflerReach(world,ids[1],truck)&&verify(s))
await playtest({world,port:5410,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('exhaust-compact',ids[0]),b=await open('exhaust-heavy',ids[1]);await a.wait((_,w)=>state(w,car.id).exhaustNoise===1.8&&state(w,truck.id).exhaustNoise>1,'actual independent fitted mufflers')
 for(const [x,v,old,i] of [[a,car,oldA,0],[b,truck,oldB,1]]){
  await x.page.bringToFront();if(i)await x.page.setViewportSize({width:800,height:600});await x.page.keyboard.press('v');const menu=x.page.locator('#quickWheel'),action=menu.locator('[data-quick="road-muffler"][aria-disabled="false"]');await action.waitFor();await action.hover();await shot(x,'actual-exhaust-'+v.kind+'-fault');assert.match(await action.textContent(),/Глушитель/);const count=x.receipts.length;await action.click();await x.wait(()=>x.receipts.length>count&&read().store.roadMufflers[v.id].part===ds[i].id,'actual physical compatible muffler '+v.kind,35000);assert.equal(x.receipts.at(-1).code,'OK');assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground');await x.wait((_,w)=>!state(w,v.id).exhaustNoise,'actual repaired noise normal');await x.page.keyboard.press('v');await menu.locator('[data-quick="road-muffler"]').hover();await shot(x,'actual-exhaust-'+v.kind+'-repair');await x.page.keyboard.press('Escape')
 }
 const exact=structuredClone(read().store.roadMufflers);assert.ok(verify(read().store));await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const d=await open('exhaust-restored',ids[0]);await d.wait((_,w)=>!state(w,car.id).exhaustNoise&&!state(w,truck.id).exhaustNoise,'actual repaired road restart');assert.deepEqual(read().store.roadMufflers,exact);console.log('ROTLINE_EXHAUST_ROAD '+JSON.stringify({models:[car.kind,truck.kind],physicalDonors:[94,91],before:[1.8,1.6],after:[1,1],restart:true}))
})
const vids=[randomUUID(),randomUUID()],{world:vworld,scene,handle}=vanHeadlightFixture(vids),vs=vworld.store,van=vworld.sites[1],old=vanMuffler(vs);old.durability=0
// Real exterior route around the rear corner; no driver teleport after start.
const rear=exhaustServicePoint(van,vanPhysics.halfLength),corner={x:van.x-vanPhysics.halfLength-.70,y:van.y+1.65,level:0},path=[handle,corner,{...rear,x:corner.x},rear];assert.ok(path.every(q=>clear(vworld,q))&&path.slice(1).every((q,i)=>traversable(scene,vworld,path[i],q,'walk')),'actual native van rear route')
const spare=donor(vworld,vids[0],'auto_10',93);assert.ok(verify(vs))
const fingerprint=data=>data.length+':'+Array.from({length:18},(_,i)=>Math.round(data[Math.min(data.length-1,211+i*103)]*10000)).join(',')
const rough=fingerprint(engineSamples(24000,true)),healthy=fingerprint(engineSamples(24000,false))
await playtest({world:vworld,port:5411,production:true,viewport:{width:800,height:600}},async({open,read,restart})=>{
 const a=await open('exhaust-van',vids[0],{beforeGoto:async page=>page.addInitScript(()=>{
  if(location.hostname!=='127.0.0.1')return // restart's about:blank has no authorized storage origin
  localStorage.setItem('rotline.ambience.v1',JSON.stringify({volume:0,muted:true}))
  const start=AudioBufferSourceNode.prototype.start,active=new Set(),keys=[]
  const fingerprint=data=>data.length+':'+Array.from({length:18},(_,i)=>Math.round(data[Math.min(data.length-1,211+i*103)]*10000)).join(',')
  globalThis.exhaustProbe={keys,max:0,live:()=>active.size}
  AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer&&this.loop&&Math.abs(this.buffer.duration-1.5)<.00001){const key=fingerprint(this.buffer.getChannelData(0));keys.push(key);active.add(this);globalThis.exhaustProbe.max=Math.max(globalThis.exhaustProbe.max,active.size);this.addEventListener('ended',()=>active.delete(this),{once:true})}
   return start.apply(this,args)
  }
 })}),q=await open('exhaust-van-peer',vids[1]);await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>w.driver===a.id&&w.vehicleStatus?.exhaustNoise===1.8,'actual damaged original motor running');await a.page.waitForFunction(k=>globalThis.exhaustProbe.keys.includes(k),rough);await shot(a,'actual-original-exhaust-noisy-running')
 await a.page.keyboard.press('e');await a.wait((_,w)=>!w.driver,'actual engine off');await a.page.waitForFunction(()=>globalThis.exhaustProbe.live()===0);for(const point of path.slice(1))await steer(a,point)
 await a.page.keyboard.press('v');const menu=a.page.locator('#quickWheel'),option=menu.locator('[data-quick="van-muffler"][aria-disabled="false"]');await option.waitFor();await option.hover();await shot(a,'actual-original-exhaust-rear-fault');const n=a.receipts.length;await option.click();await a.wait(()=>a.receipts.length>n&&read().store.equipment.auto_10===spare.id,'actual original M exhaust physical donor',35000);assert.equal(a.receipts.at(-1).code,'OK');assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground');await q.wait((_,w)=>!w.vehicleStatus?.exhaustNoise,'peer sees restored normal muffler')
 await a.page.keyboard.press('v');await menu.locator('[data-quick="van-muffler"]').hover();await shot(a,'actual-original-exhaust-rear-repaired');await a.page.keyboard.press('Escape');for(const point of path.slice(0,-1).reverse())await steer(a,point);await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>w.driver===a.id&&!w.vehicleStatus?.exhaustNoise,'actual repaired original runs');await a.page.waitForFunction(k=>globalThis.exhaustProbe.keys.includes(k),healthy);await shot(a,'actual-original-exhaust-healthy-running');const probe=await a.page.evaluate(()=>({keys:globalThis.exhaustProbe.keys.length,max:globalThis.exhaustProbe.max,live:globalThis.exhaustProbe.live()}));assert.ok(probe.keys>=2&&probe.max===1&&probe.live===1)
 await a.page.keyboard.press('e');await a.wait((_,w)=>!w.driver,'actual original durable parked');await a.wait(()=>!read().driver,'actual parked saved');assert.ok(verify(read().store));await Promise.all([a.page.goto('about:blank'),q.page.goto('about:blank')]);await restart();const d=await open('exhaust-van-restored',vids[0]);await d.wait((_,w)=>!w.vehicleStatus?.exhaustNoise,'actual repaired original restart');assert.equal(read().store.equipment.auto_10,spare.id);console.log('ROTLINE_EXHAUST_VAN '+JSON.stringify({donor:93,roughWebAudioLoop:true,healthyWebAudioLoop:true,oneLoop:probe.max,actualRestart:true}))
})
