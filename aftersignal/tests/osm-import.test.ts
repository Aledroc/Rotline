import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdtemp,rm,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {loadOsmLayer,osmBounds,parseOverpass,pinImportedOsm,serializeOsmExtract,type OsmImportReceipt} from '../worldgen/osm-provider.ts'
const centre={lat:45.04,lon:38.98},packed=readFileSync(new URL('../geo/krasnodar.json.gz',import.meta.url)),raw=gunzipSync(packed)
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
test('licensed real OSM snapshot can be pinned offline, coverage checked, existing world immutable',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'rotline-offline-source-')),old=process.env.ROTLINE_OSM_CACHE,endpoint=process.env.ROTLINE_OSM_ENDPOINT
 try{
  process.env.ROTLINE_OSM_CACHE=dir;process.env.ROTLINE_OSM_ENDPOINT='off'
  const original=parseOverpass(raw),receipt:OsmImportReceipt={sourceUrl:'https://overpass.private.coffee/api/interpreter',sourceSha256:digest(packed),format:'overpass-json',coverage:osmBounds(centre)}
  assert.equal(original.testFixture,false)
  await assert.rejects(pinImportedOsm(centre,raw,{...receipt,coverage:[[0,0,1,1]]},original.date),/не покрывает/)
  const first=await pinImportedOsm(centre,raw,receipt,original.date)
  assert.equal(first.source,'openstreetmap');assert.ok(first.layer.features.length>100);assert.equal(first.digest,digest(raw))
  const restored=await loadOsmLayer(centre)
  assert.equal(restored.cached,true);assert.equal(restored.digest,first.digest);assert.deepEqual(restored.imported,receipt)
  const repinned=await pinImportedOsm(centre,raw,receipt,original.date);assert.equal(repinned.cached,true)
  const altered=Buffer.concat([raw,Buffer.from(' ')])
  await assert.rejects(pinImportedOsm(centre,altered,receipt,original.date),/другой снимок/)
  assert.equal((await readdir(dir)).length,1)
  // Existing real PBF-to-OSM entity structure can be serialized without
  // changing references. This is a conversion check, not a sampled PBF file.
  const converted=parseOverpass(serializeOsmExtract(original.all,original.date))
  assert.equal(converted.elements,original.elements)
  assert.deepEqual(converted.all.ways,original.all.ways);assert.deepEqual(converted.all.relations,original.all.relations)
 }finally{
  if(old===undefined)delete process.env.ROTLINE_OSM_CACHE;else process.env.ROTLINE_OSM_CACHE=old
  if(endpoint===undefined)delete process.env.ROTLINE_OSM_ENDPOINT;else process.env.ROTLINE_OSM_ENDPOINT=endpoint
  await rm(dir,{recursive:true,force:true})
 }
})
