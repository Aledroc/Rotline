import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {roomMemoryFixture,ids} from '../tests/room-memory-fixture.ts'
import {roomMemoryKey} from '../interiors/room-memory.ts'
import {zoneAt} from '../interiors/layout.ts'
import {distance} from '../tests/road-density-fixture.ts'
const {world,scene,route}=roomMemoryFixture(),{floor,plan,target,door,start,inside,mid}=route
await playtest({world,port:5493,production:true},async({open})=>{
 const a=await open('q13-memory-visitor',ids[0]),page=a.page,kb=page.keyboard
 await a.wait((m,w)=>distance(m,start)<.015&&w.geo.interiors===10&&!w.geo.changes[door.id]?.open,'actual current V10 saved hall/closed door')
 const hasTarget=async v=>v.page.evaluate(({key,floor,room,id})=>{try{return JSON.parse(localStorage.getItem(key)??'null')?.rows?.some(r=>r.floor===floor&&JSON.parse(r.scope)[0]===id&&r.rooms.includes(room))??false}catch{return false}},{key:roomMemoryKey,floor:plan.id,room:target.id,id:v.id})
 async function waitMemory(v,expected){await v.page.waitForFunction(({key,floor,room,id,value})=>{try{const rows=JSON.parse(localStorage.getItem(key)??'null')?.rows??[];return rows.some(r=>r.floor===floor&&JSON.parse(r.scope)[0]===id)&&rows.some(r=>r.floor===floor&&JSON.parse(r.scope)[0]===id&&r.rooms.includes(room))===value}catch{return false}},{key:roomMemoryKey,floor:plan.id,room:target.id,id:v.id,value:expected},{timeout:12000})}
 async function zoom(v){await v.page.bringToFront();await v.page.mouse.move(640,350);for(let n=0;n<2;n++)await v.page.mouse.wheel(0,-100);await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===25&&e.detail.settled))}
 async function action(v,op){
  await v.page.bringToFront();let rows=await v.hold(),i=await rows.evaluateAll((buttons,{id,op})=>buttons.findIndex(b=>{try{const [subject,kind]=JSON.parse(b.dataset.choice);return subject===id&&kind===op&&b.getAttribute('aria-disabled')==='false'}catch{return false}}),{id:door.id,op});assert(i>=0,'real exact native door '+op+' '+door.id)
  await rows.nth(i).click();await v.wait((_,w)=>!!w.geo.changes[door.id]?.open===(op==='open'),'real native door '+op)
  if(await v.page.locator('#actions').isVisible()){await v.page.keyboard.press('Escape');await v.page.locator('#actions').waitFor({state:'hidden'})}
  await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur())
 }
 async function cross(key,insideWanted){
  await kb.down('c');await kb.down(key);try{await a.wait(m=>(zoneAt(floor,m).id===target.id)===insideWanted&&distance(m,mid)>.65,'actual physical crossing '+insideWanted,18000)}finally{await kb.up(key);await kb.up('c')}
  await a.wait(m=>m.motion.pace<.02,'actual authoritative stop after released keys')
  return {x:a.me.x,y:a.me.y,level:a.me.level??0}
 }
 await zoom(a);await waitMemory(a,false);assert.equal(await hasTarget(a),false);await a.shot('actual-q13-memory-unknown')
 await action(a,'open');const visited=await cross(route.key,true);await waitMemory(a,true);assert.equal(zoneAt(floor,a.me).id,target.id);await a.shot('actual-q13-memory-visited')
 const returned=await cross(route.back,false);await action(a,'close');await waitMemory(a,true);assert(distance(returned,start)<.45);await a.shot('actual-q13-memory-remembered')
 // A second actual profile joins only AFTER the target door became closed;
 // it never witnessed the open passage and has no copied local memory.
 const b=await open('q13-memory-never-visited',ids[1]);await b.wait((m,w)=>zoneAt(floor,m).id!==target.id&&!w.geo.changes[door.id]?.open,'actual second independent unseen hero');await zoom(b);await waitMemory(b,false);assert.equal(await hasTarget(b),false);await b.shot('actual-q13-memory-other-profile')
 await page.bringToFront();const priorFrames=a.frames;await page.reload();await a.enter();await a.wait((m,w)=>a.frames>priorFrames&&distance(m,returned)<.15&&!w.geo.changes[door.id]?.open,'actual reconnect/reload same closed room');await zoom(a);await waitMemory(a,true);await a.shot('actual-q13-memory-reloaded')
 await action(a,'open');await b.wait((_,w)=>w.geo.changes[door.id]?.open,'actual peer sees reopen');await a.shot('actual-q13-memory-reopened')
 console.log('ROTLINE_Q13_MEMORY_NATIVE '+JSON.stringify({region:world.region,plan:plan.id,room:target.id,door:door.id,start,visited,returned,actualWalk:distance(start,visited),actualReturn:distance(visited,returned),visitorKnown:await hasTarget(a),peerNeverObservedBeforeReopen:true,actualReload:true,actualDoorReopened:true,peerActual:true}))
})
