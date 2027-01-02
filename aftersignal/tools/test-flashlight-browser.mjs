import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {flashlightFixture} from '../tests/flashlight-fixture.ts'
import {playtest} from './playtest.mjs'
process.env.ROTLINE_OSM_ENDPOINT='off'
const ids=[randomUUID(),randomUUID()],f=flashlightFixture(ids),{w,door,probes,batteries,torches}=f
async function painted(v,lo,hi=16.01){
 await v.page.bringToFront();await v.page.evaluate(()=>performance.clearMeasures('rotline.flashlight'))
 await v.page.waitForFunction(([lo,hi])=>performance.getEntriesByName('rotline.flashlight').some(e=>e.detail&&e.detail.centreReach>=lo&&e.detail.centreReach<=hi),[lo,hi],{timeout:12000})
 const d=await v.page.evaluate(([lo,hi])=>{const e=performance.getEntriesByName('rotline.flashlight').findLast(e=>e.detail&&e.detail.centreReach>=lo&&e.detail.centreReach<=hi);return {...e.detail,cost:e.duration}},[lo,hi]);assert.equal(d.core,24);assert.equal(d.peripheral,54);assert.equal(d.range,16);assert.ok(d.rays<=93&&d.wallCount<=320);return d
}
async function toggle(v,i,on){await v.page.bringToFront();await v.page.keyboard.press('f');await v.wait(p=>p.light===on&&(on?p.torchId===torches[i]&&p.directionalLight===true:p.directionalLight===undefined),'actual physical F flashlight '+on,10000);await v.page.waitForTimeout(180)}
async function choose(v,op){await v.page.bringToFront();const actions=await v.hold(),n=await actions.evaluateAll((buttons,[id,op])=>buttons.findIndex(b=>{const [subject,kind]=JSON.parse(b.dataset.choice);return subject===id&&kind===op&&b.getAttribute('aria-disabled')==='false'}),[door.id,op]);assert.ok(n>=0,'real exact door '+op);await actions.nth(n).click();await v.wait((p,state)=>!!state.geo.changes[door.id]?.open===(op==='open'),'real shared door '+op);await v.page.keyboard.press('Escape');await v.page.locator('#actions').waitFor({state:'hidden'});await v.page.evaluate(()=>document.activeElement?.blur());await v.page.waitForTimeout(150)}
async function sample(v,d){return v.page.evaluate(({d,probes})=>{
 const canvas=document.querySelector('canvas'),g=canvas.getContext('2d'),[a,b,c,e,x,y]=d.basis
 return probes.map(q=>{const dx=q.x-d.x,dy=q.y-d.y,u=Math.round(x+a*dx+c*dy),v=Math.round(y+b*dx+e*dy);if(u<4||v<4||u>=canvas.width-4||v>=canvas.height-4)throw Error('actual probe outside view');const data=g.getImageData(u-3,v-3,7,7).data;let n=0;for(let i=0;i<data.length;i+=4)n+=(data[i]+data[i+1]+data[i+2])/3;return n/(data.length/4)})
 },{d,probes})}
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
await playtest({world:w,port:5496,production:true,viewport:{width:1280,height:720}},async({open,read})=>{
 const a=await open('flashlight-closed',ids[0]),b=await open('flashlight-peer',ids[1]);await a.wait((p,state)=>state.players[ids[1]]?.online&&Math.abs(p.motion.yaw-f.yaw)<.02,'real actual door-facing actor and peer');await b.wait((p,state)=>state.players[ids[0]]?.online&&Math.abs(p.motion.yaw-f.peerYaw)<.02,'real peer opposite door')
 await toggle(a,0,true);const closed=await painted(a,.78,1.12),closedLit=await sample(a,closed);await a.shot('actual-flashlight-closed');await toggle(a,0,false);const closedDark=await sample(a,closed);await a.shot('actual-flashlight-off-closed');const blocked=delta(closedLit,closedDark);assert.ok(Math.max(...blocked.map(Math.abs))<4,'closed physical door: no light behind it '+JSON.stringify(blocked))
 await choose(a,'open');await b.wait((p,state)=>state.geo.changes[door.id]?.open===true,'actual other client sees real opened door');await toggle(a,0,true);const opened=await painted(a,2.95),openLit=await sample(a,opened);await a.shot('actual-flashlight-open');await toggle(a,0,false);const openDark=await sample(a,opened);await a.shot('actual-flashlight-open-off');const gain=delta(openLit,openDark);assert.ok(Math.max(...gain)>8,'real opened doorway light reaches selected floor pixels '+JSON.stringify(gain));assert.ok(opened.centreReach>closed.centreReach+1.6)
 await toggle(a,0,true);await a.page.keyboard.press('x');await a.page.waitForTimeout(250);const rotated=await painted(a,2.95);assert.ok(Math.abs(rotated.centreReach-opened.centreReach)<.04&&Math.abs(rotated.yaw-opened.yaw)<.02);assert.notDeepEqual(rotated.basis,opened.basis);await a.shot('actual-flashlight-rotated');await a.wait(()=>read().store.items[batteries[0]].charge<100,'actual durable finite flashlight battery drain',7000)
 await toggle(b,1,true);const peer=await painted(b,2.75);await b.shot('actual-flashlight-peer');await b.wait(()=>read().store.items[batteries[1]].charge<100,'second actual finite battery drain',7000);await a.wait((p,state)=>state.players[ids[1]].light===true,'peer actual public light on')
 // Real re-close: extinguish neither battery artificially; both see change,
 // then actual own fan must contract again, after camera rotation unchanged.
 await a.page.bringToFront();await choose(a,'close');await b.wait((p,state)=>!state.geo.changes[door.id]?.open,'actual peer door closes');const reclosed=await painted(a,.78,1.12);assert.ok(Math.abs(reclosed.centreReach-closed.centreReach)<.04);await a.shot('actual-flashlight-reclosed');await toggle(a,0,false);await toggle(b,1,false)
 console.log('ROTLINE_ACTUAL_FLASHLIGHT_BROWSER '+JSON.stringify({region:w.region,door:door.id,closed:closed.centreReach,opened:opened.centreReach,rotated:rotated.centreReach,peerReach:peer.centreReach,reclosed:reclosed.centreReach,blockedPixelDelta:blocked,openPixelGain:gain,wallRays:[closed.rays,opened.rays,peer.rays],core:24,peripheral:54,range:16,actualBattery:batteries.map(id=>read().store.items[id].charge),individualRenderSamples:[closed.cost,opened.cost,rotated.cost],peer:true,actualInputs:true}))
})

// Same real current floor, separately saved actual table lamp only. Generic F
// still uses the original diffuse light, not a directional torch marker.
const other=flashlightFixture([randomUUID()],['power_12'])
await playtest({world:other.w,port:5497,production:true,viewport:{width:1280,height:720}},async({open,read})=>{
 const id=Object.keys(other.w.players)[0],v=await open('real-desk-lamp',id),measure=()=>v.page.evaluate(()=>{const c=document.querySelector('canvas'),g=c.getContext('2d'),d=g.getImageData(c.width/2-22,c.height/2+8,44,20).data;let n=0;for(let i=0;i<d.length;i+=4)n+=(d[i]+d[i+1]+d[i+2])/3;return n/(d.length/4)})
 await v.page.bringToFront();await v.page.waitForTimeout(300);const dark=await measure();await v.shot('actual-desk-lamp-off');await v.page.evaluate(()=>performance.clearMeasures('rotline.flashlight'));await v.page.keyboard.press('f');await v.wait(p=>p.light&&p.torchId===other.torches[0]&&p.directionalLight===undefined,'actual physical table lamp retains diffuse marker');await v.page.waitForTimeout(350);const lit=await measure();assert.ok(lit>dark+4,'real diffuse table lamp brighter '+JSON.stringify({dark,lit}));assert.equal(await v.page.evaluate(()=>performance.getEntriesByName('rotline.flashlight').length),0);assert.ok(read().store.items[other.batteries[0]].charge<100);await v.shot('actual-desk-lamp-radial');await v.page.keyboard.press('f');await v.wait(p=>!p.light,'actual table lamp off')
 console.log('ROTLINE_ACTUAL_DESK_LIGHT '+JSON.stringify({realKind:read().store.items[other.torches[0]].definitionId,dark,lit,oldRadial:true,coarseMarkerAbsent:true}))
})
