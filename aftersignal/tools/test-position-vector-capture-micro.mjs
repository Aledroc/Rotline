import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {performance} from 'node:perf_hooks'
import {deflateRawSync,constants} from 'node:zlib'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {posePrefix} from '../network/pose-snapshots.ts'
import {splitFrame,localFields,packet,prefix,poseReader} from '../tests/pose-vector-micro.mjs'
const folder=process.argv[2];assert.ok(folder,'actual native capture directory required')
const files=readdirSync(folder).filter(n=>/^fleet-(16|32)-worker\d+\.jsonl$/.test(n)).sort()
assert.ok(files.some(n=>n.startsWith('fleet-16-'))&&files.some(n=>n.startsWith('fleet-32-')),'actual native source captures at both scales')
const bytes=s=>Buffer.byteLength(s)
// Native ws8.23.4 default serverNoContextTakeover and threshold1024:
// measure actual independent compressed PAYLOAD bytes, not TCP framing or
// actual async zlib throughput. As RFC7692 sender strips flush trailer.
function compressed(s){return bytes(s)<1024?bytes(s):deflateRawSync(s,{level:constants.Z_DEFAULT_COMPRESSION,finishFlush:constants.Z_SYNC_FLUSH}).length-4}
const time=fn=>{const start=performance.now(),value=fn();return {value,ms:performance.now()-start}}
const pct=(v,p)=>{const a=v.slice().sort((x,y)=>x-y);return Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]*1000)/1000}
// The exact accepted checkout is available in CI. On the real existing
// fleet fixture (16/32), compare the complete public JSON prefix byte for
// byte, not merely the new vector's reconstructed presentation.
const baselineSource=process.env.ROTLINE_PROFILE_POSE_BASELINE
if(baselineSource){
 const {commonFrame:old}=await import(pathToFileURL(join(baselineSource,'inventory/public.ts')).href)
 const {commonFrame:current}=await import('../inventory/public.ts')
 const {naturalFleet}=await import('../tests/road-density-fixture.ts')
 const {makeFleetStress}=await import('../tests/fleet-stress-fixture.ts')
 const source=naturalFleet()
 for(const n of [16,32]){
  const ids=Array.from({length:n},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
  const {world}=makeFleetStress(source,ids,true),a=old(world),b=current(world)
  assert.equal(b,a,'ordinary real public projection byte exact to accepted main')
  console.log('ROTLINE_POSE_ORDINARY_BYTE_PARITY '+JSON.stringify({count:n,bytes:bytes(a),identical:true}))
 }
}
const results=[]
for(const name of files){
 const rows=readFileSync(join(folder,name),'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)),count=Number(name.split('-')[1])
 assert.ok(rows.length>=20&&rows.length<=32,'bound on genuine fresh native decoded captures '+name)
 const oldRoom=roomSnapshots(),newRoom=roomSnapshots(),oldRead=snapshotReader(),newRead=poseReader()
 const stats={rawOld:0,rawNew:0,compressedOld:0,compressedNew:0,opsOld:0,opsNew:0,fullOld:0,fullNew:0,samples:0}
 const timings={buildOld:[],buildNew:[],decodeOld:[],decodeNew:[],deflateOld:[],deflateNew:[]}
 const replay=[]
 let previous,first=rows[0].frame.t,last=first
 for(const [i,row] of rows.entries()){
  const raw=JSON.parse(row.raw),actual=row.frame,{common,local}=splitFrame(actual)
  assert.equal(raw.snapshotV1,1);assert.equal(raw.snapshotTick,actual.t)
  assert.equal(Object.keys(actual.players).length,count,'genuine complete roster')
  assert.ok(actual.mobs.length>=100,'real representative infected scene')
  assert.equal(actual.roadVehicles.length,11,'real physical models')
  assert.deepEqual(localFields(raw),local,'actual private suffix unchanged')
  assert.ok(previous===undefined||actual.t>previous,'native received tick order')
  const baselineBuild=()=>oldRoom.capture(prefix(common),actual.t,true,false,false)
  const candidateBuild=()=>{const p=posePrefix(common);assert.ok(p);return {p,s:newRoom.capture(p.common,actual.t,true,false,false)}}
  let a,b
  if(i%2){b=time(candidateBuild);a=time(baselineBuild)}else{a=time(baselineBuild);b=time(candidateBuild)}
  const {p,s}=b.value,old=a.value
  assert.ok(s&&old)
  const actualFull=!Array.isArray(raw.snapshotPatch),oldNativeGenerated=i===0||actualFull?old.full:old.compactFor(previous)??old.full
  const newNativeGenerated=i===0||actualFull?s.full:s.compactFor(previous)??s.full
  const candidate=packet(newNativeGenerated+p.suffix,local)
  // The initial original compact capture may depend on earlier frames.
  // Initialize both exact readers from the first ACTUALLY decoded state.
  // Subsequent baseline uses original native raw packets, not guessed ones.
  const baseline=i===0?packet(oldNativeGenerated,local):row.raw
  let d0,d1,z0,z1
  if(i%2){d1=time(()=>newRead.read(JSON.parse(candidate)));d0=time(()=>oldRead.read(JSON.parse(baseline)));z1=time(()=>compressed(candidate));z0=time(()=>compressed(baseline))}
  else{d0=time(()=>oldRead.read(JSON.parse(baseline)));d1=time(()=>newRead.read(JSON.parse(candidate)));z0=time(()=>compressed(baseline));z1=time(()=>compressed(candidate))}
  assert.deepEqual(d0.value,actual,'native original packet decoded exactly')
  assert.deepEqual(d1.value,actual,'candidate exact actor identities, order, positions and local/public state')
  if(i){
   const next=JSON.parse(candidate);stats.samples++;stats.rawOld+=bytes(baseline);stats.rawNew+=bytes(candidate);stats.compressedOld+=z0.value;stats.compressedNew+=z1.value
   stats.opsOld+=raw.snapshotPatch?.length??0;stats.opsNew+=next.snapshotPatch?.length??0;stats.fullOld+=Number(actualFull);stats.fullNew+=Number(!Array.isArray(next.snapshotPatch))
   for(const [key,value] of Object.entries({buildOld:a.ms,buildNew:b.ms,decodeOld:d0.ms,decodeNew:d1.ms,deflateOld:z0.ms,deflateNew:z1.ms}))timings[key].push(value)
  }
  replay.push({baseline,candidate,common,tick:actual.t})
  previous=actual.t;last=actual.t
 }
 // Warm both exact decoders on THE SAME saved native packet sequence.
 // Reset baseline for every replay, alternate order at packet and pass
 // level; sample only JSON.parse+decode, not disk or deep assertions.
 // Decode p95 is reported per replay as well as over all 12 timed passes.
 const replayOld=[],replayNew=[],replayBuildOld=[],replayBuildNew=[],passes=[]
 for(let rep=-4;rep<12;rep++){
  const readA=snapshotReader(),readB=poseReader(),roomA=roomSnapshots(),roomB=roomSnapshots(),a=[],b=[],ba=[],bb=[]
  let lastA,lastB
  for(const [i,p] of replay.entries()){
   let first,second,firstBuild,secondBuild
   const oldBuild=()=>roomA.capture(prefix(p.common),p.tick,true,false,false),nextBuild=()=>{const v=posePrefix(p.common);return roomB.capture(v.common,p.tick,true,false,false)}
   if((rep+i)&1){secondBuild=time(nextBuild);firstBuild=time(oldBuild)}else{firstBuild=time(oldBuild);secondBuild=time(nextBuild)}
   const old=()=>readA.read(JSON.parse(p.baseline)),next=()=>readB.read(JSON.parse(p.candidate))
   if((rep+i)&1){second=time(next);first=time(old)}else{first=time(old);second=time(next)}
   lastA=first.value;lastB=second.value
   if(rep>=0&&i){a.push(first.ms);b.push(second.ms);ba.push(firstBuild.ms);bb.push(secondBuild.ms)}
  }
  assert.deepEqual(lastA,rows.at(-1).frame,'native replay exact final state')
  assert.deepEqual(lastB,rows.at(-1).frame,'candidate replay exact final state')
  if(rep>=0){replayOld.push(...a);replayNew.push(...b);replayBuildOld.push(...ba);replayBuildNew.push(...bb);passes.push({oldP95:pct(a,.95),candidateP95:pct(b,.95),ratio:pct(b,.95)/Math.max(.001,pct(a,.95)),buildOldP95:pct(ba,.95),buildCandidateP95:pct(bb,.95)})}
 }
 const replayBuild={oldP95:pct(replayBuildOld,.95),candidateP95:pct(replayBuildNew,.95),medianPassDelta:pct(passes.map(p=>p.buildCandidateP95-p.buildOldP95),.5)}
 const replayDecode={warmupPasses:4,timedPasses:12,samples:replayOld.length,oldP95:pct(replayOld,.95),candidateP95:pct(replayNew,.95),medianPassRatio:pct(passes.map(p=>p.ratio),.5),passes}
 const result={file:name,count,first,last,...stats,replayDecode,replayBuild,rawSave:1-stats.rawNew/stats.rawOld,compressedSave:1-stats.compressedNew/stats.compressedOld,ms:Object.fromEntries(Object.entries(timings).map(([k,v])=>[k,{p50:pct(v,.5),p95:pct(v,.95),p99:pct(v,.99)}]))}
 results.push(result);console.log('ROTLINE_CAPTURED_POSITION_MICRO '+JSON.stringify(result))
}
const aggregate=[16,32].map(count=>{
 const rows=results.filter(r=>r.count===count),sum=key=>rows.reduce((n,r)=>n+r[key],0)
 return {count,actualObservers:rows.length,samples:sum('samples'),rawSave:1-sum('rawNew')/sum('rawOld'),compressedSave:1-sum('compressedNew')/sum('compressedOld'),beforeCompressed:sum('compressedOld'),afterCompressed:sum('compressedNew'),worstExtraBuildP95:Math.max(...rows.map(r=>r.replayBuild.candidateP95-r.replayBuild.oldP95)),worstDecodeRatio:Math.max(...rows.map(r=>r.replayDecode.candidateP95/Math.max(.001,r.replayDecode.oldP95)))}
})
const qualified=aggregate.every(r=>r.compressedSave>=.10&&r.worstExtraBuildP95<=2&&r.worstDecodeRatio<=1.2)&&aggregate[1].compressedSave>=.15
console.log('ROTLINE_CAPTURED_POSITION_DECISION '+JSON.stringify({qualified,aggregate,meaning:qualified?'Exact captured native compressed micro qualifies for a separate opt-in actual runtime profile; not a production or wire-budget pass':'Reject exact dense x/y vector representation; gain or CPU cost does not justify new protocol'}))
