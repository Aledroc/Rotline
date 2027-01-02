import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {deckSpacingFixture} from '../tests/infected-deck-spacing-fixture.ts'
import {tick} from '../sim.ts'
import {emit} from '../sound/events.ts'
import {axis,distance2,leftNormal} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {trackedLane,nextSurface} from '../worldgen/transport.ts'
import {waterAt} from '../worldgen/scene.ts'
const variant=process.env.ROTLINE_DECK_VARIANT??'after'
function run(count){
 const f=deckSpacingFixture(['p','q'],count),{w,scene,bridge,bodies}=f,lane=bridge.lane,ids=bodies.map(m=>m.uid)
 const inputs=new Map(f.ids.map(id=>[id,{x:0,y:0,run:false,slow:false}]))
 const u=axis(bridge.entry,bridge.exit),n=leftNormal(u),along=m=>(m.x-bridge.entry.x)*u.x+(m.y-bridge.entry.y)*u.y,side=m=>(m.x-bridge.entry.x)*n.x+(m.y-bridge.entry.y)*n.y
 const entered=new Map(),exited=new Map(),path=createHash('sha256'),samples=[]
 let pairTicks=0,closePairs=0,closeFrameTicks=0,maxWidth=0,maxConcurrent=0,midFrames=0,peakStep=0
 for(let k=0;k<440;k++){
  // Deterministic actual local server simulation, legal cue at the same
  // real dry-bank player's position, not a hidden target/teleport.
  if(k%80===0&&w.players.p.hp>0)emit(w,{x:w.players.p.x,y:w.players.p.y,level:0,type:'noise',radius:38,t:w.t})
  const previous=bodies.map(m=>({x:m.x,y:m.y,level:m.level??0,track:m.track&&{...m.track}}))
  const t=performance.now();tick(w,inputs);samples.push(performance.now()-t)
  const middle=[]
  for(const [i,m] of bodies.entries()){
   assert.equal(m.uid,ids[i]);assert.ok(m.hp>0&&w.mobs.includes(m),'same real live infected/identity, no duplicated body')
   const old=previous[i],d=distance(old,m)
   if(m.track||old.track){peakStep=Math.max(peakStep,d);assert.ok(d<=1.35/20+1e-5,'native ordinary body fixed step, never moved/teleported through rails')}
   if(m.track){
    assert.equal(m.track.lane,lane.id);assert.equal(trackedLane(scene,m),lane)
    assert.ok(distance2(m,lane.a,lane.b)<=(lane.width/2-.32)**2+1e-6,'full native .32m body inside physical bridge rail')
    if(!entered.has(m.uid))entered.set(m.uid,k)
    if(along(m)>1.3&&along(m)<lane.meters-1.3)middle.push(m)
   }else if(entered.has(m.uid)&&along(m)>=lane.meters-.15&&!exited.has(m.uid)){
    assert.ok(!waterAt(scene,m,.31),'actual dry far bank exit');exited.set(m.uid,k)
   }
   if(old.track?.lane!==m.track?.lane&&d){
    const receipt=nextSurface(scene,w,old,m)
    assert.equal(receipt?.lane,m.track?.lane,'physical connector transition, not fabricated track')
    assert.equal(receipt?.deck,m.track?.deck)
   }
   if(count===1)path.update(JSON.stringify([m.x,m.y,m.track??null]))
  }
  maxConcurrent=Math.max(maxConcurrent,middle.length)
  if(middle.length>=2){
   midFrames++;const sides=middle.map(side);maxWidth=Math.max(maxWidth,Math.max(...sides)-Math.min(...sides))
   let frameClose=false
   for(let a=0;a<middle.length;a++)for(let b=0;b<a;b++){pairTicks++;if(distance(middle[a],middle[b])<.45){closePairs++;frameClose=true}}
   if(frameClose)closeFrameTicks++
  }
  if(exited.size===count)break
 }
 const sorted=samples.slice().sort((a,b)=>a-b),report={count,lane:lane.id,width:lane.width,length:lane.meters,entered:entered.size,exited:exited.size,exitTicks:[...exited.values()].sort((a,b)=>a-b),ticks:samples.length,closePairs,pairTicks,closeRatio:pairTicks?closePairs/pairTicks:0,closeFrameTicks,maxConcurrent,midFrames,maxWidth,peakStep,p95Tick:sorted[Math.ceil(sorted.length*.95)-1],path:count===1?path.digest('hex'):undefined}
 assert.equal(entered.size,count,'all actual real bodies entered the selected lane')
 assert.equal(exited.size,count,'all actual same real bodies cleared the far-bank connector, no hard blockage')
 return report
}
const single=run(1),crowd=run(6),report={variant,single,crowd}
console.log('ROTLINE_REAL_DECK_SPACING '+JSON.stringify(report))
if(variant==='before'){
 assert.ok(crowd.pairTicks>=24&&crowd.closePairs>=12&&crowd.closeRatio>=.10&&crowd.maxConcurrent>=3,'actual original full-tick mid-lane stacking must exist, not an assumed defect')
}else {
 const old=JSON.parse(readFileSync(process.env.ROTLINE_DECK_BEFORE,'utf8'))
 assert.equal(single.path,old.single.path,'ordinary lone full-tick real route is byte-exact')
 assert.deepEqual(single.exitTicks,old.single.exitTicks)
 assert.ok(crowd.closeRatio<=old.crowd.closeRatio*.80&&crowd.closePairs<=old.crowd.closePairs*.90,'material actual mid-lane close-pair reduction, normalized and raw')
 assert.ok(crowd.maxWidth>old.crowd.maxWidth+.06,'visible real lateral separation')
 assert.ok(crowd.exited===old.crowd.exited&&crowd.exitTicks.at(-1)<=old.crowd.exitTicks.at(-1)+60,'same genuine exits with no material delay or deadlock')
}
if(process.env.ROTLINE_DECK_REPORT)writeFileSync(process.env.ROTLINE_DECK_REPORT,JSON.stringify(report))
