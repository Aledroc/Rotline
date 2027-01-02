import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {infectedOpenViewFixture,infectedWallViewFixture} from '../tests/infected-view-fixture.ts'
import {infectedRenderer} from '../infected/art.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
process.env.ROTLINE_OSM_ENDPOINT='off'
const wrap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
async function record(v,opts,name='rotline.infectedCone'){
 await v.page.bringToFront();await v.page.evaluate(n=>performance.clearMarks(n),name)
 const arg={...opts,name};await v.page.waitForFunction(o=>performance.getEntriesByName(o.name).some(e=>{const d=e.detail,ids=d?.ids??[];return (!o.yes||o.yes.every(k=>ids.includes(k)))&&(!o.no||o.no.every(k=>!ids.includes(k)))&&(o.aiming===undefined||d.aiming===o.aiming)&&(o.angle===undefined||d.angle===o.angle)&&(o.hover===undefined||d.hover===o.hover)}),arg,{timeout:10000})
 return v.page.evaluate(o=>performance.getEntriesByName(o.name).findLast(e=>{const d=e.detail,ids=d?.ids??[];return (!o.yes||o.yes.every(k=>ids.includes(k)))&&(!o.no||o.no.every(k=>!ids.includes(k)))&&(o.aiming===undefined||d.aiming===o.aiming)&&(o.angle===undefined||d.angle===o.angle)&&(o.hover===undefined||d.hover===o.hover)}).detail,arg)
}
const poseArt=infectedRenderer()
async function pointAt(v,uid,view){
 // Actual stationary native art torso, same current public actor identity,
 // camera matrix and original body part offset as aimZone. No injection.
 const z=v.world.mobs.find(q=>q.uid===uid);assert.ok(z);poseArt.observe(v.world.mobs,v.world.t);const part=poseArt.parts(z,v.world.t,view.angle).find(p=>p.zone==='torso');assert.ok(part)
 const a=Math.PI*view.angle/2,c=Math.cos(a),s=Math.sin(a),k=view.zoom,x=z.x-view.camera.x,y=z.y-view.camera.y
 await v.page.mouse.move(640+k*((c+s)*x+(c-s)*y+part.x),360+k*((c-s)*x/2-(c+s)*y/2+part.y))
}
const id=randomUUID(),f=infectedOpenViewFixture(id),{w,front,rear,flank,near,yaw}=f,all=[front.uid,rear.uid,flank.uid,near.uid]
let first,aimed,turned
await playtest({world:w,port:5498,production:true,viewport:{width:1280,height:720}},async({open,read})=>{
 const v=await open('real-infected-world-view',id);await v.wait((p,state)=>all.every(uid=>state.mobs.some(z=>z.uid===uid))&&wrap(p.motion.yaw,yaw)<.02&&distance(p,f.origin)<.02,'real four saved living bodies and actual initial heading')
 first=await record(v,{yes:[front.uid,flank.uid,near.uid],no:[rear.uid],aiming:false,angle:0});assert.ok(wrap(first.yaw,yaw)<.02);await record(v,{yes:[front.uid,flank.uid,near.uid],no:[rear.uid],aiming:false},'rotline.infectedCapture')
 await pointAt(v,rear.uid,first);await record(v,{yes:[front.uid,flank.uid,near.uid],no:[rear.uid],hover:null,angle:0});await v.shot('actual-infected-forward-hidden-rear')
 // Actual camera rotation does not change the world heading or cone.
 await v.page.keyboard.press('x');const rotated=await record(v,{yes:[front.uid,flank.uid,near.uid],no:[rear.uid],angle:1});assert.ok(wrap(rotated.yaw,yaw)<.02);await v.shot('actual-infected-camera-turned');await v.page.keyboard.press('q');await record(v,{yes:[front.uid,flank.uid,near.uid],no:[rear.uid],angle:0})
 // Real held aim aimed along the present facing, not a synthetic cone test.
 await v.page.mouse.move(950,360);await v.page.mouse.down({button:'right'});await v.wait(p=>p.aiming&&wrap(p.motion.yaw,yaw)<.2,'actual held aim in same direction');aimed=await record(v,{yes:[front.uid,near.uid],no:[rear.uid,flank.uid],aiming:true,angle:0});await record(v,{yes:[front.uid,near.uid],no:[rear.uid,flank.uid],aiming:true},'rotline.infectedCapture');await v.shot('actual-infected-narrow-aim');await v.page.mouse.up({button:'right'});await v.wait(p=>!p.aiming,'actual aim release');await record(v,{yes:[front.uid,flank.uid,near.uid],no:[rear.uid],aiming:false,angle:0})
 // Actual held reverse walking input changes facing (not camera or forced
 // test state), short physical displacement and authoritative release.
 const start={x:v.me.x,y:v.me.y};await v.page.keyboard.down('a');try{await v.wait(p=>p.motion.pace>0&&wrap(p.motion.yaw,yaw+Math.PI)<.15,'actual physical turn toward former rear',6000)}finally{await v.page.keyboard.up('a')}
 await v.wait(p=>p.motion.pace===0&&wrap(p.motion.yaw,yaw+Math.PI)<.15,'actual movement release');assert.ok(distance(start,v.me)>.02&&distance(start,v.me)<1.5)
 turned=await record(v,{yes:[rear.uid,near.uid],no:[front.uid,flank.uid],aiming:false,angle:0});assert.ok(wrap(turned.yaw,yaw+Math.PI)<.15);await record(v,{yes:[rear.uid,near.uid],no:[front.uid,flank.uid],aiming:false},'rotline.infectedCapture');await pointAt(v,rear.uid,turned);await record(v,{yes:[rear.uid,near.uid],no:[front.uid,flank.uid],hover:rear.uid,angle:0});await v.shot('actual-infected-turn-reveals-same-body')
 assert.ok(all.every(uid=>v.world.mobs.some(z=>z.uid===uid)),'presentation only: common packet still contains all actual bodies');assert.ok([front,rear,flank,near].every(z=>read().mobs.find(q=>q.uid===z.uid)?.lootRoot===z.lootRoot),'same actual body/root, not respawn')
 console.log('ROTLINE_ACTUAL_INFECTED_OPEN '+JSON.stringify({road:f.road,initial:first.ids,aimed:aimed.ids,turned:turned.ids,actualTurnTravel:distance(start,v.me),cameraStable:true,hoverRear:rear.uid,commonRoster:all,physicalIDs:true}))
})
const wallID=randomUUID(),g=infectedWallViewFixture(wallID),uid=g.z.uid
async function doorAction(v,op){await v.page.bringToFront();const buttons=await v.hold(),index=await buttons.evaluateAll((rows,[id,op])=>rows.findIndex(b=>{const [key,kind]=JSON.parse(b.dataset.choice);return key===id&&kind===op&&b.getAttribute('aria-disabled')==='false'}),[g.door.id,op]);assert.ok(index>=0,'real exact native door '+op);await buttons.nth(index).click();await v.wait((p,state)=>!!state.geo.changes[g.door.id]?.open===(op==='open'),'actual physical door '+op);await v.page.keyboard.press('Escape');await v.page.locator('#actions').waitFor({state:'hidden'});await v.page.evaluate(()=>document.activeElement?.blur())}
await playtest({world:g.w,port:5499,production:true,viewport:{width:1280,height:720}},async({open})=>{
 const v=await open('real-infected-near-wall',wallID);await v.wait((p,state)=>state.mobs.some(z=>z.uid===uid&&distance(z,p)<1.5)&&wrap(p.motion.yaw,g.yaw)<.02,'real living infected <1.5m behind actual door')
 const closed=await record(v,{no:[uid],aiming:false});await record(v,{no:[uid]},'rotline.infectedCapture');await pointAt(v,uid,closed);await record(v,{no:[uid],hover:null});await v.shot('actual-infected-near-wall-blocked')
 await doorAction(v,'open');const revealed=await record(v,{yes:[uid],aiming:false});await record(v,{yes:[uid]},'rotline.infectedCapture');assert.ok(wrap(revealed.yaw,g.yaw)<.02,'near rule works behind actual facing only when LOS opens');await v.shot('actual-infected-near-door-open');await doorAction(v,'close');await record(v,{no:[uid]});await record(v,{no:[uid]},'rotline.infectedCapture');await v.shot('actual-infected-near-door-reclosed')
 console.log('ROTLINE_ACTUAL_INFECTED_NEAR_WALL '+JSON.stringify({door:g.door.id,uid,distance:distance(g.p,g.z),closed:closed.ids,open:revealed.ids,reclosedHidden:true,actualInputs:true}))
})
