import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sanitationFixture} from '../tests/rest-sanitation-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {traversable} from '../worldgen/scene.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
process.env.ROTLINE_OSM_ENDPOINT='off'
const ids=[randomUUID(),randomUUID(),randomUUID()],f=sanitationFixture(ids),{w:world,scene,plan,room,door,body,root,contents,waste,otherWaste,nested,bodyAt,outside,sleepAt,peerAt}=f
const floor=floorOf(scene,plan),dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
const remains=w=>w.dead.find(v=>v.root===root.id)
const hint=v=>v.world?.insights?.rest
async function steer(v,target,read,near=.11){
 await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement?.blur());const k=v.page.keyboard
 for(let i=0;i<130;i++){
  const dx=target.x-v.me.x,dy=target.y-v.me.y,d=Math.hypot(dx,dy);if(d<near)return
  const score=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y),ranked=dirs.slice().sort((a,b)=>score(b)-score(a)),state=read(),n=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return traversable(scene,state,v.me,{x:v.me.x+q.x/len*.075,y:v.me.y+q.y/len*.075,level:0},'walk')})??ranked[0]
  for(const key of n.keys)await k.down(key)
  try{await v.page.waitForTimeout(d>.65?190:d>.30?120:65)}finally{for(const key of n.keys.slice().reverse())await k.up(key)}
  await v.page.waitForTimeout(70)
 }
 assert.fail('actual drag route failed '+JSON.stringify({target,current:{x:v.me.x,y:v.me.y},body:remains(read())}))
}
async function select(v,id,rail){await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor();await v.page.locator('[data-rail="'+rail+'"]').click();const row=v.page.locator('#kit [data-id="'+id+'"]');await row.waitFor();await row.click()}
async function click(v,selector,label){const n=v.receipts.length;await v.page.locator(selector).click();await v.wait(()=>v.receipts.length>n,label,15000);const r=v.receipts.at(-1);assert.equal(r.code,'OK',r.message);return r}
async function measure(v,expected,label){await v.wait(p=>p.wake>0&&hint(v)===expected,label);const tick=v.world.t,start=v.me.alertness;await v.wait((p,w)=>w.t>=tick+40&&p.wake>0&&hint(v)===expected,label+' actual stable interval');return (v.me.alertness-start)/(v.world.t-tick)}
const bothText='Отдых −25% · тело и испорченная еда рядом',bodyText='Отдых −25% · тело рядом'
await playtest({world,production:true,port:5502,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('real-sanitation-sleeper',ids[0]),b=await open('real-sanitation-helper',ids[1]);await a.wait((p,w)=>distance(p,sleepAt)<.2&&w.players[b.id]?.online&&remains(w)?.record===body.record,'real cot, actual body and helper');await b.wait(p=>distance(p,peerAt)<.2,'actual helper near body and waste')
 assert.equal(hint(a),undefined);assert.equal(hint(b),undefined);await a.page.bringToFront();await a.page.mouse.move(640,350);for(let n=0;n<3;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(200)
 await a.page.keyboard.press('t');await a.wait(p=>p.wake>0&&hint(a)===bothText,'actual T sleep in dirty room');assert.equal(hint(b),undefined,'private own only');const both=await measure(a,bothText,'dirty actual recovery');await a.shot('actual-sanitation-dirty-sleep')
 await a.page.keyboard.press('h');await a.page.locator('#health[open]').waitFor();await a.page.locator('#healthStats').click();await a.page.locator('#conditionList [data-reading="Бодрость"]').filter({hasText:bothText}).waitFor();await a.shot('actual-sanitation-dirty-health');await a.page.keyboard.press('Escape');await a.page.locator('#health').waitFor({state:'hidden'});await a.wait(p=>p.wake>0,'actual panel does not wake sleeper')
 // Same genuine food ID is physically retrieved, no destruction or
 // artificial cleanup flag. The other body still gives the same max penalty.
 await select(b,waste.id,1);await b.shot('actual-sanitation-spoiled-floor-food');await click(b,'#kitUse:enabled','actual helper picks up same spoiled portion');assert.equal(rootOf(read().store,read().store.items[waste.id]).owner,b.id);await a.wait(p=>p.wake>0&&hint(a)===bodyText,'actual body-only reason');const bodyOnly=await measure(a,bodyText,'body-only actual recovery');await a.page.bringToFront();await a.shot('actual-sanitation-body-only')
 // Real existing H drag, actual door path, real E release in adjacent room.
 await b.page.bringToFront();if(await b.page.locator('#kit').isVisible())await b.page.keyboard.press('i');await b.page.evaluate(()=>document.activeElement?.blur());await b.page.keyboard.press('h');const drag=b.page.locator('#health[open] [data-op="drag"]');await drag.waitFor();assert.ok(await drag.isEnabled());await drag.click();await b.wait((p,w)=>p.vital.drag===root.id&&remains(w)?.carrier===b.id,'actual same corpse grip');await b.page.keyboard.press('Escape');await b.page.locator('#health').waitFor({state:'hidden'})
 await steer(b,bodyAt,read);await steer(b,outside,read);await b.wait(p=>p.motion.pace===0&&p.vital.drag===root.id,'actual stopped drag outside bedroom');assert.notEqual(zoneAt(floor,b.me).id,room);await b.shot('actual-sanitation-body-carried-to-next-room')
 await b.page.keyboard.press('e');await b.wait((p,w)=>!p.vital.drag&&!remains(w)?.carrier,'actual E releases same physical body');const moved=remains(read());assert.ok(moved&&moved.record===body.record&&distance(moved,bodyAt)>1&&distance(moved,sleepAt)<4);assert.notEqual(zoneAt(floor,moved).id,room);assert.deepEqual(read().store.roots[root.id].contents,contents);assert.ok(verify(read().store))
 await select(b,waste.id,0);await click(b,'#kitDetail button:text-is("На землю")','actual body and waste relocated to adjacent room');assert.equal(rootOf(read().store,read().store.items[waste.id]).owner,undefined);assert.notEqual(zoneAt(floor,rootOf(read().store,read().store.items[waste.id]).where).id,room)
 await a.wait(p=>p.wake>0&&hint(a)===undefined,'actual sanitation recovers while same door remains open');const clean=await measure(a,undefined,'actual clean recovery');assert.ok(Math.abs(both/clean-.75)<.012&&Math.abs(bodyOnly/clean-.75)<.012,JSON.stringify({both,bodyOnly,clean}));assert.ok(read().geo.changes[door.id].open);assert.ok(read().store.items[nested.id]&&read().store.items[otherWaste.id]);await a.page.bringToFront();await a.shot('actual-sanitation-clean-sleep')
 await a.page.setViewportSize({width:800,height:600});await a.page.keyboard.press('h');await a.page.locator('#health[open]').waitFor();await a.page.locator('#healthStats').click();await a.page.locator('#conditionList [data-reading="Бодрость"]').waitFor();assert.ok(!(await a.page.locator('#conditionList [data-reading="Бодрость"]').textContent()).includes('Отдых −25%'));await a.shot('actual-sanitation-clean-health-compact');await a.page.keyboard.press('Escape');await a.page.locator('#health').waitFor({state:'hidden'})
 // Saved physical corpse and food remain in adjacent room; transient
 // reason is recomputed on genuine new sleep, not persisted as a flag.
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();const next=await open('real-sanitation-restarted',ids[0]);await next.wait(p=>distance(p,sleepAt)<.2&&!p.wake,'actual same bed restored');assert.equal(remains(read()).record,body.record);assert.equal(distance(remains(read()),moved),0);assert.deepEqual(read().store.roots[root.id].contents,contents);assert.ok(verify(read().store));await next.page.keyboard.press('t');await next.wait(p=>p.wake>0&&hint(next)===undefined,'actual clean new sleep after restart');await next.shot('actual-sanitation-clean-restart')
 console.log('ROTLINE_ACTUAL_SANITATION_BROWSER '+JSON.stringify({plan:plan.id,room,door:door.id,bodyRoot:root.id,waste:waste.id,otherWaste:otherWaste.id,nested:nested.id,bodyMove:distance(moved,bodyAt),bodyDistanceToBed:distance(moved,sleepAt),both,bodyOnly,clean,ratios:[both/clean,bodyOnly/clean],private:true,exactRestart:true,nativeProfiles:3}))
})
