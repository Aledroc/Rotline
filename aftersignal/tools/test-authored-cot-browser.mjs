import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {authoredCotFixture} from '../tests/authored-cot-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],f=authoredCotFixture(ids),{w:world,bed,sleepAt,peerAt}=f
process.env.ROTLINE_OSM_ENDPOINT='off'
const name='rotline.authoredCot'
async function painted(v,actor,shot){
 await v.page.bringToFront();await v.page.evaluate(n=>performance.clearMarks(n),name)
 await v.page.waitForFunction(({name,actor,bed})=>performance.getEntriesByName(name).some(e=>e.detail.actor===actor&&e.detail.bed===bed),{name,actor,bed:bed.id},{timeout:12000})
 const detail=await v.page.evaluate(n=>performance.getEntriesByName(n).at(-1).detail,name)
 await v.shot(shot);return detail
}
async function zoom(v){await v.page.bringToFront();await v.page.mouse.move(640,350);for(let n=0;n<5;n++)await v.page.mouse.wheel(0,-100);await v.page.waitForTimeout(300)}
await playtest({world,production:true,port:5503,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('real-authored-cot-sleeper',ids[0]),b=await open('real-authored-cot-peer',ids[1]);await a.wait((p,w)=>distance(p,sleepAt)<.10&&w.players[b.id]?.online,'actual existing authored bed and peer');await b.wait(p=>distance(p,peerAt)<.10,'actual peer same room')
 assert.equal(a.me.sleepCot,undefined);await zoom(a);await a.shot('actual-cot-awake')
 const pos={x:a.me.x,y:a.me.y,level:a.me.level},peer={x:b.me.x,y:b.me.y,level:b.me.level}
 const equalPos=p=>p.x===pos.x&&p.y===pos.y&&p.level===pos.level
 await a.page.keyboard.press('t');await a.wait(p=>p.wake>0&&p.sleepCot===bed.id,'actual T sleep same authored cot');await b.wait((_,w)=>w.players[a.id]?.sleepCot===bed.id&&w.players[a.id]?.wake>0,'actual peer same confirmed cot')
 const own=await painted(a,a.id,'actual-cot-asleep');assert.ok(equalPos(a.me));await a.page.keyboard.press('x');const rotated=await painted(a,a.id,'actual-cot-asleep-turned');assert.ok(equalPos(a.me))
 await zoom(b);const observed=await painted(b,a.id,'actual-cot-peer');assert.equal(b.me.sleepCot,undefined);assert.deepEqual({x:b.me.x,y:b.me.y,level:b.me.level},peer);assert.ok(equalPos(b.world.players[a.id]))
 await a.page.bringToFront();await a.page.keyboard.press('t');await a.wait(p=>!p.wake&&!p.sleepCot&&equalPos(p),'actual T wake same original position');await b.wait((_,w)=>!w.players[a.id].wake&&!w.players[a.id].sleepCot,'peer clears actual cot')
 await a.page.evaluate(n=>performance.clearMarks(n),name);const tick=a.world.t;await a.wait((p,w)=>w.t>=tick+8&&!p.wake,'real fresh frames awake');assert.equal(await a.page.evaluate(n=>performance.getEntriesByName(n).length,name),0);await a.shot('actual-cot-awake-turned')
 // Reconnect same untouched saved actor; wake and transient pose are not saved.
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();const next=await open('real-authored-cot-restarted',ids[0]);await next.wait(p=>equalPos(p)&&!p.wake&&!p.sleepCot,'same original interaction point after actual restart');assert.ok(!JSON.stringify(read()).includes('"sleepCot"'))
 await next.page.bringToFront();await next.page.keyboard.press('t');await next.wait(p=>p.wake>0&&p.sleepCot===bed.id,'new actual T sleep after restart');await zoom(next);const again=await painted(next,next.id,'actual-cot-restart')
 console.log('ROTLINE_AUTHORED_COT_BROWSER '+JSON.stringify({plan:f.plan.id,bed:bed.id,own,rotated,observed,restarted:again,position:pos,peer,unchangedPosition:true,peerVisibility:true,wakeClear:true,transient:true,profiles:3}))
})
