import test from 'node:test'
import assert from 'node:assert/strict'
import {puddleFixture,puddleActors,puddleSky,wetAt} from './puddles-fixture.ts'
import {puddleGround,puddleWetness,puddleSampler,makePuddleArt,puddleHistory} from '../worldgen/puddles.ts'
import {around,distance} from '../worldgen/spatial.ts'
import {inShape,distance2,edges} from '../worldgen/shape.ts'
import {restore} from '../persistence.ts'

test('Actual native paved puddles: recent saved rain, smooth delayed fade, exact substrate/peer/history and bounded scene cache',()=>{
 const {w,scene,times,p,peer,art}=puddleFixture();puddleActors(w,['p','q'],p,peer)
 const seed=w.geo!.seed,row=art.nearby(scene,seed,p),signature=row.signature,patches=row.patches
 assert.ok(patches.length>0&&patches.length<=64&&row.tiles.size<=48)
 assert.equal(art.nearby(scene,seed,peer),row);assert.equal(makePuddleArt().nearby(scene,seed,p).signature,signature)
 for(const patch of patches){
  assert.ok(puddleGround(scene,patch.centre,patch.radius))
  assert.ok(patch.points.every(q=>distance(q,patch.centre)<=patch.radius+1e-8));assert.ok(patch.glint.every(q=>distance(q,patch.centre)<patch.radius))
  assert.ok(scene.roads.query(around(patch.centre,patch.radius)).some(r=>r.vehicle&&r.level===0&&!r.bridge&&!r.tunnel&&r.width/2>patch.radius&&distance2(patch.centre,r.a,r.b)<(r.width/2-patch.radius)**2))
  assert.ok(!scene.index.query(around(patch.centre,patch.radius)).some(s=>s.level>=0&&(inShape(patch.centre,s.shape)||edges(s.shape).some(e=>distance2(patch.centre,e.a,e.b)<patch.radius**2))))
  assert.ok(!scene.water.query(around(patch.centre,patch.radius)).some(s=>inShape(patch.centre,s.shape)||edges(s.shape).some(e=>distance2(patch.centre,e.a,e.b)<patch.radius**2)))
 }
 const roof=scene.map.plans.find(s=>s.level===0&&inShape(s.anchor,s.shape))!;assert.ok(roof&&!puddleGround(scene,roof.anchor,.5))
 const water=scene.map.masks.find(s=>s.kind==='water')!;assert.ok(water&&!puddleGround(scene,{x:water.shape[0][0][0],y:water.shape[0][0][1]},.5))
 for(const r of scene.map.roads.slice(0,25))assert.ok(art.nearby(scene,seed,r.a).tiles.size<=48)
 assert.equal(art.nearby(scene,seed,p).signature,signature)
 assert.equal(puddleSky(w,times.dry).precip,0);assert.ok(wetAt(w,times.wet)>.72&&wetAt(w,times.dry)>.2&&wetAt(w,times.dry)<wetAt(w,times.wet));assert.equal(wetAt(w,times.clear),0)
 let prior=wetAt(w,times.dry),maxDelta=0
 for(let t=times.dry+50;t<=times.clear;t+=50){const next=wetAt(w,t);assert.ok(next<=prior+1e-9);maxDelta=Math.max(maxDelta,prior-next);prior=next}
 assert.ok(maxDelta<.04,'gradual decay, no instant clearing');assert.equal(puddleWetness(times.wet,w.region,undefined),0)
 assert.equal(puddleWetness(times.wet,'native~polar',seed),0)
 const sample=puddleSampler();assert.equal(sample(times.dry,w.region,seed,w.geo!.climateProfile,w.geo!.calendarStart),wetAt(w,times.dry))
 w.t=times.dry;const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(wetAt(saved),wetAt(w));assert.equal(makePuddleArt().nearby(scene,saved.geo!.seed,p).signature,signature)
 assert.equal(puddleHistory,4500)
 console.log('ROTLINE_REAL_PUDDLES '+JSON.stringify({patches:patches.length,tiles:row.tiles.size,wet:wetAt(w,times.wet),dry:wetAt(w,times.dry),clear:wetAt(w,times.clear),maxDelta,peer:true,restore:true,bounded:true}))
})
