import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {deckSpacingFixture} from '../tests/infected-deck-spacing-fixture.ts'
import {axis,distance2,leftNormal} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
// Same genuine existing Vaduz pedestrian bridge, physical saved dry banks,
// six actual ordinary infected. Actual native G noise and two independent
// player views; no injected running-game world changes.
const ids=[randomUUID(),randomUUID()],{world,scene,bridge,bodies,target}=deckSpacingFixture(ids,6),uids=bodies.map(m=>m.uid),roots=bodies.map(m=>m.lootRoot),u=axis(bridge.entry,bridge.exit),n=leftNormal(u),along=m=>(m.x-bridge.entry.x)*u.x+(m.y-bridge.entry.y)*u.y,side=m=>(m.x-bridge.entry.x)*n.x+(m.y-bridge.entry.y)*n.y
await playtest({world,production:true,port:5428,viewport:{width:1280,height:720}},async({open,read})=>{
 const [a,b]=await Promise.all([open('deck-spacing-far-bank',ids[0]),open('deck-spacing-peer',ids[1])])
 const mobs=v=>v.world.mobs.filter(m=>uids.includes(m.uid)),entered=new Set(),crossed=new Set(),peer=new Set();let maxMid=0,maxWidth=0,peakPairCount=0,midFrame
 function observe(v,other=false){
  const rows=mobs(v),middle=[]
  for(const z of rows){
   if(z.track?.lane===bridge.lane.id){
    if(other)peer.add(z.uid);else entered.add(z.uid)
    assert.ok(distance2(z,bridge.lane.a,bridge.lane.b)<=(bridge.lane.width/2-.32)**2+1e-5,'native rail, not fake side step')
    if(along(z)>1.3&&along(z)<bridge.lane.meters-1.3)middle.push(z)
   }else if(!other&&entered.has(z.uid)&&!z.track&&along(z)>=bridge.lane.meters-.15)crossed.add(z.uid)
  }
  if(!other&&middle.length>=2){
   maxMid=Math.max(maxMid,middle.length);const sides=middle.map(side),width=Math.max(...sides)-Math.min(...sides)
   if(width>maxWidth){maxWidth=width;midFrame={tick:v.world.t,positions:middle.map(m=>({uid:m.uid,x:m.x,y:m.y,track:m.track}))}}
   let separated=0;for(let i=0;i<middle.length;i++)for(let j=0;j<i;j++)if(distance(middle[i],middle[j])>=.45)separated++
   peakPairCount=Math.max(peakPairCount,separated)
  }
  return middle
 }
 await a.wait((p,v)=>v.region===world.region&&distance(p,target)<.1,'actual far bank saved profile')
 await b.wait((p,v)=>v.region===world.region&&distance(p,target)<2,'actual far bank peer')
 await a.page.bringToFront();await a.page.mouse.move(640,360);for(let i=0;i<3;i++)await a.page.mouse.wheel(0,-100)
 observe(a);observe(b,true);await a.shot('actual-deck-spacing-far-bank')
 const before=read(),oldNoise=before.noise.end,seq=before.eventSerial
 await a.page.keyboard.press('g')
 await a.wait(()=>{observe(a);observe(b,true);const q=read().noise;return q.end>oldNoise&&!q.track&&distance(q,a.me)<1},'real native G dry-bank noise',12000)
 const cue=read().noise
 await a.wait(()=>{observe(a);observe(b,true);return read().mobs.filter(z=>uids.includes(z.uid)).some(z=>z.heard?.seq>seq&&!z.heard.track&&distance(z.heard,cue)<.1)},'real now-heard cue authorizes approach',15000)
 await a.wait(()=>{const middle=observe(a);observe(b,true);return middle.length>=3&&Math.max(...middle.map(side))-Math.min(...middle.map(side))>.30},'actual on-deck multiple same-lane infected separated',30000)
 await a.shot('actual-deck-spacing-bridge-multiple')
 await b.page.bringToFront();await b.page.mouse.move(640,360);for(let i=0;i<3;i++)await b.page.mouse.wheel(0,-100);await b.page.keyboard.press('x');observe(a);observe(b,true);await b.shot('actual-deck-spacing-peer-angle')
 await a.page.bringToFront()
 try{
  await a.wait(()=>{observe(a);observe(b,true);return crossed.size===uids.length},'all same actual infected cleared real bridge exit',35000)
 }catch(error){const s=read();console.log('ROTLINE_REAL_DECK_SPACING_NATIVE_FAILURE',JSON.stringify({entered:[...entered],crossed:[...crossed],peer:[...peer],players:ids.map(id=>({id,hp:s.players[id]?.hp,x:s.players[id]?.x,y:s.players[id]?.y})),mobs:s.mobs.filter(z=>uids.includes(z.uid)).map(z=>({uid:z.uid,x:z.x,y:z.y,track:z.track,heard:z.heard,last:z.sight?.last}))}));throw error}
 await a.shot('actual-deck-spacing-crossed')
 const saved=read()
 for(const [i,uid] of uids.entries()){const z=saved.mobs.find(m=>m.uid===uid);assert.ok(z&&z.lootRoot===roots[i],'same original physical infected and loot identity')}
 assert.ok(verify(saved.store));assert.ok(peer.size>=2&&maxMid>=3&&maxWidth>.30&&peakPairCount>=2,'actual distinct peer/middle bodies')
 assert.ok(mobs(a).every(m=>!('sight' in m)&&!('heard' in m)),'private AI memory remains private')
 console.log('ROTLINE_ACTUAL_DECK_SPACING '+JSON.stringify({lane:bridge.lane.id,width:bridge.lane.width,bodyCount:uids.length,entered:entered.size,crossed:crossed.size,peer:peer.size,maxMid,maxWidth,peakPairCount,midFrame,actualCue:true,players:ids.map(id=>({hp:saved.players[id].hp})),sameRoots:true}))
})
