import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {crateCarryFixture} from '../tests/crate-carry-fixture.ts'
import {playtest} from './playtest.mjs'
import {distance} from '../worldgen/spatial.ts'
import {distance2,segmentDistance2} from '../worldgen/shape.ts'
import {localWalls,traversable} from '../worldgen/scene.ts'
import {verify} from '../inventory/ledger.ts'
const ids=[randomUUID(),randomUUID()],{world,scene,root,crate,stock,grams,route,initial,wall,wallPoint}=crateCarryFixture(ids),ownMass=ids.map(id=>world.players[id].carry.massG)
const barrier=localWalls(world,wallPoint,2).find(e=>e.id===wall);assert.ok(barrier,"exact selected mapped segment")
const state=w=>w.drops.find(v=>v.id===root.id),held=(w,id)=>w.players[id]?.vital.crateGrip
async function grip(x){await x.page.bringToFront();const buttons=await x.hold(),button=buttons.filter({hasText:'Взяться за торец ящика'});await button.waitFor();await button.click();await x.wait((_,w)=>held(w,x.id)?.root===root.id,'actual own independently selected grip')}
async function keys(x,down,ks){for(const k of ks)await x.page.keyboard[down?'down':'up'](k)}
async function zoom(x){await x.page.bringToFront();await x.page.mouse.move(640,350);for(let n=0;n<6;n++)await x.page.mouse.wheel(0,-110);await x.page.waitForTimeout(250)}
await playtest({world,production:true,port:5480,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 let [a,b]=await Promise.all(ids.map((id,i)=>open('crate-'+i,id))),nearBefore=structuredClone(initial)
 await zoom(a);await grip(a);await a.wait((_,w)=>held(w,a.id)&&!held(w,a.id)?.paired&&state(w).crate.grips[0]&&!state(w).crate.grips[1],'one real grip waits');assert.equal(a.me.carry.hands,2);assert.equal(a.me.carry.massG,ownMass[0]);assert.equal(distance(state(a.world),nearBefore),0);await a.shot('actual-crate-first-grip')
 await grip(b);await a.wait((_,w)=>held(w,a.id)?.paired&&held(w,b.id)?.paired&&state(w).crate.grips.every(Boolean),'two genuine peer grips');await b.wait((_,w)=>held(w,a.id)?.paired&&held(w,b.id)?.paired,'peer sees both grips')
 assert.equal(a.me.carry.massG,ownMass[0]+grams/2);assert.equal(b.me.carry.massG,ownMass[1]+grams/2);assert.equal(a.me.carry.hands,2);assert.equal(b.me.carry.hands,2);await a.page.bringToFront();await a.shot('actual-crate-raised')
 const p0={x:a.me.x,y:a.me.y},q0={x:b.me.x,y:b.me.y};await keys(a,true,route.keys);try{await a.page.waitForTimeout(1200)}finally{await keys(a,false,route.keys)}
 await a.wait((_,w)=>distance(w.players[a.id],p0)>.05,'real holder tries to move alone');assert.equal(distance(b.me,q0),0);assert.ok(distance(state(a.world),initial)<.35);await a.shot('actual-crate-slack-stop')
 const start={...state(a.world)},startA={x:a.me.x,y:a.me.y},startB={x:b.me.x,y:b.me.y};await Promise.all([keys(a,true,route.keys),keys(b,true,route.keys)])
 let stopped
 try{await a.wait((_,w)=>distance(state(w),start)>3,'real two actual input paths carry crate >3m',15000);await a.shot('actual-crate-moving')
  let previous={...state(a.world)},lastTick=a.world.t,stable=0
  await a.wait((_,w)=>{if(w.t===lastTick)return false;lastTick=w.t;const at=state(w),motion=distance(previous,at);stable=motion<1e-6?stable+1:0;previous={...at};return stable>=10},'actual same geometry wall stops both paths',15000);stopped={...state(a.world)}
  await b.wait((_,w)=>distance(state(w),stopped)<.001,'peer sees same physical stop');await a.shot('actual-crate-wall')
 }finally{await Promise.all([keys(a,false,route.keys),keys(b,false,route.keys)])}
 assert.ok(stopped&&distance(stopped,start)>3)
 const bodyProbes=[{point:stopped,kind:'cart',radius:.45},{point:a.world.players[a.id],kind:'walk',radius:.32},{point:a.world.players[b.id],kind:'walk',radius:.32}].map(({point,kind,radius})=>{
  const forward={x:point.x+route.x*.8,y:point.y+route.y*.8,level:0}
  return {kind,x:point.x,y:point.y,segmentDistance:Math.sqrt(distance2(point,barrier.a,barrier.b)),sweptDistance:Math.sqrt(segmentDistance2(point,forward,barrier.a,barrier.b)),blocked:!traversable(scene,a.world,point,forward,kind),radius}
 })
 console.log('ROTLINE_ACTUAL_CRATE_STOP '+JSON.stringify({wall,initial,stopped,wallPoint,bodyProbes,travel:distance(stopped,start),stable:10,movedA:distance(a.me,startA),movedB:distance(b.me,startB)}))
 assert.ok(bodyProbes.some(q=>q.blocked&&q.sweptDistance<q.radius+.09),'actual selected solid wall blocks at least one swept physical body')
 assert.ok(distance(a.me,startA)>2.7&&distance(b.me,startB)>2.7);assert.ok(held(a.world,a.id)&&held(a.world,b.id))
 await b.page.bringToFront();await b.page.setViewportSize({width:800,height:600});await b.shot('actual-crate-peer-compact');await b.page.locator('#use').filter({hasText:'Отпустить ящик'}).waitFor();await b.page.keyboard.press('e');await b.wait((_,w)=>!held(w,a.id)&&!held(w,b.id)&&state(w).crate.grips.every(x=>!x),'real short E releases both')
 await a.wait((_,w)=>!held(w,a.id)&&!held(w,b.id),'peer release arrives');assert.equal(b.me.carry.hands,0);assert.equal(a.me.carry.hands,0)
 const saved=read();assert.ok(distance(saved.store.roots[root.id].where,stopped)<.02);assert.deepEqual(saved.store.items[crate.id].contents,stock);assert.equal(saved.store.items[crate.id].parent,root.id);assert.ok(verify(saved.store))
 await b.shot('actual-crate-grounded')
 // A later pair is safely unheld on actual socket close and restart.
 await grip(a);await grip(b);await b.wait((_,w)=>held(w,a.id)?.paired&&held(w,b.id)?.paired,'actual second pair')
 const beforeRestart={...state(b.world)}
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();[a,b]=await Promise.all(ids.map((id,i)=>open('crate-restored-'+i,id)))
 await a.wait((_,w)=>!held(w,a.id)&&!held(w,b.id)&&state(w).crate.grips.every(x=>!x),'actual restored no transient carriers')
 const final=read();assert.ok(distance(final.store.roots[root.id].where,beforeRestart)<.02);assert.deepEqual(final.store.items[crate.id].contents,stock);assert.equal(final.store.items[crate.id].parent,root.id);assert.ok(verify(final.store))
 await a.page.bringToFront();await a.page.keyboard.press('i');await a.wait(()=>a.inventory?.roots.some(r=>r.id===root.id)&&stock.every(id=>a.inventory.items.some(v=>v.id===id&&v.parent===crate.id)),'actual same two physical batteries in available grounded crate');await a.shot('actual-crate-restart-stock')
 console.log('ROTLINE_ACTUAL_CRATE '+JSON.stringify({root:root.id,crate:crate.id,stock,grams,share:grams/2,travel:distance(stopped,start),partnerNeverForced:true,wall,release:true,restart:true,profiles:4,viewport:[[1280,720],[800,600]]}))
})
