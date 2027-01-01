import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {periodicCheckpoints} from '../persistence/checkpoints.ts'

test('SAVE · ordinary async checkpoint never overwrites newer critical save; coalesces pending',async()=>{
 const root=mkdtempSync(join(tmpdir(),'rotline-checkpoint-')),file=join(root,'world.json')
 let release!:()=>void
 const gate=new Promise<void>(resolve=>{release=resolve})
 const written:string[]=[],completed:boolean[]=[],errors:unknown[]=[]
 let hold=true
 const writer=periodicCheckpoints(file,{
  write:async(path,data)=>{written.push(data);if(hold){hold=false;await gate}await writeFile(path,data,{flush:true})},
  completed:(_,saved)=>completed.push(saved),failed:error=>errors.push(error)
 })
 try{
  writeFileSync(file,'initial')
  writeFileSync(file+'.wal','journal must not be deleted by periodic checkpoint')
  writer.schedule('old ordinary')
  writer.schedule('discarded ordinary')
  writer.invalidate()
  writeFileSync(file,'critical durable',{flush:true})
  release()
  await writer.idle()
  assert.equal(readFileSync(file,'utf8'),'critical durable')
  assert.deepEqual(completed,[false])
  assert.deepEqual(written,['old ordinary'])
  writer.schedule('second ordinary');writer.schedule('stale pending');writer.schedule('fresh pending')
  await writer.idle()
  assert.equal(readFileSync(file,'utf8'),'fresh pending')
  assert.deepEqual(written,['old ordinary','second ordinary','fresh pending'])
  assert.deepEqual(completed,[false,true,true])
  assert.deepEqual(errors,[])
  assert.equal(readFileSync(file+'.wal','utf8'),'journal must not be deleted by periodic checkpoint')
  assert.deepEqual(readdirSync(root).sort(),['world.json','world.json.wal'])
 }finally{release();await writer.idle();rmSync(root,{recursive:true,force:true})}
})

test('profiling cause masks partition actual synchronous checkpoints without discarding combined reasons',async()=>{
 const {checkpointBits,checkpointMask}=await import('../profiling/checkpoint-causes.ts')
 const names=Object.keys(checkpointBits) as (keyof typeof checkpointBits)[]
 for(let mask=0;mask<64;mask++){
  const causes=Object.fromEntries(names.map(name=>[name,!!(mask&checkpointBits[name])])) as Record<keyof typeof checkpointBits,boolean>
  assert.equal(checkpointMask(causes),mask)
 }
})
