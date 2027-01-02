import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {playtest} from './playtest.mjs'
import {wallMotionFixture,ids} from '../tests/wall-motion-fixture.ts'
import {planAt} from '../worldgen/scene.ts'
import {distance} from '../tests/road-density-fixture.ts'
const {world,scene,route}=wallMotionFixture()
await playtest({world,port:5490,production:true},async({open})=>{
 const a=await open('q13-wall-actor',ids[0],{query:'&wallCutMotion=1',beforeGoto:async page=>{
  await page.addInitScript(()=>{
   let armed='',recorded={};globalThis.armWallCapture=name=>{armed=name};globalThis.readWallCapture=()=>recorded
   new PerformanceObserver(list=>{if(!armed||!list.getEntries().some(e=>e.name==='rotline.wallCutMotion'&&e.detail.active&&e.detail.progress>.1&&e.detail.progress<.9&&Math.abs(e.detail.height-e.detail.target)>.05))return
    const name=armed;armed='';const canvas=document.querySelector('canvas');if(!canvas)return
    // Copy an actual native painted intermediate Canvas frame once, not
    // a synthetic or modified state. Encoding is asynchronous.
    canvas.toBlob(blob=>{if(!blob)return;const reader=new FileReader();reader.onload=()=>recorded[name]=reader.result;reader.readAsDataURL(blob)},'image/png')
   }).observe({entryTypes:['mark']})
  })
 }}),b=await open('q13-wall-peer',ids[1]);const page=a.page,kb=page.keyboard
 await a.wait((m,w)=>w.players[ids[1]]?.online&&distance(m,route.start)<.015,'actual outside house and peer');await page.bringToFront();await page.mouse.move(640,350);for(let n=0;n<7;n++)await page.mouse.wheel(0,-100);await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled));await a.shot('actual-q13-wall-outside')
 await page.locator('#use').filter({hasText:'Открыть'}).waitFor();await kb.press('e');await a.wait((_,w)=>w.geo.changes[route.door.id]?.open,'actual original door opened');await b.wait((_,w)=>w.geo.changes[route.door.id]?.open,'actual peer sees same door')
 async function arm(name){await page.evaluate(n=>{performance.clearMarks('rotline.wallCutMotion');globalThis.armWallCapture(n)},name)}
 async function settled(q){await page.waitForFunction(({id,q})=>performance.getEntriesByName('rotline.wallCutMotion').some(e=>e.detail.plan===id&&e.detail.quarter===q&&!e.detail.active&&e.detail.target===.43&&e.detail.height===.43),{id:route.plan.id,q},{timeout:12000})
  const rows=await page.evaluate(()=>performance.getEntriesByName('rotline.wallCutMotion').map(e=>e.detail)),active=rows.filter(v=>v.active&&v.quarter===q),middle=active.filter(v=>v.progress>0&&v.progress<1&&Math.abs(v.height-v.target)>.04),final=rows.find(v=>!v.active&&v.quarter===q&&v.target===.43)
  assert(active.length&&middle.length&&final,'actual wall interpolation seen between start and exact old target '+JSON.stringify(rows.slice(0,8)));const ms=final.at-active[0].at;assert(ms>=145&&ms<=350,'actual 150ms time-based transition '+ms)
  assert(middle.every(r=>r.height>=.43&&r.height<=3.1));return {quarter:q,ms,activeFrames:new Set(active.map(x=>x.at)).size,intermediateFrames:new Set(middle.map(x=>x.at)).size,heights:[...new Set(middle.map(x=>Math.round(x.height*1000)/1000))].slice(0,16),target:final.height}
 }
 await arm('entry');await kb.down('c');await kb.down(route.key);try{await a.wait(m=>planAt(scene,m)?.id===route.plan.id&&distance(m,route.mid)>.55,'actual physical crossing through existing exterior door',18000)}finally{await kb.up(route.key);await kb.up('c')}
 const entry=await settled(0);await a.wait(m=>m.motion.pace<.02,'actual settled actor after release');const inside={x:a.me.x,y:a.me.y,level:a.me.level};await b.wait((_,w)=>distance(w.players[ids[0]],inside)<.12,'actual peer sees entered player');await a.shot('actual-q13-wall-inside-settled')
 await arm('rotate');await kb.press('x');const turn=await settled(1);await a.shot('actual-q13-wall-rotated-settled');await arm('reverse');await kb.press('q');const reverse=await settled(0);await a.shot('actual-q13-wall-restored-camera')
 await kb.down('c');await kb.down(route.back);try{await a.wait(m=>!planAt(scene,m)&&distance(m,route.mid)>.55,'actual physical exit through same open door',18000)}finally{await kb.up(route.back);await kb.up('c')}
 await a.wait(m=>m.motion.pace<.02,'actual re-exit release');const exit={x:a.me.x,y:a.me.y,level:a.me.level};await b.wait((_,w)=>distance(w.players[ids[0]],exit)<.12,'actual peer sees same exit');assert(a.world.geo.changes[route.door.id]?.open);await a.shot('actual-q13-wall-exited')
 const shots=await page.evaluate(()=>globalThis.readWallCapture());for(const name of ['entry','rotate']){const raw=shots[name];assert(typeof raw==='string'&&raw.startsWith('data:image/png;base64,'),'actual intermediate native canvas frame '+name);if(process.env.MAP_OUT)writeFileSync(join(process.env.MAP_OUT,'actual-q13-wall-intermediate-'+name+'.png'),Buffer.from(raw.split(',')[1],'base64'))}
 console.log('ROTLINE_Q13_WALL_NATIVE '+JSON.stringify({region:world.region,plan:route.plan.id,door:route.door.id,entry,turn,reverse,inside,exit,peerActual:true,doorActual:true,intermediateActualCanvas:Object.keys(shots)}))
})
