import assert from 'node:assert/strict'
import test from 'node:test'
import {buildScene} from '../worldgen/loader.ts'
import {landingAnchor,landingPreview,chooseLanding} from '../worldgen/landing.ts'
import {previewPoint} from '../cartography.ts'
import {distance} from '../worldgen/spatial.ts'
import {locationKey} from '../earth.ts'
import {known,OSM} from '../worldgen/catalog.ts'
test('Preview markers match actual safe ground-plan approaches, model and OSM; no arbitrary coordinate spawn',()=>{
 const keys=[locationKey(45.04,38.98)+'~city',OSM[0].map.id]
 for(const key of keys){
  const s=buildScene(key),p=landingPreview(s)
  assert.ok(p.landings.length>5)
  assert.equal(p.header.id,key);assert.ok(p.footprints.length>=p.landings.length)
  for(const row of p.landings.slice(0,20)){
   const q=landingAnchor(s,row.id)!;assert.ok(q);assert.ok(distance(q,row.near)<.001)
   assert.ok(p.footprints[row.index]);assert.equal(chooseLanding(p,row.near)?.id,row.id)
  }
  assert.equal(landingAnchor(s,'fake/plan'),undefined)
  assert.equal(p.header.kind,known(key)?'osm':'synthetic')
 }
 for(const quarter of [0,1,2,3]){const q=previewPoint(300,300,quarter,50,{x:1000,y:900});assert.deepEqual(q,{x:1000,y:900})}
})
