import type {InventoryView} from '../inventory/model.ts'
export const inventoryMemoLimit=65536,inventoryKeepaliveTicks=20
type Memo={prefix:string,suffix:string,sentTick:number}
/** The complete native packet is serialized ONCE. Only a uniquely located
 * top-level global ledger revision is excluded from duplicate comparison.
 * Original packet bytes, all private fields and root/item revisions are
 * retained on every actual send. Unsupported/oversize input is fail-open
 * to the exact previous native send, never a partial/synthetic view. */
export function privateInventoryFrames(limit=inventoryMemoLimit,keepalive=inventoryKeepaliveTicks){
 let previous:Memo|undefined
 const clear=()=>{previous=undefined}
 const due=(tick:number)=>!!previous&&(!Number.isSafeInteger(tick)||tick<previous.sentTick||tick-previous.sentTick>=keepalive)
 function packet(view:InventoryView,tick:number,force=false):{wire:string|undefined,bytes:number,suppressed:boolean}{
  const wire=JSON.stringify({inventory:view}),bytes=Buffer.byteLength(wire)
  if(wire.length>limit||!Number.isSafeInteger(view.rev)||view.rev<0||!Number.isSafeInteger(tick)||tick<0){
   clear();return {wire,bytes,suppressed:false}
  }
  // Existing access.view literal order is sizes, rev, roots. This exact
  // top-level marker must occur in the native serialized packet. If a
  // nested record contained the same marker, uniqueness fails; do not
  // guess or suppress it. Escaped text cannot imitate the raw marker.
  const keys=Object.keys(view),revision=String(view.rev),marker=',"rev":'+revision+',"roots":'
  const at=wire.indexOf(marker)
  if(keys[0]!=='sizes'||keys[1]!=='rev'||keys[2]!=='roots'||!Array.isArray(view.roots)||
   !wire.startsWith('{"inventory":{"sizes":')||at<0||wire.indexOf(marker,at+1)!==-1){
   clear();return {wire,bytes,suppressed:false}
  }
  const start=at+',"rev":'.length,end=start+revision.length,prefix=wire.slice(0,start),suffix=wire.slice(end)
  if(!force&&!due(tick)&&previous?.prefix===prefix&&previous.suffix===suffix)return {wire:undefined,bytes,suppressed:true}
  previous={prefix,suffix,sentTick:tick}
  return {wire,bytes,suppressed:false}
 }
 return {packet,clear,due}
}
