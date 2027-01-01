/** Reuse exact already-captured native data. No fleet recapture and no
 * synthetic gameplay state. Timing is local codec cost, not TCP or server. */
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {deflateRawSync,constants} from 'node:zlib'
import {performance} from 'node:perf_hooks'
import {columnPrefix,columnSnapshotReader,columnSnapshots} from '../network/column-snapshots.ts'
import {posePrefix,poseSnapshotReader} from '../network/pose-snapshots.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {splitFrame,prefix} from './pose-vector-micro.mjs'
const folder=process.argv[2];assert(folder,'existing exact native capture directory required')
const runs=Number(process.env.ROTLINE_COLUMN_REPLAY_ROUNDS??12)
const p95=a=>a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]
const bytes=text=>Buffer.byteLength(text)<1024?Buffer.byteLength(text):deflateRawSync(text,{flush:constants.Z_SYNC_FLUSH,finishFlush:constants.Z_SYNC_FLUSH}).length-4
const add=(base,suffix)=>base+','+JSON.stringify(suffix).slice(1)
function session(mode){
 const history=mode==='columns'?columnSnapshots():roomSnapshots(),decoder=(mode==='columns'?columnSnapshotReader:mode==='pose'?poseSnapshotReader:snapshotReader)()
 let last
 return ({common,local,frame},verify=false)=>{
  let start=performance.now(),wire
  if(mode==='columns'){
   const projected=columnPrefix(common);assert(projected)
   const capture=history.capture(projected,common.t);assert(capture)
   wire=add(capture.prefixFor(last),local)
  }else if(mode==='pose'){
   const p=posePrefix(common);assert(p)
   const room=history.capture(p.common,common.t,true,false,false)
   wire=add((room.compactFor(last)??room.full)+p.suffix,local)
  }else {const room=history.capture(prefix(common),common.t,true,false,false);wire=add(room.compactFor(last)??room.full,local)}
  const build=performance.now()-start
  start=performance.now()
  const decoded=decoder.read(JSON.parse(wire));assert(decoded,'codec must decode every real frame')
  const decode=performance.now()-start
  if(verify)assert.deepEqual(decoded,frame,'exact captured world and private suffix')
  last=common.t
  return {build,decode,bytes:verify?bytes(wire):0}
 }
}
const modes=['ordinary','pose','columns']
function replay(rows,i,verify=false){
 const sessions=Object.fromEntries(modes.map(m=>[m,session(m)])),samples=Object.fromEntries(modes.map(m=>[m,{build:[],decode:[],total:0}]))
 for(const [j,row] of rows.entries()){
  const order=(i+j)%2?modes.slice().reverse():modes
  for(const mode of order){
   const sample=sessions[mode](row,verify)
   if(j){samples[mode].build.push(sample.build);samples[mode].decode.push(sample.decode);samples[mode].total+=sample.bytes}
  }
 }
 return samples
}
for(const filename of readdirSync(folder).filter(n=>n.endsWith('.jsonl')).sort()){
 const rows=readFileSync(join(folder,filename),'utf8').trim().split('\n').map(l=>JSON.parse(l)).map(({raw,frame})=>({...splitFrame(frame),raw,frame}))
 assert(rows.length>=20)
 const exact=replay(rows,0,true)
 for(let i=0;i<4;i++)replay(rows,i)
 const stats=Object.fromEntries(modes.map(mode=>[mode,{build:[],decode:[],roundBuild:[],roundDecode:[]}]))
 for(let i=0;i<runs;i++){
  const sample=replay(rows,i)
  for(const mode of modes){stats[mode].build.push(...sample[mode].build);stats[mode].decode.push(...sample[mode].decode);stats[mode].roundBuild.push(p95(sample[mode].build));stats[mode].roundDecode.push(p95(sample[mode].decode))}
 }
 const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]
 const report={filename,packets:rows.length-1,bytes:Object.fromEntries(modes.map(m=>[m,exact[m].total])),buildP95:Object.fromEntries(modes.map(m=>[m,p95(stats[m].build)])),decodeP95:Object.fromEntries(modes.map(m=>[m,p95(stats[m].decode)])),medianRoundBuildP95:Object.fromEntries(modes.map(m=>[m,median(stats[m].roundBuild)])),medianRoundDecodeP95:Object.fromEntries(modes.map(m=>[m,median(stats[m].roundDecode)]))}
 console.log('ROTLINE_SPARSE_COLUMN_REPLAY '+JSON.stringify(report))
}
