// Saved actual native 16/32 packet captures from existing authorized same-repo
// CI, no fleet recapture. Complete native build/JSON parse/reader + overlay,
// exact public/private equality and default no-context Deflate.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {deflateRawSync,constants} from 'node:zlib'
import {columnPrefix,columnSnapshots,columnSnapshotReader} from '../network/column-snapshots.ts'
import {splitFrame} from './pose-vector-micro.mjs'
const folder=process.argv[2];assert(folder)
const modes=['columns','xor'],rounds=12,percent=(a,q)=>a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*q)-1]
const bytes=s=>Buffer.byteLength(s)<1024?Buffer.byteLength(s):deflateRawSync(s,{flush:constants.Z_SYNC_FLUSH,finishFlush:constants.Z_SYNC_FLUSH}).length-4
function session(xor){const history=columnSnapshots(),reader=columnSnapshotReader(undefined,xor);let last
 return ({common,local,frame},verify=false)=>{
  let start=performance.now();const projected=columnPrefix(common);assert(projected)
  const c=history.capture(projected,common.t,xor),wire=c.prefixFor(last,xor)+','+JSON.stringify(local).slice(1),build=performance.now()-start
  start=performance.now();const raw=JSON.parse(wire),decoded=reader.read(raw),decode=performance.now()-start;assert(decoded)
  if(verify)assert.deepEqual(decoded,frame,'all actual native public/private values including remote care')
  last=common.t;return {build,decode,bytes:verify?bytes(wire):0,xor:raw.columnXorV1===1}
 }
}
function replay(rows,round,verify=false){
 const sessions={columns:session(false),xor:session(true)},out={columns:{build:[],decode:[],bytes:0,xors:0},xor:{build:[],decode:[],bytes:0,xors:0}}
 for(const [j,row] of rows.entries())for(const mode of (j+round)%2?modes.slice().reverse():modes){const x=sessions[mode](row,verify);if(j){const o=out[mode];o.build.push(x.build);o.decode.push(x.decode);o.bytes+=x.bytes;o.xors+=+x.xor}}
 return out
}
for(const filename of readdirSync(folder).filter(n=>n.endsWith('.jsonl')).sort()){
 const rows=readFileSync(join(folder,filename),'utf8').trim().split('\n').map(l=>JSON.parse(l)).map(({frame})=>({...splitFrame(frame),frame}));assert(rows.length>=20)
 const exact=replay(rows,0,true),timing={columns:{build:[],decode:[],roundBuild:[],roundDecode:[]},xor:{build:[],decode:[],roundBuild:[],roundDecode:[]}}
 for(let i=0;i<4;i++)replay(rows,i)
 for(let i=0;i<rounds;i++){const out=replay(rows,i);for(const m of modes){timing[m].build.push(...out[m].build);timing[m].decode.push(...out[m].decode);timing[m].roundBuild.push(percent(out[m].build,.95));timing[m].roundDecode.push(percent(out[m].decode,.95))}}
 const report={filename,packets:rows.length-1,actualXors:exact.xor.xors,bytes:Object.fromEntries(modes.map(m=>[m,exact[m].bytes])),gainPct:100*(1-exact.xor.bytes/exact.columns.bytes),buildP95:Object.fromEntries(modes.map(m=>[m,percent(timing[m].build,.95)])),decodeP95:Object.fromEntries(modes.map(m=>[m,percent(timing[m].decode,.95)])),medianRoundBuildP95:Object.fromEntries(modes.map(m=>[m,percent(timing[m].roundBuild,.5)])),medianRoundDecodeP95:Object.fromEntries(modes.map(m=>[m,percent(timing[m].roundDecode,.5)]))}
 console.log('ROTLINE_COLUMN_XOR_REPLAY '+JSON.stringify(report))
 assert(report.gainPct>=10&&report.actualXors>rows.length*.8,'material incremental compressed wire gain on actual captures')
 // Avoid accepting marginal wire gain at the expense of hot CPU. The p95
 // median across alternating actual round replays rejects sustained >20%.
 assert(report.medianRoundBuildP95.xor<=report.medianRoundBuildP95.columns*1.2&&report.medianRoundDecodeP95.xor<=report.medianRoundDecodeP95.columns*1.2,'full native build/decode p95 must qualify')
}
