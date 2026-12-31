/** A device-local bearer capability, not a password or public profile ID. */
export type ProfileAccess={state:'protected'|'legacy',mayClaim:boolean}
export const proofKey=(id:string)=>'rotline:profile-proof:v1:'+id
export const validProof=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value)
type StoragePort=Pick<Storage,'getItem'|'setItem'>
export function safeProofTransport(protocol:string,host:string){
 return protocol==='https:'||protocol==='http:'&&['localhost','127.0.0.1','[::1]','::1'].includes(host)
}
/** Persist BEFORE registering with the server, or don't register at all.
 * Never overwrite corrupted existing material and never fall back to a
 * session-only token: losing it would lock a genuinely protected profile. */
export function deviceProof(id:string,storage:StoragePort,random:(bytes:Uint8Array<ArrayBuffer>)=>Uint8Array<ArrayBuffer>):string|undefined{
 try{
  const key=proofKey(id),prior=storage.getItem(key)
  if(prior!==null)return validProof(prior)?prior:undefined
  const created=Array.from(random(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
  if(!validProof(created))return
  storage.setItem(key,created)
  return storage.getItem(key)===created?created:undefined
 }catch{return undefined}
}

