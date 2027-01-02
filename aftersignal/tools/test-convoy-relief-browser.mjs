import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {convoyReliefFixture} from '../tests/convoy-relief-fixture.ts'
import {convoyReceipt,convoyRoute} from '../community/convoy.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadCargoKey,roadCargoRear} from '../inventory/road-cargo.ts'
import {traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {metres} from '../worldgen/route.ts'
import {removedWheel} from '../worldgen/wheel-hardware-state.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
process.env.ROTLINE_OSM_ENDPOINT='off'
const ids=[randomUUID(),randomUUID()],f=convoyReliefFixture(ids),{world,scene,v,c,rear,bAt,route}=f,key=roadCargoKey(v),row=c.rows[0],row2=c.rows[1]
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
const story=w=>w.campaign.convoy
const vehicle=w=>w.roadVehicles.find(o=>o.id===v.id)
async function zoom(a){await a.page.bringToFront();await a.page.mouse.move(640,350);for(let n=0;n<4;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(250)}
async function wheel(a,id){await a.page.bringToFront();await a.page.keyboard.press('v');const menu=a.page.locator('#quickWheel'),direct=menu.locator('[data-quick="'+id+'"][aria-disabled="false"]'),other=menu.locator('[data-quick="road-wheel-other"][aria-disabled="false"]');await direct.or(other).first().waitFor();if(!await direct.count()&&await other.count())await other.click();await direct.waitFor();return direct}
async function rearInventory(a){await (await wheel(a,'cargo')).click();const k=a.page.locator('#kit');await k.waitFor();await a.wait(()=>a.inventory?.contacts.some(o=>o.id===key)||a.inventory?.roots.some(o=>o.id===key),'actual unlocked rear contact');if(!a.inventory.roots.some(o=>o.id===key)){await k.locator('[data-search="'+key+'"]').click();await a.wait((_,w)=>vehicle(w).cargoOpen&&a.inventory?.roots.some(o=>o.id===key),'actual opened native cargo')}return k}
async function close(a){await a.page.keyboard.press('Escape');await a.page.locator('#kit').waitFor({state:'hidden'})}
async function take(a,row,read,shot){const kit=await rearInventory(a);await kit.locator('#kitNearbyTabs [data-container="'+key+'"]').click();const box=kit.locator('#kitNearbyList [data-id="'+row.crate+'"]');await box.waitFor();if(shot)await a.shot(shot);const hands='p/'+a.id+'/hands',n=a.receipts.length;await box.dragTo(kit.locator('#kitPersonalTabs [data-container="'+hands+'"]'));await a.wait(()=>read().store.items[row.crate]?.parent===hands&&a.receipts.slice(n).some(r=>r.code==='OK'&&r.itemId===row.crate),'actual exact full box into own hands',20000);assert.equal(read().store.items[row.payload].parent,row.crate);assert.equal(read().store.items[row.payload].rev,row.payloadRev);await close(a)}
async function talk(a){await a.page.bringToFront();const buttons=await a.hold(),btn=buttons.filter({hasText:'Поговорить с водителем V17'}).first();await btn.waitFor();assert.ok(await btn.isEnabled());await btn.click();await a.page.keyboard.press('Escape');await a.wait(p=>p.notice?.text.includes('Водитель V17'),'actual local driver dialogue')}
async function steer(a,points){
 await a.page.bringToFront();await a.page.evaluate(()=>document.activeElement?.blur());const k=a.page.keyboard;let moved=0,steps=0
 for(const [index,target] of points.entries()){
  if(!index)continue
  let stalls=0
  for(let n=0;distance(a.me,target)>.19;n++){
   assert.ok(n<3000&&++steps<9000,'actual native manual route bounded '+JSON.stringify({index,target,me:{x:a.me.x,y:a.me.y},moved,steps}))
   const start={x:a.me.x,y:a.me.y,level:a.me.level},d=distance(start,target),dx=target.x-start.x,dy=target.y-start.y
   const score=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y),ranked=dirs.slice().sort((x,y)=>score(y)-score(x)),state=a.world
   const nDir=ranked.find(q=>{const len=Math.hypot(q.x,q.y),p={x:start.x+q.x/len*.16,y:start.y+q.y/len*.16,level:0};return traversable(scene,state,start,p,'walk')&&!state.roadVehicles.some(v=>roadHullContains(v,p,.32))})
   assert.ok(nDir,'actual route cannot find legal keyboard direction '+JSON.stringify({index,start,target}))
   for(const key of nDir.keys)await k.down(key)
   try{await a.page.waitForTimeout(d>3?750:d>1?250:d>.5?130:65)}finally{for(const key of nDir.keys.slice().reverse())await k.up(key)}
   await a.page.waitForTimeout(65)
   const actual=distance(start,a.me);moved+=actual;if(actual<.025)stalls++;else stalls=0
   assert.ok(stalls<12,'actual control stalled '+JSON.stringify({index,start,target,steps,moved}))
  }
 }
 return {moved,steps}
}
await playtest({world,production:true,port:5507,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('real-convoy-carrier',ids[0]),b=await open('real-convoy-driver-peer',ids[1]);await a.wait((p,w)=>distance(p,rear)<.15&&!vehicle(w).locked&&vehicle(w).wheelLooks?.includes(3)&&w.players[b.id]?.online,'actual existing unlocked V17 and missing wheel');await b.wait((p,w)=>distance(p,bAt)<.13&&w.convoy?.driver,'actual driver nearby');const initial=read(),relation=initial.store.market.relation,originalMarket=initial.store.roots['market/workshop'].contents.slice(),root=initial.store.roots[key]
 assert.equal(story(initial).rows.length,6);assert.ok(removedWheel(initial.store,v.id));assert.equal(root.capacityMl,490000);await zoom(b);await b.page.waitForFunction(()=>performance.getEntriesByName('rotline.convoyDriver').length>0);await talk(b);await b.shot('actual-convoy-driver-missing-wheel')
 await zoom(a);await take(a,row,read,'actual-convoy-six-real-boxes-cargo');await a.shot('actual-convoy-one-box-carried')
 // The other live player is genuinely present and sees current state. He
 // does not magically receive the donor's item or private delivery option.
 assert.equal(read().store.items[row2.crate].parent,key);assert.equal(b.world.convoy.offer,undefined);assert.equal(b.world.convoy.delivered,0)
 const proof=await steer(a,route);await a.wait((p,w)=>distance(p,c.receiver)<.25&&p.motion.pace===0&&w.convoy?.offer&&!w.convoy.offer.reason,'actual physical route reached workshop with same crate',15000);assert.ok(proof.moved>=distance(rear,c.receiver)-.3);assert.equal(read().store.items[row.crate].parent,'p/'+ids[0]+'/hands');await a.shot('actual-convoy-arrived-workshop')
 let buttons=await a.hold(),deliver=buttons.filter({hasText:'Сдать коробку G4'}).first();await deliver.waitFor();assert.ok(await deliver.isEnabled());await a.shot('actual-convoy-delivery-action');await deliver.click();await a.wait((p,w)=>p.job?.op==='convoy-deliver','actual timed manual delivery');await a.wait((p,w)=>!p.job&&w.convoy?.delivered===1&&w.convoy.reward===2,'actual single crate accepted',15000);await b.wait((p,w)=>w.convoy?.delivered===1&&w.convoy.reward===2,'peer sees same confirmed count from driver');const saved=read();assert.equal(saved.store.items[row.crate].parent,convoyReceipt);assert.equal(saved.store.items[row.payload].parent,row.crate);assert.equal(saved.store.items[row.payload].rev,row.payloadRev);assert.equal(saved.store.market.relation,relation+2);assert.deepEqual(saved.store.roots['market/workshop'].contents,originalMarket);assert.equal(story(saved).rows[0].released,undefined);assert.ok(story(saved).rows[0].delivered!==undefined);assert.equal(saved.store.items[row2.crate].parent,key);assert.ok(verify(saved.store));await a.page.bringToFront();await a.shot('actual-convoy-delivered-trust')
 buttons=await a.hold();deliver=buttons.filter({hasText:'Сдать коробку G4'}).first();await deliver.waitFor();assert.ok(await deliver.isDisabled());assert.match(await deliver.textContent(),/Нужна целая коробка/);await a.shot('actual-convoy-repeat-denied');await a.page.keyboard.press('Escape');await talk(b);await b.wait(p=>p.notice?.text.includes('Принято 1 / 6'),'driver now truthfully acknowledges one delivered');await b.shot('actual-convoy-peer-driver-updated')
 await Promise.all([a,b].map(x=>x.page.goto('about:blank')));await restart();const next=await open('real-convoy-restored',ids[0]);await next.wait((p,w)=>distance(p,c.receiver)<.25&&w.convoy?.delivered===1&&w.convoy.reward===2,'same accepted physical record after actual restart');const loaded=read();assert.deepEqual(story(loaded),story(saved));assert.equal(loaded.store.items[row.crate].parent,convoyReceipt);assert.equal(loaded.store.items[row.payload].parent,row.crate);assert.equal(loaded.store.market.relation,relation+2);assert.ok(verify(loaded.store));await next.shot('actual-convoy-restart')
 console.log('ROTLINE_CONVOY_BROWSER '+JSON.stringify({region:world.region,vehicle:v.id,shape:'M minivan',routeMetres:metres(route),actualWalk:proof.moved,keyboardSteps:proof.steps,crate:row.crate,payload:row.payload,peerStillCargo:row2.crate,cargoLitres:490,wheel:removedWheel(loaded.store,v.id),manualDelivered:1,trust:2,sameCrateAndPayload:true,marketNextDayPending:true,repeatDenied:true,peerDriverUpdated:true,restart:true,nativeProfiles:3}))
})
