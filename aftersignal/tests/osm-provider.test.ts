import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdtemp,rm,readdir,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import type {AddressInfo} from 'node:net'
import {osmBounds,osmQuery,parseOverpass,loadOsmLayer,OsmProviderError} from '../worldgen/osm-provider.ts'
import {projector} from '../worldgen/geo.ts'
import {generate} from '../worldgen/generate.ts'
import {queryBoxes,sliceFixture} from './fixtures/osm-partition-fixture.mjs'
const fixture=readFileSync(new URL('./fixtures/osm-provider-krasnodar.json',import.meta.url)),centre={lat:45.04,lon:38.98}
test('offline Overpass-shaped fixture: bounded bbox, reference closure, unchanged source bytes/cache, explicit denial',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'rotline-test-osm-')),prior={...process.env};let requests=0,denied=false
 const server=createServer(async(req,res)=>{
  requests++;assert.equal(req.method,'POST');assert.equal(req.url,'/api/interpreter');let body='';for await(const c of req)body+=c.toString()
  const query=new URLSearchParams(body).get('data')!;assert.match(query,/\[out:json\]\[timeout:15\]/);assert.match(query,/\(\._;>>;\);/);assert.match(query,/way\["highway"\]/)
  if(denied){res.writeHead(403).end('Mock forbidden');return}res.writeHead(200,{'Content-Type':'application/json'});res.end(fixture)
 })
 server.listen(0,'127.0.0.1');await once(server,'listening')
 try{
  process.env.ROTLINE_OSM_CACHE=dir;process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+String((server.address() as AddressInfo).port)+'/api/interpreter';process.env.ROTLINE_OSM_TEST_FIXTURE='1'
  const box=osmBounds(centre);assert.equal(box.length,1);const p=projector(centre);for(const x of [-48,2096])for(const y of [-48,2096]){const q=p.unproject({x,y});assert.ok(box.some(([s,w,n,e])=>q.lat>=s&&q.lat<=n&&q.lon>=w&&q.lon<=e))}
  const cut=osmBounds({lat:0,lon:179.999});assert.equal(cut.length,2);assert.ok(cut.every(b=>b[3]-b[1]<.03));assert.ok(osmBounds({lat:89.999,lon:0}).some(b=>b[1]===-180&&b[3]===180));assert.match(osmQuery(centre),/relation\["type"="multipolygon"\]/)
  const parsed=parseOverpass(fixture);assert.equal(parsed.testFixture,true);assert.ok(parsed.all.nodes.size>60&&parsed.all.ways.size>20&&parsed.all.relations.length===1)
  const bad=JSON.parse(fixture.toString());bad.elements=bad.elements.filter((x:{id:number})=>x.id!==bad.elements.find((e:{type:string})=>e.type==='way').nodes[0]);assert.throws(()=>parseOverpass(JSON.stringify(bad)),e=>e instanceof OsmProviderError&&e.code==='INVALID')
  const [a,b]=await Promise.all([loadOsmLayer(centre),loadOsmLayer(centre)]);assert.equal(requests,1);assert.equal(a.digest,b.digest);assert.equal(a.digest,createHash('sha256').update(fixture).digest('hex'));assert.equal(a.date,'2000-01-01T00:00:00.000Z');assert.equal(a.source,'fixture');assert.equal(a.testFixture,true);assert.ok(a.layer.features.length>=16&&a.layer.roads.length>=25);assert.equal(a.layer.features.find(x=>x.id.startsWith('osm/relation/'))?.polygons[0].length,2)
  // Confirm mock fixture can feed the existing map generator, but do NOT
  // represent its artificial shapes as an authentic OSM city in a report.
  const generated=generate(a.layer,{...centre,name:'TEST FIXTURE',kind:'osm',id:'osm-provider-fixture',mode:'map',seed:'offline-fixture',source:a.digest,date:a.date,terrain:'city'}).scene;assert.equal(generated.map.header.mode,'map');assert.equal(generated.map.header.modeled,0);assert.ok(generated.map.plans.length>10)
  const endpoint=process.env.ROTLINE_OSM_ENDPOINT;delete process.env.ROTLINE_OSM_ENDPOINT
  const cached=await loadOsmLayer(centre);assert.equal(cached.cached,true);assert.equal(cached.digest,a.digest);assert.equal(requests,1);assert.deepEqual(cached.layer.features,a.layer.features);assert.equal((await readdir(dir)).length,1)
  delete process.env.ROTLINE_OSM_TEST_FIXTURE;await assert.rejects(loadOsmLayer(centre),e=>e instanceof OsmProviderError&&e.code==='INVALID');process.env.ROTLINE_OSM_TEST_FIXTURE='1';process.env.ROTLINE_OSM_ENDPOINT=endpoint
  denied=true;await assert.rejects(loadOsmLayer({lat:45.05,lon:38.98}),e=>e instanceof OsmProviderError&&e.code==='HTTP'&&e.status===403);assert.equal(requests,2);assert.equal((await readdir(dir)).length,1)
  console.log(`Offline TEST ONLY fixture: ${a.elements} elements, ${a.layer.features.length} source footprints, ${a.layer.roads.length} road segments, ${generated.map.plans.length} generated plan layers, mode map with zero invented footprints; one request + cached reuse, exact SHA; mock HTTP403 rejected.`)
 }finally{for(const name of ['ROTLINE_OSM_CACHE','ROTLINE_OSM_ENDPOINT','ROTLINE_OSM_TEST_FIXTURE'])if(prior[name]===undefined)delete process.env[name];else process.env[name]=prior[name];server.close();await once(server,'close');await rm(dir,{recursive:true,force:true})}
})


test('HTTP504 subdivision: complete bounded leaves, exact refs/tags and pinned provenance; denied or incomplete leaves fail closed',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'rotline-split-osm-')),prior={...process.env}
 const data=JSON.parse(fixture.toString()),rootBox=osmBounds(centre)[0],calls:{boxes:number[][],seconds:number,maxsize:number}[]=[]
 let mode='deep',leaves=0,active=0,peak=0,seen=new Map<string,any>(),leafBytes:Buffer[]=[]
 const provider=createServer(async(req,res)=>{
  active++;peak=Math.max(active,peak)
  res.once('finish',()=>active--)
  assert.equal(req.method,'POST');assert.equal(req.url,'/api/interpreter')
  let body='';for await(const c of req)body+=c.toString()
  const query=new URLSearchParams(body).get('data')!,boxes=queryBoxes(query),seconds=Number(query.match(/\[timeout:(\d+)\]/)?.[1]),maxsize=Number(query.match(/\[maxsize:(\d+)\]/)?.[1])
  calls.push({boxes,seconds,maxsize});assert.match(query,/\(\._;>>;\);/);assert.match(query,/out body qt;/)
  if(mode==='retryAfter'&&calls.length===1){res.writeHead(504,{'Retry-After':'60'}).end();return}
  if(mode==='deny'&&calls.length===2){res.writeHead(403).end();return}
  if(mode==='quota'&&calls.length===2){res.writeHead(429).end();return}
  if(mode==='bounded'||calls.length===1&&mode!=='runtime'){res.writeHead(504).end();return}
  if(mode==='runtime'&&calls.length===1){res.writeHead(200).end(JSON.stringify({...data,remark:'runtime error: Query timed out in query at line 12 after 15 seconds.'}));return}
  if(mode==='deep'&&maxsize===67108864){res.writeHead(504).end();return}
  // The actual requested slice is returned, with full recursed member nodes.
  const page=structuredClone(sliceFixture(data,boxes));leaves++
  page.osm3s={...page.osm3s,timestamp_osm_base:'2000-01-01T00:00:0'+leaves+'Z'}
  // Reverse response ordering to prove dedup is order-independent.
  if(leaves%2===0)page.elements.reverse()
  let overlap=false
  for(const item of page.elements){
   const k=item.type+':'+item.id,old=seen.get(k)
   if(old){overlap=true;if(mode==='conflict')item.tags={...item.tags,name:'conflicting full raw tag'};else if(item.tags)item.tags=Object.fromEntries(Object.entries(item.tags).reverse())}
   seen.set(k,structuredClone(item))
  }
  if(mode==='conflict'&&leaves===2)assert.ok(overlap,'fixture has a real shared recursive reference')
  if(mode==='missing'&&leaves===2){const way=page.elements.find((e:{type:string,nodes?:number[]})=>e.type==='way');assert.ok(way?.nodes?.length);const missing=way.nodes[0];page.elements=page.elements.filter((e:{type:string,id:number})=>!(e.type==='node'&&e.id===missing))}
  const raw=Buffer.from(JSON.stringify(page));leafBytes.push(raw);res.writeHead(200,{'Content-Type':'application/json'}).end(raw)
 })
 provider.listen(0,'127.0.0.1');await once(provider,'listening')
 const reset=(n:string)=>{mode=n;calls.length=0;leaves=0;seen=new Map();leafBytes=[]}
 try{
  process.env.ROTLINE_OSM_CACHE=dir;const endpoint='http://127.0.0.1:'+String((provider.address() as AddressInfo).port)+'/api/interpreter';process.env.ROTLINE_OSM_ENDPOINT=endpoint;process.env.ROTLINE_OSM_TEST_FIXTURE='1'
  const expected=parseOverpass(fixture)
  // Ordinary initial 504, then both halves 504 and exactly four quarter leaves.
  const [a,b]=await Promise.all([loadOsmLayer(centre),loadOsmLayer(centre)])
  assert.equal(calls.length,7);assert.equal(leaves,4);assert.equal(peak,1);assert.deepEqual(calls.map(c=>c.maxsize),[134217728,67108864,33554432,33554432,67108864,33554432,33554432]);assert.deepEqual(calls.map(c=>c.seconds),[15,9,5,5,9,5,5]);assert.deepEqual(calls[0].boxes,[rootBox]);assert.equal(a.digest,b.digest);assert.equal(a.elements,expected.elements);assert.equal(a.testFixture,true);assert.ok(a.partition);assert.equal(a.partition!.earliest,'2000-01-01T00:00:01.000Z');assert.equal(a.partition!.latest,'2000-01-01T00:00:04.000Z');assert.equal(a.date,a.partition!.earliest);assert.equal(a.partition!.sourceUrl,endpoint)
  assert.deepEqual(a.partition!.tiles.map(t=>t.sha256),leafBytes.map(raw=>createHash('sha256').update(raw).digest('hex')))
  assert.ok(a.partition!.tiles.reduce((sum,t)=>sum+t.elements,0)>a.elements,'duplicate boundary references deduplicated')
  const [file]=await readdir(dir);const stored=await readFile(join(dir,file));const raw=stored.subarray(stored.indexOf(10)+1);assert.equal(createHash('sha256').update(raw).digest('hex'),a.digest)
  assert.deepEqual(parseOverpass(raw).all.nodes,expected.all.nodes);assert.deepEqual(parseOverpass(raw).all.ways,expected.all.ways);assert.deepEqual(parseOverpass(raw).all.relations,expected.all.relations)
  const scene=generate(a.layer,{...centre,name:'TEST FIXTURE',kind:'osm',id:'osm-split-fixture',mode:'map',seed:'split-fixture',source:a.digest,date:a.date,terrain:'city'}).scene;assert.equal(scene.map.header.modeled,0);assert.ok(scene.map.plans.length>10)
  process.env.ROTLINE_OSM_ENDPOINT='off';const cached=await loadOsmLayer(centre);assert.equal(cached.cached,true);assert.equal(cached.digest,a.digest);assert.deepEqual(cached.partition,a.partition);assert.equal(calls.length,7);process.env.ROTLINE_OSM_ENDPOINT=endpoint
  // Each test uses a new near-identical centre and valid coverage; no existing
  // cached world is overwritten. No unsuccessful tile sequence creates a file.
  const point=(n:number)=>({lat:centre.lat+n*.00001,lon:centre.lon})
  reset('runtime');const runtime=await loadOsmLayer(point(1));assert.equal(calls.length,3);assert.equal(runtime.elements,a.elements);assert.equal(runtime.partition!.tiles.length,2)
  for(const [index,name,status,code,count] of [[2,'deny',403,'HTTP',2],[3,'quota',429,'HTTP',2],[4,'retryAfter',504,'HTTP',1],[5,'missing',undefined,'INVALID',3],[6,'conflict',undefined,'INVALID',3],[7,'bounded',504,'HTTP',3]] as const){
   reset(name);await assert.rejects(loadOsmLayer(point(index)),e=>e instanceof OsmProviderError&&e.code===code&&e.status===status,name);assert.equal(calls.length,count,name);assert.equal((await readdir(dir)).length,2,name)
  }
  console.log(`TEST ONLY split: ${a.elements} unique OSM-format objects, ${a.partition!.tiles.reduce((sum,t)=>sum+t.elements,0)} objects across ${a.partition!.tiles.length} complete leaf responses, ${scene.map.plans.length} map plans, max simultaneous POST ${peak}. 504/remark recovered; retry-after/403/429, missing members, full-tag conflict and recursion budget rejected without pins.`)
 }finally{for(const name of ['ROTLINE_OSM_CACHE','ROTLINE_OSM_ENDPOINT','ROTLINE_OSM_TEST_FIXTURE'])if(prior[name]===undefined)delete process.env[name];else process.env[name]=prior[name];provider.closeAllConnections?.();await new Promise(r=>provider.close(r));await rm(dir,{recursive:true,force:true})}
})
