import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {puddleFixture,puddleActors,puddleSky,wetAt} from '../tests/puddles-fixture.ts'
import {playtest} from './playtest.mjs'
import {district} from '../sim.ts'
process.env.ROTLINE_OSM_ENDPOINT='off'
const f=puddleFixture(),{w,times,p,peer}=f,results=[]
let signature
async function painted(v,kind){
 await v.page.bringToFront();await v.page.evaluate(()=>performance.clearMeasures('rotline.puddles'))
 await v.page.waitForFunction(k=>performance.getEntriesByName('rotline.puddles').some(e=>k==='clear'?e.detail.drawn===0&&e.detail.amount===0:e.detail.drawn>=2&&e.detail.amount>0),kind,{timeout:15000})
 const result=await v.page.evaluate(()=>{const entries=performance.getEntriesByName('rotline.puddles');const e=entries.at(-1);return {...e.detail,cost:e.duration}})
 assert.equal(result.amount,wetAt(v.world,result.tick));assert.ok(result.tiles<=48&&result.drawn<=64)
 if(kind==='clear')assert.equal(result.drawn,0);else {assert.ok(result.drawn>=2);assert.ok(result.signature.length>0);signature??=result.signature;assert.equal(result.signature,signature)}
 return result
}
// Start only three isolated naturally selected saved snapshots. Game clocks
// advance normally in each actual server; no weather mutation after join.
for(const [i,kind] of ['wet','dry','clear'].entries()){
 const world=district(w.region,f.scene),ids=[randomUUID(),randomUUID()];world.t=times[kind]
 // Spawn before writing the isolated save with the real scene still bound.
 world.mobs=[];delete world.settlement.day;puddleActors(world,ids,p,peer)
 await playtest({world,port:5490+i,production:true},async({open,read,restart})=>{
  const a=await open('puddle-'+kind,ids[0]);await a.wait((actor,state)=>state.geo?.seed===w.geo.seed&&state.t>=times[kind],'real mapped saved front');const first=await painted(a,kind)
  if(kind==='wet')assert.ok(puddleSky(a.world,first.tick).precip>=.67);else assert.equal(puddleSky(a.world,first.tick).precip,0)
  await a.shot('actual-puddle-'+kind)
  const record={kind,...first}
  if(kind==='wet'){
   const b=await open('puddle-peer',ids[1]);await b.wait((actor,state)=>state.players[ids[0]]?.online,'real same-world peer');await a.wait((actor,state)=>state.players[ids[1]]?.online,'peer joins same seeded region');const peerPaint=await painted(b,kind);assert.equal(peerPaint.signature,first.signature);assert.ok(Math.abs(peerPaint.amount-first.amount)<.04);await b.shot('actual-puddle-peer')
   await a.page.bringToFront();await a.page.keyboard.press('x');await a.page.waitForTimeout(300);const turned=await painted(a,kind);assert.equal(turned.signature,first.signature);await a.shot('actual-puddle-turned')
   const saved=read();assert.equal(saved.geo.seed,w.geo.seed);await a.page.goto('about:blank');await b.page.goto('about:blank');await restart();const v=await open('puddle-restart',ids[0]);await v.wait((actor,state)=>state.geo?.seed===saved.geo.seed&&state.t>=saved.t,'real restart same saved seed and time');const after=await painted(v,kind);assert.equal(after.signature,first.signature);assert.ok(Math.abs(after.amount-first.amount)<.04);await v.shot('actual-puddle-restarted');Object.assign(record,{peerDrawn:peerPaint.drawn,turnedDrawn:turned.drawn,restartDrawn:after.drawn,restartTick:after.tick})
  }
  results.push(record)
 })
}
assert.ok(results[0].amount>results[1].amount&&results[1].amount>.15&&results[2].amount===0)
console.log('ROTLINE_ACTUAL_PUDDLES_BROWSER '+JSON.stringify(results.map(({signature,...r})=>({...r,anchors:signature?signature.split(';').length:0}))))
