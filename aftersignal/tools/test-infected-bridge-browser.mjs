import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {bridgeFixture} from '../tests/infected-bridge-fixture.ts'
import {axis,offset,lerp} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
// Real published OSM bridge + actual water, actual native two player inputs,
// no injected runtime world changes. Existing in-world cue and actual steps.
const ids=[randomUUID(),randomUUID()],{world,bridge,bodies}=bridgeFixture(ids,2),uids=bodies.map(m=>m.uid),roots=bodies.map(m=>m.lootRoot),toward=axis(bridge.exit,bridge.entry),mid={...offset(bridge.exit,toward,Math.min(1.7,bridge.lane.meters*.24)),level:0}
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(x,target,near=.16){await x.page.bringToFront();const kb=x.page.keyboard;await kb.down('c');try{for(let i=0;i<100;i++){const dx=target.x-x.me.x,dy=target.y-x.me.y,d=Math.hypot(dx,dy);if(d<near)return;const dot=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y),n=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b);for(const k of n.keys)await kb.down(k);await x.page.waitForTimeout(d>.6?120:60);for(const k of n.keys.slice().reverse())await kb.up(k);await x.page.waitForTimeout(45)}assert.fail('native real bridge foot approach unreachable '+JSON.stringify({target,p:[x.me.x,x.me.y],track:x.me.track}))}finally{await kb.up('c')}}
await playtest({world,port:5428,production:true,viewport:{width:1280,height:720}},async({open,read})=>{
 const [a,b]=await Promise.all([open('bridge-far-bank',ids[0]),open('bridge-native-peer',ids[1])]);const mobs=x=>x.world.mobs.filter(m=>uids.includes(m.uid)),entered=new Set(),crossed=new Set();function observe(x){for(const z of mobs(x)){if(z.track?.lane===bridge.lane.id)entered.add(z.uid);else if(entered.has(z.uid)&&!z.track&&distance(z,bridge.end)<bridge.lane.meters*.45)crossed.add(z.uid)}}
 await a.page.bringToFront();for(let n=0;n<3;n++)await a.page.mouse.wheel(0,-110);await a.shot('actual-infected-bridge-far-bank-start');assert.equal(a.me.track,undefined)
 await b.page.bringToFront();for(let n=0;n<4;n++)await b.page.mouse.wheel(0,-110);await steer(b,bridge.exit,.14);await steer(b,mid,.13);await b.wait(p=>p.track?.lane===bridge.lane.id,'real player walks onto exact mapped pedestrian bridge');let memory=false;await b.wait(()=>{observe(b);const s=read();memory||=s.mobs.filter(z=>uids.includes(z.uid)).some(z=>z.sight?.last?.track?.lane===bridge.lane.id||z.heard?.track?.lane===bridge.lane.id);return mobs(b).some(z=>z.track?.lane===bridge.lane.id)&&memory},'actual infected reaches same real deck and a private direct track receipt',15000)
 await b.shot('actual-infected-bridge-same-deck');assert.ok(mobs(b).every(m=>!('sight' in m)&&!('heard' in m)));await b.page.keyboard.press('x');await b.shot('actual-infected-bridge-water-and-deck');await b.page.keyboard.press('q');
 // The actual peer retreats off the native lane, and the already acquired
 // infected follow the physically connected exit rather than dropping to land.
 await steer(b,bridge.exit,.13);await steer(b,bridge.end,.18);await b.wait(p=>!p.track,'actual peer reaches far bank');await a.page.bringToFront();
 // The slow peer left the observed raised deck silently. The hostile memory
 // correctly cannot know its unseen new ground coordinates. Supply a genuine
 // new legal G noise action on the dry far bank, not a test-injected cue.
 const before=read(),oldNoise=before.noise.end,seq=before.eventSerial;await a.page.mouse.move(640,360);await a.page.keyboard.press('g');await a.wait(()=>{const q=read().noise;return q.end>oldNoise&&!q.track&&distance(q,a.me)<1},'native ground G noise actually produced',10000);const cue=read().noise;await a.wait(()=>read().mobs.filter(z=>uids.includes(z.uid)).some(z=>z.heard?.seq>seq&&!z.heard.track&&distance(z.heard,cue)<.1),'actual infected acquires fresh legal ground cue',12000)
 try{await a.wait(()=>{observe(a);return crossed.size>=1},'same actual infected crosses physical exit to original far bank',20000);await a.shot('actual-infected-bridge-crossed');await a.wait(()=>{observe(a);return crossed.size===uids.length},'two independent native infected cross',16000)}catch(error){const s=read();console.log('ROTLINE_ACTUAL_BRIDGE_FAILURE_STATE '+JSON.stringify({cue,entered:[...entered],crossed:[...crossed],players:ids.map(id=>({id,x:s.players[id].x,y:s.players[id].y,track:s.players[id].track})),mobs:s.mobs.filter(z=>uids.includes(z.uid)).map(z=>({uid:z.uid,x:z.x,y:z.y,track:z.track,heard:z.heard,last:z.sight?.last,search:z.sight?.search}))}));throw error}
 const saved=read();for(const [i,uid] of uids.entries()){const z=saved.mobs.find(o=>o.uid===uid);assert.ok(z&&z.lootRoot===roots[i]);assert.ok(saved.store.roots[roots[i]]);assert.ok(verify(saved.store))}
 await a.shot('actual-infected-bridge-both-crossed');console.log('ROTLINE_ACTUAL_CHROMIUM_BRIDGE '+JSON.stringify({id:bridge.lane.id,length:bridge.lane.meters,water:true,actualPeerDeckAndExit:true,actualTrackedMemory:memory,actualNewGroundCue:true,entered:[...entered],crossed:[...crossed],samePhysicalIds:true,private:true}))
})
