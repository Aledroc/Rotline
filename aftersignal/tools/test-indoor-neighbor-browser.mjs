import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {wallMotionFixture,ids} from '../tests/wall-motion-fixture.ts'
import {planAt} from '../worldgen/scene.ts'
import {distance} from '../tests/road-density-fixture.ts'
const variant=process.env.ROTLINE_INDOOR_VARIANT??'after'
const {world,scene,route}=wallMotionFixture()
 // Prepare same legal pre-existing interior save for exact paired screenshots.
Object.assign(world.players[ids[0]],route.inside,{track:undefined});assert.equal(planAt(scene,world.players[ids[0]]),route.plan)
await playtest({world,port:5491,production:true},async({open})=>{
 const a=await open('q13-indoor-a',ids[0],{query:'&wallCutMotion=1'}),b=await open('q13-indoor-b',ids[1]),page=a.page,kb=page.keyboard
 await a.wait((m,w)=>w.players[ids[1]]?.online&&distance(m,route.inside)<.015&&planAt(scene,m)?.id===route.plan.id,'actual same restored indoor floor');await page.bringToFront();await page.mouse.move(640,350);for(let n=0;n<7;n++)await page.mouse.wheel(0,-100);await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 const start={x:a.me.x,y:a.me.y,level:a.me.level??0}
 async function sample(name,q){
  const frames=a.frames;await a.wait((_,w)=>a.frames>=frames+3,'actual fresh native socket and paint')
  if(q!==undefined)await page.waitForFunction(({id,q})=>performance.getEntriesByName('rotline.wallCutMotion').some(e=>e.detail.plan===id&&e.detail.quarter===q&&!e.detail.active&&e.detail.target===.43&&e.detail.height===.43),{id:route.plan.id,q})
  await a.shot('actual-q13-indoor-'+variant+'-'+name);return {x:a.me.x,y:a.me.y,level:a.me.level??0,frames:a.frames-frames}
 }
 const first=await sample('angle0',0);await page.evaluate(()=>performance.clearMarks('rotline.wallCutMotion'));await kb.press('x');const rotated=await sample('angle1',1);assert(distance(a.me,start)<.015)
 await page.evaluate(()=>performance.clearMarks('rotline.wallCutMotion'));await kb.press('q');const restored=await sample('restored',0);assert(distance(a.me,start)<.015)
 // Real native E opens actual same exterior door; no map or game mutation.
 await page.locator('#use').filter({hasText:'Открыть'}).waitFor();await kb.press('e');await a.wait((_,w)=>w.geo.changes[route.door.id]?.open,'actual original door opened');await b.wait((_,w)=>w.geo.changes[route.door.id]?.open,'actual peer sees door')
 await kb.down('c');await kb.down(route.back);try{await a.wait(m=>!planAt(scene,m)&&distance(m,route.mid)>.55,'actual physical exit',18000)}finally{await kb.up(route.back);await kb.up('c')}
 await a.wait(m=>m.motion.pace<.02,'real authoritative stop');const exited=await sample('exited');await b.wait((_,w)=>distance(w.players[ids[0]],exited)<.12,'actual peer sees exit')
 await kb.down('c');await kb.down(route.key);try{await a.wait(m=>planAt(scene,m)?.id===route.plan.id&&distance(m,route.mid)>.55,'actual physical reentry',18000)}finally{await kb.up(route.key);await kb.up('c')}
 await a.wait(m=>m.motion.pace<.02,'actual authoritative stop inside');const reentered=await sample('reentered',0);await b.wait((_,w)=>distance(w.players[ids[0]],reentered)<.12,'actual peer sees reentry');assert(a.world.geo.changes[route.door.id]?.open)
 console.log('ROTLINE_Q13_INDOOR_NATIVE '+JSON.stringify({variant,region:world.region,plan:route.plan.id,door:route.door.id,start,first,rotated,restored,exited,reentered,peerActual:true,doorActual:true}))
})
