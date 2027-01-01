import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {periodicCheckpoints} from '../persistence/checkpoints.ts'
import {binaryCheckpoint,encodeBinaryCheckpoint,decodeBinaryCheckpoint,readCheckpoint,latestCheckpoint,durableReplaceCheckpoint,materializeCheckpoint,jsonCheckpointGraph} from '../persistence/checkpoint-record.ts'
import type {World} from '../sim.ts'
const state=(t:number,tag:string)=>({t,version:10,players:{a:{profile:{call:tag},water:99.12345678901234}},mobs:[{uid:'z1',x:10,y:20}],store:{roots:{one:{contents:['i1']}},items:{i1:{durability:72.45,parent:'one'}}},undefinedField:undefined,loss:NaN,minimum:-0,parts:[1,undefined,,Infinity],tag}) as unknown as World
const normalized=(w:World)=>JSON.parse(JSON.stringify(w))
test('binary native checkpoint exact historic JSON semantics, corruption and unsupported graph fail closed',()=>{
 const raw=state(123,'Сохраняемый герой'),shared={one:9};Object.assign(raw,{a:shared,b:shared})
 const binary=encodeBinaryCheckpoint(raw);assert.ok(binary&&binaryCheckpoint(binary))
 assert.equal(JSON.stringify(decodeBinaryCheckpoint(binary)),JSON.stringify(raw))
 assert.deepEqual(decodeBinaryCheckpoint(binary),normalized(raw))
 const corrupt=Buffer.from(binary);corrupt[corrupt.length-1]^=1
 assert.throws(()=>decodeBinaryCheckpoint(corrupt),/Контрольная сумма/)
 assert.throws(()=>decodeBinaryCheckpoint(binary.subarray(0,-1)),/размер/)
 const wrongTick=Buffer.from(binary);wrongTick.writeBigUInt64LE(124n,12);assert.throws(()=>decodeBinaryCheckpoint(wrongTick),/Тик/)
 const cyclic=state(1,'cycle');Object.assign(cyclic,{self:cyclic});assert.equal(jsonCheckpointGraph(cyclic),false);assert.equal(encodeBinaryCheckpoint(cyclic),undefined);assert.throws(()=>JSON.stringify(cyclic))
 const map=state(1,'map');Object.assign(map,{extra:new Map([['x',1]])});assert.equal(encodeBinaryCheckpoint(map),undefined);assert.deepEqual(normalized(map).extra,{})
 const big=state(1,'bigint');Object.assign(big,{extra:3n});assert.equal(encodeBinaryCheckpoint(big),undefined);assert.throws(()=>JSON.stringify(big))
 const custom=state(1,'custom');Object.assign(custom,{extra:{toJSON(){return 'native conversion'}}});assert.equal(encodeBinaryCheckpoint(custom),undefined);assert.equal(normalized(custom).extra,'native conversion')
 const accessor=state(1,'accessor');let reads=0;Object.defineProperty(accessor,'extra',{enumerable:true,get(){reads++;return 3}});assert.equal(encodeBinaryCheckpoint(accessor),undefined);assert.equal(reads,0,'guard does not evaluate arbitrary getter');assert.equal(normalized(accessor).extra,3)
 const hidden=state(1,'hidden toJSON');Object.defineProperty(hidden,'toJSON',{value:()=>({t:1,custom:true})});assert.equal(encodeBinaryCheckpoint(hidden),undefined);assert.deepEqual(normalized(hidden),{t:1,custom:true})
 const unusual=state(1,'nonenumerable array index'),list:number[]=[];Object.defineProperty(list,'0',{value:7,enumerable:false,configurable:true});Object.assign(unusual,{extra:list});assert.equal(encodeBinaryCheckpoint(unusual),undefined);assert.deepEqual(normalized(unusual).extra,[7])
 const inherited=state(1,'inherited sparse array index');Object.assign(inherited,{extra:Array(6)});try{Object.defineProperty(Array.prototype,'5',{value:99,writable:true,configurable:true});assert.equal(encodeBinaryCheckpoint(inherited),undefined);assert.equal(normalized(inherited).extra[5],99)}finally{delete (Array.prototype as unknown as Record<string,unknown>)['5']}
})
test('one authority: sync binary/json replacement, legacy WAL tie, fault before rename and explicit exact materialization',()=>{
 const dir=mkdtempSync(join(tmpdir(),'rotline-binary-checkpoint-')),file=join(dir,'world.json'),wal=file+'.wal'
 try{
  const a=state(10,'old'),b=state(11,'new'),sameTickTrade=state(11,'legacy trade latest same tick'),after=state(12,'newer'),data=encodeBinaryCheckpoint(b)!
  durableReplaceCheckpoint(file,JSON.stringify(a));assert.deepEqual(readCheckpoint(file).state,normalized(a))
  assert.throws(()=>durableReplaceCheckpoint(file,data,()=>{throw Error('interruption after fsync before rename')}),/interruption/)
  assert.deepEqual(latestCheckpoint(file).latest?.state,normalized(a),'undelivered temp cannot replace durable world')
  durableReplaceCheckpoint(file,data);assert.equal(readCheckpoint(file).format,'binary');assert.deepEqual(latestCheckpoint(file).latest?.state,normalized(b))
  durableReplaceCheckpoint(wal,JSON.stringify(sameTickTrade));assert.equal(latestCheckpoint(file).latest?.path,wal,'legacy WAL wins tick tie exactly')
  durableReplaceCheckpoint(file,encodeBinaryCheckpoint(after)!);assert.deepEqual(latestCheckpoint(file).latest?.state,normalized(after))
  assert.deepEqual(materializeCheckpoint(file),normalized(after));assert.equal(readCheckpoint(file).format,'json');assert.equal(existsSync(wal),false);assert.equal(readFileSync(file,'utf8'),JSON.stringify(after))
  const corrupt=Buffer.from(encodeBinaryCheckpoint(after)!);corrupt[corrupt.length-1]^=1;durableReplaceCheckpoint(file,corrupt)
  durableReplaceCheckpoint(wal,JSON.stringify(sameTickTrade));assert.throws(()=>latestCheckpoint(file),/Контрольная сумма/,'invalid current complete record is never silent rollback')
 }finally{rmSync(dir,{recursive:true,force:true})}
})
test('ordinary async generation barrier never overwrites newer binary critical record',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'rotline-binary-ordinary-')),file=join(dir,'world.json')
 let release!:()=>void
 const gate=new Promise<void>(r=>release=r)
 const complete:boolean[]=[]
 const {writeFile}=await import('node:fs/promises')
 const writer=periodicCheckpoints(file,{write:async(path,data)=>{await gate;await writeFile(path,data,{flush:true})},completed:(_,committed)=>complete.push(committed)})
 try{
  durableReplaceCheckpoint(file,JSON.stringify(state(1,'initial')))
  writer.schedule(JSON.stringify(state(2,'old ordinary')))
  writer.invalidate();const newer=state(3,'critical');durableReplaceCheckpoint(file,encodeBinaryCheckpoint(newer)!)
  release();await writer.idle();assert.deepEqual(complete,[false]);assert.equal(readCheckpoint(file).format,'binary');assert.deepEqual(readCheckpoint(file).state,normalized(newer))
  const routine=state(4,'new routine');writer.schedule(JSON.stringify(routine));await writer.idle()
  assert.deepEqual(complete,[false,true]);assert.equal(readCheckpoint(file).format,'json');assert.deepEqual(readCheckpoint(file).state,normalized(routine))
 }finally{release();await writer.idle();rmSync(dir,{recursive:true,force:true})}
})
