import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {convoyReliefFixture} from '../tests/convoy-relief-fixture.ts'
import {convoyReceipt,convoyRoute,convoyCurb} from '../community/convoy.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadCargoKey,roadCargoRear} from '../inventory/road-cargo.ts'
import {roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {bindScene,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {metres} from '../worldgen/route.ts'
import {removedWheel,wheelHardware,spareDefinition} from '../worldgen/wheel-hardware-state.ts'
import {personal,grant,owned,refresh} from '../inventory/actors.ts'
import {issue,verify,touch,rootOf} from '../inventory/ledger.ts'
import {roadGuide,steerGuide,guideWorld,vaduzCurb} from './convoy-drive-guide.mjs'
import {playtest} from './playtest.mjs'
process.env.ROTLINE_OSM_ENDPOINT='off'
const ids=[randomUUID(),randomUUID()],{world,scene,v,c,rear,bAt}=convoyReliefFixture(ids),s=world.store,key=roadCargoKey(v),slot=removedWheel(s,v.id),jack=wheelHardware(s,v.id).removed.jack
const wrench=owned(s,ids[0],'tools_04')[0]??grant(world,ids[0],'tools_04'),spare=issue(s,personal(s,ids[0],'hands'),spareDefinition);spare.durability=95;touch(s,spare);refresh(world,ids[0]);assert.ok(verify(s))
// Actual physical carried M spare/wrench in this isolated prior save only;
// no guarantee these are available in that natural nearest mapped garage.
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
const story=w=>w.campaign.convoy
const vehicle=w=>w.roadVehicles.find(o=>o.id===v.id)
async function zoom(a){await a.page.bringToFront();await a.page.mouse.move(640,350);for(let n=0;n<4;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(250)}
async function wheel(a,id){await a.page.bringToFront();await a.page.keyboard.press('v');const menu=a.page.locator('#quickWheel'),direct=menu.locator('[data-quick="'+id+'"][aria-disabled="false"]'),other=menu.locator('[data-quick="road-wheel-other"][aria-disabled="false"]');await direct.or(other).first().waitFor();if(!await direct.count()&&await other.count())await other.click();await direct.waitFor();return direct}
async function rearInventory(a){await (await wheel(a,'cargo')).click();const k=a.page.locator('#kit');await k.waitFor();await a.wait(()=>a.inventory?.contacts.some(o=>o.id===key)||a.inventory?.roots.some(o=>o.id===key),'actual unlocked rear contact');if(!a.inventory.roots.some(o=>o.id===key)){await k.locator('[data-search="'+key+'"]').click();await a.wait((_,w)=>vehicle(w).cargoOpen&&a.inventory?.roots.some(o=>o.id===key),'actual opened native cargo')}return k}
async function close(a){await a.page.keyboard.press('Escape');await a.page.locator('#kit').waitFor({state:'hidden'})}
async function take(a,row,read,shot){const kit=await rearInventory(a);await kit.locator('#kitNearbyTabs [data-container="'+key+'"]').click();const box=kit.locator('#kitNearbyList [data-id="'+row.crate+'"]');await box.waitFor();if(shot)await a.shot(shot);const hands='p/'+a.id+'/hands',n=a.receipts.length;await box.dragTo(kit.locator('#kitPersonalTabs [data-container="'+hands+'"]'));await a.wait(()=>read().store.items[row.crate]?.parent===hands&&a.receipts.slice(n).some(r=>r.code==='OK'&&r.itemId===row.crate),'actual exact full box into own hands',20000);assert.equal(read().store.items[row.payload].parent,row.crate);assert.equal(read().store.items[row.payload].rev,row.payloadRev);await close(a)}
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
async function foot(a,target,read){if(distance(a.me,target)<.19)return {moved:0,steps:0};const state=read();bindScene(state,scene);const route=convoyRoute(state,a.me,target);assert.ok(route,'actual accessible walking route '+JSON.stringify({p:[a.me.x,a.me.y],target}));return steer(a,route)}
async function repair(a,mode,ticks,read,done){const btn=await wheel(a,'road-wheel-hardware');await btn.click();await a.wait(()=>a.inventory?.roadHardware?.slot===slot,'actual reachable missing wheel');const act=a.page.locator('#quickWheel [data-quick="road-hardware-'+mode+'"][aria-disabled="false"]');await act.waitFor();await act.hover();await a.shot('actual-v17-'+mode);const count=a.receipts.length;await act.click();await a.wait(p=>!!p.packing,'actual timed '+mode);assert.equal(a.me.packing.until-a.me.packing.start,ticks);await a.wait(()=>a.receipts.length>count&&done(read()),'actual '+mode+' committed',35000);assert.equal(a.receipts.at(-1).code,'OK');await a.page.keyboard.press('Escape')}
async function board(a,seat){await a.page.bringToFront();await a.page.locator('#use').filter({hasText:seat?'Сесть пассажиром':'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>vehicle(w)[seat?'passenger':'driver']===a.id,'actual seat '+seat)}
async function drive(a,b){
 await a.page.bringToFront();await a.page.evaluate(()=>document.activeElement?.blur());const kb=a.page.keyboard,guide=roadGuide(scene,a.world,vehicle(a.world));assert.ok(guide?.route.distance>700);let held=[],steps=0,stalls=0,travelled=0,photo=false,completed=false
 try{for(let n=0;n<1500;n++){
  const w=a.world,car=vehicle(w),choice=steerGuide(scene,guideWorld(w,car),guide,car);assert.equal(car.driver,a.id);assert.equal(car.passenger,b.id);if(choice.done){completed=true;break}const wanted=choice.input.keys;for(const k of held)if(!wanted.includes(k))await kb.up(k);for(const k of wanted)if(!held.includes(k))await kb.down(k);held=[...wanted];const startTick=a.world.t,from={x:car.x,y:car.y};await a.wait((_,w)=>w.t>=startTick+4,'real authoritative driving ticks',12000);const now=vehicle(a.world),m=distance(from,now);travelled+=m;steps++;stalls=m<.015?stalls+1:0;assert.ok(stalls<35,'Actual driver stalled '+JSON.stringify({steps,progress:guide.progress,car:[now.x,now.y,now.yaw,now.speed],travelled}));if(!photo&&guide.progress>280&&Math.abs(now.speed)>1){photo=true;await a.shot('actual-v17-driving-with-peer')}if(n%100===0)console.log('ROTLINE_V17_DRIVE_PROGRESS '+JSON.stringify({n,progress:guide.progress,travelled,car:[now.x,now.y,now.yaw,now.speed]}))
 }}finally{for(const k of held.slice().reverse())await kb.up(k)}
 assert.ok(completed&&photo&&travelled>700,'actual native vehicle failed legal curb '+JSON.stringify({progress:guide.progress,travelled,steps,car:vehicle(a.world)}));await a.wait((_,w)=>Math.abs(vehicle(w).speed)<.05,'actual parked');return {travelled,steps,graph:guide.route.distance}
}
async function exit(a,field){await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>!vehicle(w)[field],'actual door exit')}
async function handIn(a,row,read,expected){const proof=await foot(a,c.receiver,read);await a.wait((p,w)=>distance(p,c.receiver)<.25&&p.motion.pace===0&&w.convoy?.offer&&!w.convoy.offer.reason,'actual arrived with original physical crate');const btn=(await a.hold()).filter({hasText:'Сдать коробку G4'}).first();await btn.waitFor();assert.ok(await btn.isEnabled());if(expected===12)await a.shot('actual-v17-fourth-box-delivery');await btn.click();await a.wait(p=>p.job?.op==='convoy-deliver','actual timed hand in');await a.wait((p,w)=>!p.job&&w.convoy?.reward===expected&&read().store.items[row.crate].parent===convoyReceipt,'real same crate receipt '+expected,20000);assert.equal(read().store.items[row.payload].parent,row.crate);assert.equal(read().store.items[row.payload].rev,row.payloadRev);return proof.moved}
await playtest({world,production:true,port:5511,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('real-v17-mechanic',ids[0]),b=await open('real-v17-passenger',ids[1]);await a.wait((p,w)=>distance(p,rear)<.15&&vehicle(w).wheelLooks?.includes(3)&&w.players[b.id]?.online,'genuine original V17 missing M wheel');const base=read().store.market.relation;const initialIds=c.rows.map(r=>[r.crate,r.payload,r.payloadRev]);await zoom(a);await foot(a,roadWheelPoint(v,slot,.56),read);await repair(a,'spare',120,read,w=>wheelHardware(w.store,v.id).removed?.phase==='fitted');assert.equal(read().store.roadWheels[v.id].mounted[slot],spare.id);await repair(a,'finish',40,read,w=>!wheelHardware(w.store,v.id).removed);assert.equal(rootOf(read().store,read().store.items[jack]).kind,'ground');await a.shot('actual-v17-physical-spare-finished')
 await foot(a,roadDoorPoint(v,0),read);await board(a,0);await foot(b,roadDoorPoint(v,1),read);await board(b,1);await a.wait((_,w)=>vehicle(w).passenger===b.id,'driver sees same peer seat');const proof=await drive(a,b);await a.wait((_,w)=>distance(vehicle(w),vaduzCurb)<1.5,'same real curb');await b.wait((_,w)=>distance(vehicle(w),vaduzCurb)<1.5,'peer travelled with same V17');await exit(b,'passenger');await exit(a,'driver');await a.wait(()=>{const q=vehicle(read());return !q.driver&&!q.passenger&&Math.abs(q.speed)<.05&&distance(q,vehicle(a.world))<.1},'actual parked pose durable');const parked=read(),pv=vehicle(parked);bindScene(parked,scene);assert.ok(convoyCurb(parked,pv));assert.equal(story(parked).trip.arrival,undefined);assert.ok(story(parked).trip.metres>700);assert.ok(story(parked).trip.crates.length===6);await a.shot('actual-v17-real-curb-parked');const at=roadCargoRear(pv);await foot(a,at,read);await rearInventory(a);await close(a);await a.wait((_,w)=>w.convoy?.arrival&&!w.convoy.arrival.offer.reason,'actual rear arrival action');const btn=(await a.hold()).filter({hasText:'Подтвердить прибытие V17'}).first();await btn.waitFor();assert.ok(await btn.isEnabled());await a.shot('actual-v17-certify-real-arrival');await btn.click();await a.wait(p=>p.job?.op==='convoy-arrival','actual timed arrival manifest');await a.wait(p=>!p.job&&story(read()).trip.arrival?.crates.length===6,'actual physical six intact witnessed arrival',20000);const witness=structuredClone(story(read()).trip);assert.ok(witness.arrival.footMetres<=35);assert.equal(read().store.market.relation,base);assert.equal(c.rows.length,6)
 let walk=0;for(let i=0;i<4;i++){const actor=i%2?b:a;await foot(actor,at,read);await take(actor,c.rows[i],read,i===0?'actual-v17-unload-original-boxes':undefined);walk+=await handIn(actor,c.rows[i],read,[2,4,6,12][i])}
 const done=read();assert.equal(done.store.market.relation,base+12);assert.deepEqual(story(done).trip,witness);assert.deepEqual(story(done).rows.map(r=>[r.crate,r.payload,r.payloadRev]),initialIds);assert.deepEqual(story(done).rows.map(r=>r.vehicle===true),[true,true,true,true,false,false]);assert.ok(c.rows.slice(4).every(r=>done.store.items[r.crate].parent===key));assert.ok(verify(done.store));await a.wait((_,w)=>w.convoy?.reward===12,'both actual actors see maximum total');await b.shot('actual-v17-max-trust-native');await Promise.all([a,b].map(x=>x.page.goto('about:blank')));await restart();const next=await open('real-v17-restored',ids[0]);await next.wait((p,w)=>w.convoy?.delivered===4&&w.convoy.reward===12,'actual restored certified hand ins');const restored=read();assert.deepEqual(story(restored),story(done));assert.equal(restored.store.market.relation,base+12);assert.ok(verify(restored.store));await next.shot('actual-v17-certified-restart');console.log('ROTLINE_CONVOY_DRIVE_BROWSER '+JSON.stringify({region:world.region,vehicle:v.id,slot,spare:spare.id,jack,actualDrive:witness.metres,observedDrive:proof.travelled,steps:proof.steps,graph:witness.arrival.roadMetres,foot:witness.arrival.footMetres,walk,certified:witness.arrival.crates.length,actualHandins:4,trust:12,twoActualPeers:true,originalIds:true,remainingCargo:2,restart:true,nativeProfiles:3}))
})
