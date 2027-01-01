import {createHash} from 'node:crypto'
import {existsSync,readFileSync,unlinkSync,writeFileSync} from 'node:fs'
import {serialize,deserialize} from 'node:v8'
import {replaceSave} from '../replace-save.ts'
import type {World} from '../sim.ts'

/** One authoritative checkpoint path may contain the legacy plain JSON or
 * the explicitly enabled Node native V8 record. The legacy trade WAL is
 * ALWAYS ordinary JSON and retains its exact >=tick priority. No sidecar,
 * asynchronous critical commit, new world fields or save migration. */
const magic=Buffer.from('ROTBN1\0\0'),headerBytes=52,maxPayload=64*1024*1024
export type CheckpointRecord={state:World,format:'json'|'binary',path:string}

/** Before publishing a critical record, prove the actual complete object
 * graph is ordinary JSON data. Repeated references are allowed, cycles,
 * custom objects, bigint, functions and symbol values use the exact legacy
 * serializer instead (which may throw as before). Undefined/nonfinite
 * primitives retain native JSON omission/null semantics on read.
 * Rooted game objects are shallow; reserve bounded failure-to-JSON for
 * unusual depth rather than changing the admissible legacy save shape. */
export function jsonCheckpointGraph(root:unknown):boolean{
 if(root===null||typeof root!=='object')return false
 // JSON.stringify arrays reads inherited and non-enumerable *indices*
 // unlike ordinary object enumeration. Never admit unusual numeric data
 // on Array/Object prototypes or a non-ordinary own array descriptor.
 const index=(key:string)=>{const n=Number(key);return Number.isSafeInteger(n)&&n>=0&&n<0xffffffff&&String(n)===key?n:undefined}
 if(Object.getOwnPropertyNames(Array.prototype).some(k=>index(k)!==undefined)||
    Object.getOwnPropertyNames(Object.prototype).some(k=>index(k)!==undefined))return false
 const ancestors:object[]=[]
 function visit(value:object):boolean{
  if(ancestors.length>=64||ancestors.includes(value))return false
  const proto=Object.getPrototypeOf(value),array=Array.isArray(value)
  if(array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)return false
  // JSON.stringify may invoke even a non-enumerable custom toJSON.
  if('toJSON' in value)return false
  ancestors.push(value)
  function member(property:PropertyDescriptor|undefined){
   if(!property||!('value' in property))return false
   const x=property.value,kind=typeof x
   if(kind==='object'&&x!==null)return visit(x as object)
   return kind!=='bigint'&&kind!=='function'&&kind!=='symbol'
  }
  if(array){
   if(value.length>1000000)return false
   for(const key of Object.getOwnPropertyNames(value)){
    if(key==='length')continue
    const n=index(key),property=Object.getOwnPropertyDescriptor(value,key)
    if(n===undefined||n>=value.length||!property?.enumerable||!member(property))return false
   }
  }else for(const key in value){
   const property=Object.getOwnPropertyDescriptor(value,key)
   if(!property)continue // inherited enumerable keys are ignored by JSON
   if(!member(property))return false
  }
  ancestors.pop()
  return true
 }
 return visit(root)
}
const digest=(data:Buffer)=>createHash('sha256').update(data).digest()
export function encodeBinaryCheckpoint(world:World):Buffer|undefined{
 if(!Number.isSafeInteger(world?.t)||world.t<0||!jsonCheckpointGraph(world))return
 let payload:Buffer
 try{payload=serialize(world)}catch{return}
 if(!payload.length||payload.length>maxPayload)return
 const header=Buffer.allocUnsafe(headerBytes)
 magic.copy(header,0);header.writeUInt32LE(payload.length,8);header.writeBigUInt64LE(BigInt(world.t),12);digest(payload).copy(header,20)
 return Buffer.concat([header,payload],headerBytes+payload.length)
}
export function binaryCheckpoint(data:Buffer){return data.length>=magic.length&&data.subarray(0,magic.length).equals(magic)}
/** Corrupt/unsupported binary is a hard load error, not permission to start
 * a fresh world or silently choose the previous state. Normalize to the
 * exact historic JSON graph BEFORE the existing restore/migrate validates. */
export function decodeBinaryCheckpoint(data:Buffer):World{
 if(!binaryCheckpoint(data)||data.length<headerBytes)throw Error('Повреждён заголовок двоичного сохранения')
 const length=data.readUInt32LE(8),tick=data.readBigUInt64LE(12)
 if(!length||length>maxPayload||data.length!==headerBytes+length||tick>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Некорректный размер двоичного сохранения')
 const payload=data.subarray(headerBytes)
 if(!digest(payload).equals(data.subarray(20,52)))throw Error('Контрольная сумма двоичного сохранения не совпадает')
 const raw=deserialize(payload)
 if(!jsonCheckpointGraph(raw))throw Error('Двоичное сохранение не соответствует JSON-контракту мира')
 const state=JSON.parse(JSON.stringify(raw)) as World
 if(!state||!Number.isSafeInteger(state.t)||state.t!==Number(tick))throw Error('Тик двоичного сохранения не совпадает')
 return state
}
export function readCheckpoint(path:string,legacyOnly=false):CheckpointRecord{
 const data=readFileSync(path)
 if(binaryCheckpoint(data)){
  if(legacyOnly)throw Error('Журнал торговли должен быть JSON')
  return {state:decodeBinaryCheckpoint(data),format:'binary',path}
 }
 return {state:JSON.parse(data.toString('utf8')),format:'json',path}
}
export function checkpointExists(file:string,journal=file+'.wal'){return existsSync(file)||existsSync(journal)}
export function latestCheckpoint(file:string,journal=file+'.wal'){
 const main=existsSync(file)?readCheckpoint(file):undefined
 const wal=existsSync(journal)?readCheckpoint(journal,true):undefined
 // Preserve historical trade WAL precedence exactly, including equal tick.
 const latest=wal&&(!main||wal.state.t>=main.state.t)?wal:main
 return {latest,mainFormat:main?.format}
}
/** Same existing synchronous flush and atomic replace, with an optional
 * notification after sync write used for profiling or fault injection.
 * A failed write/rename must not acknowledge or retire the previous state. */
export function durableReplaceCheckpoint(path:string,data:string|Buffer,afterWrite?:()=>void){
 writeFileSync(path+'.tmp',data,{flush:true});afterWrite?.();replaceSave(path)
}
/** Explicit offline export / current flag-off recovery. Both representations
 * are the same authoritative path, so no unordered sidecar can override it.
 * Retire only the old legacy WAL, after the exact selected state is durable. */
export function materializeCheckpoint(file:string,journal=file+'.wal',source=latestCheckpoint(file,journal).latest){
 if(!source)throw Error('Нет сохранения для преобразования')
 durableReplaceCheckpoint(file,JSON.stringify(source.state))
 if(existsSync(journal))unlinkSync(journal)
 return source.state
}
