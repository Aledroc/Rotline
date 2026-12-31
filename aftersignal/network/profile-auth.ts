/** Node-only profile admission. No secrets in URL, public World, logs or
 * connection state: convert the first text frame to a hash immediately. */
import {createHash,timingSafeEqual} from 'node:crypto'
import {WebSocket,type RawData} from 'ws'
import {validProof} from './profile-proof.ts'
export const proofFailure=4007
export const proofWaitMs=6000,proofPendingLimit=256
export function proofDigest(token:unknown){
 if(!validProof(token))return undefined
 return createHash('sha256').update('Rotline/profile-proof/v1\0').update(Buffer.from(token,'hex')).digest('hex')
}
export function matchesDigest(stored:unknown,received:unknown){
 return validProof(stored)&&validProof(received)&&timingSafeEqual(Buffer.from(stored,'hex'),Buffer.from(received,'hex'))
}
export type ProfileDecision='legacy'|'register'|'protected'|'reject'
export function profileDecision(existing:boolean,stored:unknown,proof?:string):ProfileDecision{
 if(stored!==undefined)return matchesDigest(stored,proof)?'protected':'reject'
 if(existing||!validProof(proof))return 'legacy'
 return 'register'
}
export function validateProfileProofs(value:unknown){
 if(value===undefined)return
 if(!value||typeof value!=='object'||Array.isArray(value)||
    Object.entries(value).some(([id,hash])=>!/^[a-f0-9-]{36}$/.test(id)||!validProof(hash)))
  throw Error('Повреждены сведения о защите профилей')
}
export function rejectProof(socket:WebSocket){
 if(socket.readyState===WebSocket.OPEN)socket.close(proofFailure,'Profile verification failed')
}
let pending=0
/** An opt-in modern client must prove possession before loading/joining a
 * room. Old protocol clients send no auth flag and remain legacy compatible.
 * The pending budget is for unverified sockets only, not active player cap. */
export function receiveProfileProof(socket:WebSocket,flag:string|null):Promise<string|undefined|null>{
 if(flag===null)return Promise.resolve(undefined)
 if(flag!=='1'||pending>=proofPendingLimit){rejectProof(socket);return Promise.resolve(null)}
 return new Promise(resolve=>{
  let finished=false
  pending++
  const end=(value:string|null,close=false)=>{
   if(finished)return
   finished=true;pending--;clearTimeout(timer)
   socket.off('message',message);socket.off('close',gone)
   if(close)rejectProof(socket)
   resolve(value)
  }
  const gone=()=>end(null)
  const message=(raw:RawData,binary:boolean)=>{
   if(binary){end(null,true);return}
   let value:unknown
   try{value=JSON.parse(raw.toString())}catch{end(null,true);return}
   if(!value||typeof value!=='object'||Array.isArray(value)){end(null,true);return}
   const data=value as Record<string,unknown>
   if(Object.keys(data).length!==2||data.type!=='ProfileProof'){end(null,true);return}
   const hash=proofDigest(data.token)
   end(hash??null,!hash)
  }
  const timer=setTimeout(()=>end(null,true),proofWaitMs)
  timer.unref()
  socket.once('message',message);socket.once('close',gone)
  if(socket.readyState!==WebSocket.OPEN)end(null)
 })
}

