import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join,basename} from 'node:path'
import {tmpdir} from 'node:os'
import {localOsmCentre,osmSnapshotFile} from '../worldgen/osm-cache-path.ts'
import {districtLoads} from '../worldgen/district-loads.ts'

test('slow live district cannot block bundled maps; bounds, deduplication and retry',async()=>{
 const releases=new Map<string,(fail?:boolean)=>void>(),starts:string[]=[]
 let active=0,peak=0
 const load=districtLoads<string>(key=>new Promise((resolve,reject)=>{
  active++;peak=Math.max(peak,active);starts.push(key)
  releases.set(key,fail=>{active--;fail?reject(Error('provider offline')):resolve(key)})
 }))
 const turn=()=>new Promise<void>(resolve=>setImmediate(resolve))
 const slow=load('slow',false),second=load('wait',false)
 assert.equal(load('slow',false),slow)
 await assert.rejects(load('overflow',false),/временно/)
 const local=load('prepared',true);await turn()
 assert.deepEqual(starts,['slow','prepared'])
 releases.get('prepared')!();assert.equal(await local,'prepared')
 assert.equal(await load('prepared',true),'prepared')
 assert.equal(starts.filter(k=>k==='prepared').length,1)
 releases.get('slow')!(true);await assert.rejects(slow,/offline/);await turn()
 assert.deepEqual(starts,['slow','prepared','wait'])
 const retry=load('slow',false)
 releases.get('wait')!();await second;await turn();releases.get('slow')!();await retry
 assert.equal(peak,2);assert.equal(active,0)
})

test('prepared and pinned sources have priority but custom cold sources do not',()=>{
 const cache=process.env.ROTLINE_OSM_CACHE,endpoint=process.env.ROTLINE_OSM_ENDPOINT
 const dir=mkdtempSync(join(tmpdir(),'rotline-queue-test-'))
 try{
  process.env.ROTLINE_OSM_CACHE=dir;delete process.env.ROTLINE_OSM_ENDPOINT
  const krasnodar={lat:45.04,lon:38.98},other={lat:34,lon:102}
  assert.equal(localOsmCentre(krasnodar),true)
  process.env.ROTLINE_OSM_ENDPOINT='off';assert.equal(localOsmCentre(krasnodar),true)
  process.env.ROTLINE_OSM_ENDPOINT='https://custom.example/api/interpreter'
  assert.equal(localOsmCentre(krasnodar),false);assert.equal(localOsmCentre(other),false)
  const file=osmSnapshotFile(other)
  assert.match(basename(file),/^[a-f0-9]{64}\.osm-snapshot$/)
  writeFileSync(file,'not parsed by the scheduler')
  assert.equal(localOsmCentre(other),true)
 }finally{
  if(endpoint===undefined)delete process.env.ROTLINE_OSM_ENDPOINT;else process.env.ROTLINE_OSM_ENDPOINT=endpoint
  if(cache===undefined)delete process.env.ROTLINE_OSM_CACHE;else process.env.ROTLINE_OSM_CACHE=cache
  rmSync(dir,{recursive:true,force:true})
 }
})
