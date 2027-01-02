import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {humanMemorialFixture} from '../tests/human-memorial-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {traversable} from '../worldgen/scene.ts'
import {zoneAt} from '../interiors/layout.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
process.env.ROTLINE_OSM_ENDPOINT='off'
const ids=[randomUUID(),randomUUID(),randomUUID()],f=humanMemorialFixture(ids),{w:world,scene,plan,floor,room,door,body,bodyAt,outside,aAt,bAt,root,record,aChalk,bChalk,contents}=f
const remains=w=>w.dead.find(v=>v.root===root.id),marked=w=>w.settlement.records.find(v=>v.key===record.key).marked
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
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
async function zoom(v){await v.page.bringToFront();await v.page.mouse.move(640,350);for(let n=0;n<5;n++)await v.page.mouse.wheel(0,-100);await v.page.waitForTimeout(300)}
async function health(v,op='memorial'){await v.page.bringToFront();await v.page.keyboard.press('h');await v.page.locator('#health[open]').waitFor();const btn=v.page.locator('#health[open] [data-op="'+op+'"]');await btn.waitFor();return btn}
async function closeHealth(v){await v.page.keyboard.press('Escape');await v.page.locator('#health').waitFor({state:'hidden'})}
async function painted(v,mark){await v.page.bringToFront();await v.page.evaluate(()=>performance.clearMarks('rotline.memorialMark'));await v.page.waitForFunction(q=>performance.getEntriesByName('rotline.memorialMark').some(e=>e.detail.x===q.x&&e.detail.y===q.y&&e.detail.level===q.level&&!e.detail.hidden),mark.where,{timeout:10000})}
await playtest({world,production:true,port:5506,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('real-memorial-donor',ids[0]),b=await open('real-memorial-peer',ids[1]);await a.wait((p,w)=>distance(p,aAt)<.13&&w.players[b.id]?.online&&remains(w)?.record===record.key,'actual death body, donor and peer');await b.wait(p=>distance(p,bAt)<.13,'actual peer near body');const before=[a.me.morale,b.me.morale]
 assert.equal(a.world.insights.memorials,undefined);assert.equal(b.world.insights.memorials,undefined);await zoom(a);await a.shot('actual-memorial-before')
 let btn=await health(a);assert.ok(await btn.isEnabled());await btn.scrollIntoViewIfNeeded();await a.shot('actual-memorial-action');await btn.click();await a.wait(p=>p.vital.job?.label.includes('памятную отметку'),'actual timed chalk action')
 await a.wait((p,w)=>!p.vital.job&&w.insights?.memorials?.length===1&&p.morale===before[0]+4,'actual one mark and truthful morale');await b.wait((p,w)=>w.insights?.memorials?.length===1,'same actual local visible mark');const saved=read(),mark=marked(saved);assert.ok(mark);assert.deepEqual(a.world.insights.memorials,[mark.where]);assert.deepEqual(b.world.insights.memorials,[mark.where]);assert.equal(saved.store.items[aChalk.id].durability,90);assert.equal(saved.store.items[bChalk.id].durability,100);assert.equal(b.me.morale,before[1]);assert.equal(mark.by,a.me.profile.call);assert.equal(saved.settlement.records.length,1);assert.deepEqual(saved.store.roots[root.id].contents,contents);assert.equal(saved.settlement.records[0].diary,record.diary);assert.equal(saved.settlement.records[0].read,undefined);assert.ok(verify(saved.store))
 await closeHealth(a);await painted(a,mark);await a.shot('actual-memorial-completed')
 // The second peer gets actual disabled reason, not a duplicate reward.
 await b.page.setViewportSize({width:800,height:600});btn=await health(b);assert.ok(await btn.isDisabled());assert.match(await btn.textContent(),/уже оставлена/);await btn.scrollIntoViewIfNeeded();await b.shot('actual-memorial-repeat-denied');await closeHealth(b);await b.page.setViewportSize({width:1280,height:720})
 // Peer uses existing real H drag, traverses the actual open door and E
 // releases the same body in the next room. Mark remains where it was drawn.
 const drag=await health(b,'drag');assert.ok(await drag.isEnabled());await drag.click();await b.wait((p,w)=>p.vital.drag===root.id&&remains(w)?.carrier===b.id,'actual same human body grip');await closeHealth(b);await steer(b,bodyAt,read);await steer(b,outside,read);await b.wait(p=>p.motion.pace===0&&p.vital.drag===root.id,'actual stopped outside bedroom');assert.notEqual(zoneAt(floor,b.me).id,room);await b.page.keyboard.press('e');await b.wait((p,w)=>!p.vital.drag&&!remains(w)?.carrier,'actual E releases body');const moved=remains(read());assert.ok(moved&&moved.record===record.key&&distance(moved,bodyAt)>1);assert.notEqual(zoneAt(floor,moved).id,room);assert.deepEqual(read().store.roots[root.id].contents,contents);assert.deepEqual(marked(read()),mark)
 await a.page.bringToFront();await painted(a,mark);await a.shot('actual-memorial-fixed-after-body-moved');await a.page.keyboard.press('x');await painted(a,mark);await a.shot('actual-memorial-fixed-opposite-angle')
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();const next=await open('real-memorial-restored',ids[0]);await next.wait((p,w)=>distance(p,aAt)<.13&&w.insights?.memorials?.length===1,'actual fixed mark restored');const loaded=read();assert.deepEqual(marked(loaded),mark);assert.equal(distance(remains(loaded),moved),0);assert.deepEqual(loaded.store.roots[root.id].contents,contents);assert.equal(loaded.store.items[aChalk.id].durability,90);assert.equal(loaded.store.items[bChalk.id].durability,100);assert.equal(loaded.settlement.records[0].read,undefined);assert.ok(verify(loaded.store));await zoom(next);await painted(next,mark);await next.shot('actual-memorial-restart')
 await next.page.keyboard.press('h');await next.page.locator('#health[open]').waitFor();await next.page.locator('#healthStats').click();const entry=next.page.locator('#memories .entry').filter({hasText:'Памятная отметка'});await entry.waitFor();await entry.scrollIntoViewIfNeeded();assert.match(await entry.textContent(),/Найдите дневник для обучения двум навыкам до уровня 3\./);await next.shot('actual-memorial-journal-restart');await closeHealth(next)
 console.log('ROTLINE_HUMAN_MEMORIAL_BROWSER '+JSON.stringify({plan:plan.id,room,door:door.id,root:root.id,record:record.key,diary:record.diary,worldMark:mark,bodyMove:distance(moved,bodyAt),donorChalk:[100,90],peerChalk:100,morale:[before[0],before[0]+4],peerMorale:before[1],sameRecord:true,sameBody:true,sameDiary:true,sameMark:true,repeatDenied:true,rotation:true,restart:true,nativeProfiles:3}))
})
