import {Buffer} from 'node:buffer'

const maxEntries=8,maxPrefixBytes=512*1024

/** Exact UTF-8 materialization of the already-public prefix for one room
 * tick. This is NOT a compression codec, protocol, shared private view or
 * persistent cache. Each outbound buffer is a new allocation and is never
 * mutated or pooled while ws may still own it. Text opcode is selected by
 * the caller (binary:false); native permessage-deflate remains unchanged. */
export function frameTextCache(){
 const prefixes=new Map<string,Buffer>()
 let retained=0,hits=0,frames=0,fallback=0
 function join(prefix:string,suffix:string):string|Buffer{
  // worldFrame's suffix always starts a JSON member with a comma. Refuse
  // unknown boundaries (including any possible split surrogate pair),
  // tiny or unusually large prefixes, and any over-limit cache entry.
  // Never infer that equal characters imply equal bytes across arbitrary
  // UTF-16 boundaries: fall back to the original complete string.
  if(prefix.length<1024||prefix.length>maxPrefixBytes||suffix.charCodeAt(0)!==44){fallback++;return prefix+suffix}
  let common=prefixes.get(prefix)
  if(common){hits++}
  else{
   if(prefixes.size>=maxEntries||prefix.length>maxPrefixBytes-retained){fallback++;return prefix+suffix}
   const size=Buffer.byteLength(prefix)
   if(size>maxPrefixBytes-retained){fallback++;return prefix+suffix}
   common=Buffer.from(prefix,'utf8')
   prefixes.set(prefix,common);retained+=common.length
  }
  // No private suffix in the map. Buffer.concat copies both parts into
  // a fresh immutable-by-ownership message, not a shared writable view.
  frames++
  return Buffer.concat([common,Buffer.from(suffix,'utf8')])
 }
 return {join,stats:()=>({entries:prefixes.size,retained,hits,frames,fallback})}
}
