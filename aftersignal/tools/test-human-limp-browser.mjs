import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {humanLimpFixture,ids} from '../tests/human-limp-fixture.ts'
import {playtest} from './playtest.mjs'
import {distance} from '../worldgen/spatial.ts'
const {world,scene,fixture,seconds,trauma,recovery,initialHp}=humanLimpFixture()
await playtest({world,production:true,port:5496},async({open})=>{
 const a=await open('q13-limp-actor',ids[0],{query:'&heroLimp=1',beforeGoto:async page=>{
  await page.addInitScript(()=>{
   let pending,recorded={};globalThis.armHeroLimp=value=>{pending=value};globalThis.heroLimpCaptures=()=>recorded
   new PerformanceObserver(list=>{if(!pending)return;const m=list.getEntries().find(e=>e.name==='rotline.heroLimp'&&e.detail.key===pending.key&&e.detail.limp===pending.mask&&e.detail.step>.55&&e.detail.step<.85&&e.detail.walk>.3);if(!m)return
    const name=pending.name;pending=undefined;const canvas=document.querySelector('canvas');canvas?.toBlob(blob=>{if(!blob)return;const reader=new FileReader();reader.onload=()=>recorded[name]={raw:reader.result,mark:m.detail};reader.readAsDataURL(blob)},'image/png')
   }).observe({entryTypes:['mark']})
  })
 }}),b=await open('q13-limp-peer',ids[1],{query:'&heroLimp=1'}),page=a.page,kb=page.keyboard
 await a.wait((m,w)=>w.players[ids[1]]?.online&&distance(m,fixture.start)<.015&&m.body[6].trauma>=45,'actual same wounded hero and peer');await page.bringToFront();await page.mouse.move(640,350);for(let n=0;n<7;n++)await page.mouse.wheel(0,-100);await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 const start={x:a.me.x,y:a.me.y,level:a.me.level??0},life=a.me.vital.life
 await a.shot('actual-q13-limp-prior-still')
 async function walk(name,mask){
  await page.evaluate(({key,mask,name})=>{performance.clearMarks('rotline.heroLimp');globalThis.armHeroLimp({key,mask,name})},{key:a.id,mask,name});await b.page.evaluate(()=>performance.clearMarks('rotline.heroLimp'))
  const from={x:a.me.x,y:a.me.y,level:a.me.level??0}
  let pace,current
  await kb.down(fixture.direction.key);try{
   await a.wait(m=>distance(m,from)>.64&&m.motion.pace>.3&&(m.body[6].trauma>=45)===(mask===1),'actual walking '+name)
   pace=a.me.motion.pace;current=a.me.body[6].trauma
   await b.wait((_,w)=>{const p=w.players[ids[0]];return p?.motion.pace>.2&&(p.body[6].trauma>=45)===(mask===1)},'actual peer receives same moving injury '+name)
   await a.wait(m=>distance(m,from)>.98,'actual stride phase reached')
   await a.shot('actual-q13-limp-'+name+'-walking')
  }finally{await kb.up(fixture.direction.key)}
  await a.wait(m=>m.motion.pace<.02,'real authoritative release')
  const to={x:a.me.x,y:a.me.y,level:a.me.level??0}
  await page.waitForFunction(name=>!!globalThis.heroLimpCaptures()[name],name,{timeout:8000})
  const captured=await page.evaluate(name=>globalThis.heroLimpCaptures()[name],name)
  assert(captured.raw.startsWith('data:image/png;base64,')&&captured.mark.limp===mask)
  if(process.env.MAP_OUT)writeFileSync(join(process.env.MAP_OUT,'actual-q13-limp-'+name+'-phase.png'),Buffer.from(captured.raw.split(',')[1],'base64'))
  const peer=await b.page.evaluate(key=>performance.getEntriesByName('rotline.heroLimp').map(e=>e.detail).filter(e=>e.key===key),a.id)
  assert(peer.some(e=>e.limp===mask&&e.walk>.3),'real peer paints same native leg state '+JSON.stringify(peer.slice(0,6)))
  return {pace,trauma:current,meters:distance(from,to),to,actualPhase:captured.mark,peer:peer.find(e=>e.limp===mask&&e.walk>.3)}
 }
 const injured=await walk('injured',1)
 await kb.down(fixture.direction.back);try{await a.wait(m=>distance(m,start)<.22,'actual same route return',9000)}finally{await kb.up(fixture.direction.back)}
 await a.wait(m=>m.motion.pace<.02,'actual return release');assert(distance(a.me,start)<.4)
 // No artificial healing/teleport or state replacement. The real saved
 // bruise's existing recovery tick crosses the threshold in this session.
 await a.wait(m=>m.body[6].trauma<45,'actual natural game recovery below 45',Math.ceil((seconds+10)*1000));await b.wait((_,w)=>w.players[ids[0]]?.body[6].trauma<45,'actual peer observes recovered threshold')
 assert.equal(a.me.vital.life,life);const recovered=await walk('recovered-threshold',0);assert(injured.trauma>=45&&recovered.trauma<45&&recovered.pace>injured.pace)
 console.log('ROTLINE_Q13_LIMP_NATIVE '+JSON.stringify({region:world.region,plan:fixture.plan,initialTrauma:trauma,recovery,expectedSeconds:seconds,initialHp,actualLife:life,injured,recovered,actualRecovery:true,peerActual:true}))
})
