import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,readdir,writeFile,rm,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {osmBounds,osmCovered,parseOverpass,pinImportedOsm,registerOsmCoverage,loadOsmLayer,osmSourceStatus} from '../worldgen/osm-provider.ts'
import {osmSnapshotFile} from '../worldgen/osm-cache-path.ts'
const base={lat:45.04,lon:38.98},next={lat:45.04,lon:38.9891},outside={lat:45.04,lon:39.08}
test('complete coverage accepts two distinct centres only when the entire buffered bounds fit; no inferred geographic coverage',()=>{
 const a=osmBounds(base)[0],b=osmBounds(next)[0]
 // Pure rectangle witness only, no claim of actual map coverage.
 const planned:[[number,number,number,number]]=[[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]]
 assert.equal(osmCovered(base,[a]),true)
 assert.equal(osmCovered(next,[a]),false)
 assert.equal(osmCovered(base,planned),true)
 assert.equal(osmCovered(next,planned),true)
 assert.equal(osmCovered(outside,planned),false)
 const antimeridian={lat:1,lon:179.999},split=osmBounds(antimeridian)
 assert.equal(split.length,2);assert.equal(osmCovered(antimeridian,split),true);assert.equal(osmCovered(antimeridian,split.slice(0,1)),false)
})
test('actual licensed source registration/pinned reference, verified immutable bytes, honest outside and corruption',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'rotline-covered-')),old={endpoint:process.env.ROTLINE_OSM_ENDPOINT,cache:process.env.ROTLINE_OSM_CACHE}
 process.env.ROTLINE_OSM_CACHE=temp
 // Explicit loopback URL prevents the special default bundled fast path;
 // no network request should occur for the installed genuine source.
 process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:1/api/interpreter'
 try{
  const packed=await readFile(new URL('../geo/krasnodar.json.gz',import.meta.url)),raw=gunzipSync(packed),date=parseOverpass(raw).date,digest=createHash('sha256').update(raw).digest('hex')
  const receipt={sourceUrl:'https://overpass.private.coffee/api/interpreter',sourceSha256:createHash('sha256').update(packed).digest('hex'),format:'overpass-json' as const,coverage:osmBounds(base)}
  const first=await registerOsmCoverage(base,raw,receipt,date);assert.equal(first.source,'openstreetmap');assert.equal(first.digest,digest)
  assert.deepEqual(await registerOsmCoverage(base,raw,receipt,date),first,'idempotent immutable operator source')
  assert.equal((await osmSourceStatus(base)).source,'covered-operator-import')
  const names=await readdir(temp);assert.deepEqual(names,['source-'+digest+'.osm-source'])
  const source=join(temp,names[0]),prior=await readFile(source)
  const actual=await loadOsmLayer(base);assert.equal(actual.source,'openstreetmap');assert.equal(actual.digest,digest);assert.ok(actual.layer.features.length>100);assert.equal(actual.testFixture,undefined);assert.deepEqual(actual.imported,receipt)
  const alias=osmSnapshotFile(base),pointer=await readFile(alias),h=JSON.parse(pointer.toString().trim())
  assert.deepEqual(h.sourceRef,{kind:'coverage'});assert.equal(h.digest,digest);assert.ok(pointer.length<4096&&pointer.length<raw.length/1000);assert.equal((await stat(alias)).size,pointer.length)
  assert.deepEqual(await readFile(source),prior,'source not rewritten')
  const status=await osmSourceStatus(base);assert.equal(status.source,'pinned-coverage');assert.equal(status.cache.regionalSources,1);assert.equal(status.cache.files,2);assert.equal(status.cache.bytes,prior.length+pointer.length);assert.equal(JSON.stringify(status).includes('127.0.0.1'),false)
  process.env.ROTLINE_OSM_ENDPOINT='off';const same=await loadOsmLayer(base,true);assert.equal(same.digest,digest);assert.equal(same.cached,true);assert.deepEqual(same.layer,actual.layer)
  assert.equal((await osmSourceStatus(next)).source,'not-installed');await assert.rejects(loadOsmLayer(next),e=>(e as {code?:string}).code==='NOT_CONFIGURED')
  // Reference never falls back to bundled/provider when its genuine source
  // is missing/corrupt, and old cache paths are never mutated.
  const bad=Buffer.from(prior);bad[bad.length-3]^=1;await writeFile(source,bad)
  await assert.rejects(loadOsmLayer(base,true),e=>(e as {code?:string}).code==='CACHE')
  assert.equal((await osmSourceStatus(base)).source,'invalid')
  await writeFile(source,prior);assert.equal((await loadOsmLayer(base,true)).digest,digest);assert.deepEqual(await readFile(alias),pointer)
  // Legacy exact-centre raw snapshots keep their original full-byte format
  // and precedence over a registered regional source. No migration needed.
  process.env.ROTLINE_OSM_CACHE=join(temp,'prior-format')
  process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:1/api/interpreter'
  await pinImportedOsm(base,raw,receipt,date);const oldFile=osmSnapshotFile(base),oldBytes=await readFile(oldFile),divider=oldBytes.indexOf(10)
  assert.deepEqual(oldBytes.subarray(divider+1),raw);assert.equal(JSON.parse(oldBytes.subarray(0,divider).toString()).sourceRef,undefined)
  await registerOsmCoverage(base,raw,receipt,date);assert.equal((await osmSourceStatus(base)).source,'pinned')
  assert.equal((await loadOsmLayer(base,true)).digest,digest);assert.deepEqual(await readFile(oldFile),oldBytes)
  console.log('ROTLINE_GENUINE_COVERAGE '+JSON.stringify({digest,sourceBytes:prior.length,aliasBytes:pointer.length,features:actual.layer.features.length,roads:actual.layer.roads.length,immutable:true,outside:'NOT_CONFIGURED',corrupt:'CACHE'}))
 }finally{
  if(old.endpoint===undefined)delete process.env.ROTLINE_OSM_ENDPOINT;else process.env.ROTLINE_OSM_ENDPOINT=old.endpoint
  if(old.cache===undefined)delete process.env.ROTLINE_OSM_CACHE;else process.env.ROTLINE_OSM_CACHE=old.cache
  await rm(temp,{recursive:true,force:true})
 }
})
