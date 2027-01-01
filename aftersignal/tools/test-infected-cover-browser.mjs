import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {coverFixture,actualCoverage} from '../tests/infected-cover-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// Real Vaduz native wall corner, one actual infected with retained stock.
// A real keyboard step exposes the same player; no injected world state.
const ids=[randomUUID(),randomUUID()],{world,cover,plan,body}=coverFixture(ids),uid=body.uid,root=body.lootRoot
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(x,target,near=.09){await x.page.bringToFront();const kb=x.page.keyboard;await kb.down('c');try{for(let i=0;i<45;i++){const dx=target.x-x.me.x,dy=target.y-x.me.y,d=Math.hypot(dx,dy);if(d<near)return;const dot=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y),n=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b);for(const k of n.keys)await kb.down(k);await x.page.waitForTimeout(d>.35?100:55);for(const k of n.keys.slice().reverse())await kb.up(k);await x.page.waitForTimeout(70)}assert.fail('native real partial cover step unreachable '+JSON.stringify({target,p:[x.me.x,x.me.y]}))}finally{await kb.up('c')}}
await playtest({world,port:5429,production:true,viewport:{width:1280,height:720}},async({open,read})=>{
 const [a,b]=await Promise.all([open('cover-actual-player',ids[0]),open('cover-remote-peer',ids[1])]),mob=x=>x.world.mobs.find(m=>m.uid===uid);await a.page.bringToFront();await a.wait(()=>!!mob(a),'actual original infected');for(let n=0;n<1;n++)await a.page.mouse.wheel(0,100);const start={...mob(a)},startT=a.world.t;assert.equal(actualCoverage(world,start,a.me),1);assert.ok(distance(start,a.me)>15.6&&distance(start,a.me)<24);await a.shot('actual-cover-shoulder-only-before')
 await a.wait((_,w)=>w.t>=startT+80,'four actual seconds hidden outside partial range');const hidden=read().mobs.find(m=>m.uid===uid);assert.ok(hidden&&!hidden.sight?.last&&!hidden.sight?.progress?.[ids[0]]);assert.ok(distance(start,mob(a))<.035);await a.shot('actual-cover-shoulder-only-stays-hidden')
 const old={...a.me};await steer(a,cover.full);await a.wait(p=>p.motion.crouch<.5,'actual player stands after careful step');assert.equal(actualCoverage(world,start,a.me),2);assert.ok(distance(old,a.me)>.30&&distance(old,a.me)<1.0);const now={...a.me};await a.shot('actual-cover-exposed')
 await a.wait(()=>{const z=read().mobs.find(m=>m.uid===uid);return z?.sight?.last&&distance(z.sight.last,now)<.25&&distance(z,start)>.4},'actual exposed player acquired and original infected begins chase',12000);await b.wait(()=>mob(b)&&distance(mob(b),start)>.35,'peer sees same physical original infected move');const acquired=read().mobs.find(m=>m.uid===uid);assert.equal(acquired.lootRoot,root);assert.ok(!('sight' in mob(a))&&!('heard' in mob(a)));await a.shot('actual-cover-exposure-chase');await a.page.keyboard.press('x');await a.shot('actual-cover-exposure-other-view')
 console.log('ROTLINE_ACTUAL_CHROMIUM_COVER '+JSON.stringify({plan:plan.id,initialDistance:distance(start,old),actualShoulderOnly:true,hiddenNativeTicks:startT+80-startT,actualStep:distance(old,now),fullCentre:true,chase:distance(start,acquired),samePhysicalId:uid,remotePeer:true,private:true}))
})
