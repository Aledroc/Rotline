import assert from 'node:assert/strict'
import {createHash,timingSafeEqual} from 'node:crypto'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {performance} from 'node:perf_hooks'
import {constants,zstdCompressSync,zstdDecompressSync} from 'node:zlib'
import {action,interaction,stepRoom} from '../sim.ts'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {replaceSave} from '../replace-save.ts'

// Research only, never imported by server. Full existing World JSON and
// original synchronous flush+replace. NOT a game protocol or save format.
const MAGIC=Buffer.from('RZJ1'), HEADER=44,CAP=64*1024*1024
const sha=bytes=>createHash('sha256').update(bytes).digest()
const options={params:{[constants.ZSTD_c_compressionLevel]:1}}
const encode=json=>{
 const raw=Buffer.from(json,'utf8')
 assert.ok(raw.length>0&&raw.length<=CAP)
 const compressed=zstdCompressSync(raw,options)
 assert.ok(compressed.length>0&&compressed.length<=CAP)
 const header=Buffer.alloc(HEADER)
 MAGIC.copy(header);header.writeUInt32BE(raw.length,4);header.writeUInt32BE(compressed.length,8);sha(raw).copy(header,12)
 return Buffer.concat([header,compressed])
}
const decode=record=>{
 assert.ok(record.length>HEADER&&record.subarray(0,4).equals(MAGIC),'record magic')
 const length=record.readUInt32BE(4),packed=record.readUInt32BE(8)
 assert.ok(length>0&&length<=CAP&&packed>0&&packed<=CAP&&packed===record.length-HEADER,'bounded exact record lengths')
 const raw=zstdDecompressSync(record.subarray(HEADER),{maxOutputLength:length,rejectGarbageAfterEnd:true})
 assert.ok(raw.length===length&&timingSafeEqual(sha(raw),record.subarray(12,44)),'record length/hash')
 return raw
}
const read=path=>{const bytes=readFileSync(path);return JSON.parse((bytes.subarray(0,4).equals(MAGIC)?decode(bytes):bytes).toString('utf8'))}
const latest=(file,journal)=>existsSync(journal)&&(!existsSync(file)||read(journal).t>=read(file).t)?journal:file
const write=(file,data)=>{writeFileSync(file+'.tmp',data,{flush:true});replaceSave(file)}
const percentile=(v,p)=>{const a=v.slice().sort((x,y)=>x-y);return Math.round(a[Math.ceil(p*a.length)-1]*1000)/1000}
const measure=fn=>{const a=performance.now(),value=fn();return {value,ms:performance.now()-a}}
const summarize=rows=>Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,{p50:percentile(v,.5),p95:percentile(v,.95),p99:percentile(v,.99)}]))
const root=mkdtempSync(join(tmpdir(),'rotline-zstd-research-')),results=[]
try{
 // Native Zstd convenience API and exact JSON UTF8, including non-Latin
 // characters, astral characters and JSON.stringify escaping.
 const unicode=JSON.stringify({name:'Дождь — 雨 ☔ 🧟',escaped:'\ud800',t:9})
 assert.ok(decode(encode(unicode)).equals(Buffer.from(unicode,'utf8')))
 const source=naturalFleet()
 for(const count of [32,64]){
  const ids=Array.from({length:count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
  const {world:w,slots}=makeFleetStress(source,ids,true),inputs=new Map(ids.map(id=>[id,{x:0,y:0,run:false,slow:false}]))
  assert.ok(verify(w.store));const states=[structuredClone(w)]
  for(const slot of slots.filter(s=>s.id)){
   const h=interaction(w,slot.id);assert.ok(h&&!h.reason&&h.context,'physical boarding context')
   assert.notEqual(action(w,slot.id,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,h.context),false)
   inputs.set(slot.id,{...slot.input,run:false,slow:false})
  }
  assert.equal(+(!!w.driver)+w.roadVehicles.filter(v=>v.driver).length,12)
  for(let i=0;i<18;i++)stepRoom(w,inputs)
  states.push(structuredClone(w))
  for(const id of ids)inputs.set(id,{x:0,y:0,run:false,slow:false})
  for(let i=0;i<32;i++)stepRoom(w,inputs)
  states.push(structuredClone(w));assert.ok(verify(w.store))
  const sizes=[],file=join(root,'world.json'),journal=file+'.wal'
  for(const snapshot of states){
   const text=JSON.stringify(snapshot),record=encode(text)
   assert.ok(decode(record).equals(Buffer.from(text,'utf8')),'full exact UTF8 native ledger')
   assert.deepEqual(JSON.parse(decode(record).toString('utf8')),JSON.parse(text))
   sizes.push({json:Buffer.byteLength(text),zstd:record.length})
   // Single authoritative path: native old JSON, then temp binary not yet
   // renamed, then new reader. Same-tick legacy WAL remains winner.
   write(file,text);writeFileSync(file+'.tmp',record,{flush:true})
   assert.equal(readFileSync(file,'utf8'),text);replaceSave(file)
   assert.deepEqual(read(file),JSON.parse(text))
   const same={...JSON.parse(text),t:snapshot.t,probe:'same-tick legacy journal'}
   write(journal,JSON.stringify(same));assert.equal(latest(file,journal),journal)
   write(journal,JSON.stringify({...same,t:snapshot.t-1}));assert.equal(latest(file,journal),file)
   // New reader cannot silently choose older valid JSON if new authoritative
   // record is damaged. Materialize exact JSON before old reader downgrade.
   const bad=Buffer.from(record);bad[12]^=1;write(file,bad)
   assert.throws(()=>latest(file,journal));assert.throws(()=>decode(record.subarray(0,-1)))
   const badLength=Buffer.from(record);badLength.writeUInt32BE(CAP+1,4);assert.throws(()=>decode(badLength))
   write(file,record);assert.equal(latest(file,journal),file)
   write(file,JSON.stringify(read(file)));assert.equal(readFileSync(file,'utf8'),text)
   rmSync(journal)
  }
  const arms={}
  for(const order of ['AB','BA']){
   const samples={json:[],zstdSerialize:[],zstdEncode:[],jsonWrite:[],zstdWrite:[],jsonTotal:[],zstdTotal:[]},aFile=join(root,order+'-old.json'),bFile=join(root,order+'-new.json')
   // Four warmups and 16 paired samples per full state in each order. Same
   // temp directory/filesystem, original writeFileSync flush and replaceSave.
   // Separate timers are included in both totals; no precomputed JSON.
   for(let pass=-4;pass<16;pass++)for(const snapshot of states){
    let a,b,c,aw,bw
    const old=()=>{a=measure(()=>JSON.stringify(snapshot));aw=measure(()=>write(aFile,a.value))}
    const next=()=>{b=measure(()=>JSON.stringify(snapshot));c=measure(()=>encode(b.value));bw=measure(()=>write(bFile,c.value))}
    if(order==='AB'){old();next()}else{next();old()}
    if(pass>=0){
     samples.json.push(a.ms);samples.zstdSerialize.push(b.ms);samples.zstdEncode.push(c.ms);samples.jsonWrite.push(aw.ms);samples.zstdWrite.push(bw.ms);samples.jsonTotal.push(a.ms+aw.ms);samples.zstdTotal.push(b.ms+c.ms+bw.ms)
    }
   }
   const ms=summarize(samples),relative=1-ms.zstdTotal.p95/ms.jsonTotal.p95,absolute=ms.jsonTotal.p95-ms.zstdTotal.p95
   arms[order]={ms,samples:samples.json.length,relative,absolute,qualified:relative>.20&&absolute>1&&ms.zstdTotal.p50<ms.jsonTotal.p50}
  }
  const result={count,states:states.length,items:Object.keys(w.store.items).length,roots:Object.keys(w.store.roots).length,mobs:w.mobs.length,vehicles:w.roadVehicles.length+1,physicalBoarded:12,exactFullState:3,sizes,arms,qualified:Object.values(arms).every(a=>a.qualified)}
  results.push(result);console.log('ROTLINE_CRITICAL_ZSTD_RESEARCH '+JSON.stringify(result))
 }
 console.log('ROTLINE_CRITICAL_ZSTD_DECISION '+JSON.stringify({node:process.version,qualified:results.every(r=>r.qualified),results:results.map(r=>({count:r.count,qualified:r.qualified})),meaning:'Research only. No runtime, no format change. Must pass >20% and >1ms total p95 in both orders at both loads before any rollout decision.'}))
}finally{rmSync(root,{recursive:true,force:true})}
