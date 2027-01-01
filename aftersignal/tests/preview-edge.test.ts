import test from 'node:test'
import assert from 'node:assert/strict'
import {panPreview,previewPoint,previewEdgeThreshold} from '../cartography.ts'
import {projector,geodesic} from '../worldgen/geo.ts'
import {locationKey} from '../earth.ts'
import {distance} from '../worldgen/spatial.ts'

test('native pan keeps visible bounds; only deliberate overscroll becomes a distinct geographic intent',()=>{
 const origin={x:1024,y:1024},zoom=2,k=zoom*600/2048
 for(let quarter=0;quarter<4;quarter++){
  const small=panPreview(origin,-108,0,quarter,zoom)
  assert.equal(small.beyond,false);assert.ok(distance(small.wanted,small.centre)<.00001)
  assert.ok(Math.abs(distance(origin,small.wanted)-108/k)<.00001)
  const edge=panPreview(origin,-300,0,quarter,zoom)
  assert.equal(edge.beyond,false)
  const threshold=panPreview(origin,-(300+previewEdgeThreshold-1),0,quarter,zoom)
  assert.equal(threshold.beyond,false)
  const beyond=panPreview(origin,-(300+previewEdgeThreshold+1),0,quarter,zoom)
  assert.equal(beyond.beyond,true)
  assert.ok(Math.abs(distance(beyond.centre,beyond.wanted)*k-(previewEdgeThreshold+1))<.00001)
  for(const [x,y] of [[0,0],[600,0],[0,600],[600,600]]){
   const corner=previewPoint(x,y,quarter,zoom,beyond.centre)
   assert.ok(corner.x>=-.00001&&corner.y>=-.00001&&corner.x<=2048.00001&&corner.y<=2048.00001)
  }
  const geo={lat:45.04,lon:38.98},p=projector(geo),q=p.unproject(beyond.wanted),back=p.project(q)
  assert.ok(distance(back,beyond.wanted)<.02)
  assert.ok(Math.abs(geodesic(geo,q)-distance(origin,beyond.wanted))<.01)
  assert.notEqual(locationKey(q.lat,q.lon),locationKey(geo.lat,geo.lon))
  const reverse=panPreview(origin,0,0,quarter,zoom)
  assert.equal(reverse.beyond,false);assert.deepEqual(reverse.centre,origin)
 }
})
test('same intent at whole-map and house zoom uses the actual inverse rather than guessed coordinates',()=>{
 const origin={x:1024,y:1024},whole=panPreview(origin,-61,0,0,1)
 assert.equal(whole.beyond,true);assert.deepEqual(whole.centre,origin)
 for(const zoom of [2,16,128]){
  const edge={x:2048-1024/zoom,y:1024},p=panPreview(edge,-61,0,0,zoom)
  assert.equal(p.beyond,true);assert.deepEqual(p.centre,edge)
  assert.ok(Math.abs(distance(p.wanted,edge)*zoom*600/2048-61)<.00001)
  const returned=panPreview(edge,12,0,0,zoom)
  assert.equal(returned.beyond,false);assert.ok(returned.centre.x<edge.x)
  const geo={lat:45.04,lon:38.98},q=projector(geo).unproject(p.wanted),fresh=projector(q).project(q)
  assert.deepEqual(fresh,origin);assert.ok(q.lon>geo.lon)
 }
})
