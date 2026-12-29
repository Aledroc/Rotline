import {fieldInsights} from '../characters/expertise.ts'
import {dist,visible,type World} from '../sim.ts'

/** One shared frame, then per-client visibility, acknowledgments and private ledgers. */
export function commonFrame(w:World){
 const {store,drops,players,offers,traces,insights,...state}=w
 const roster=Object.fromEntries(Object.entries(players).map(([k,p])=>{
  const {packing,notes,pinned,knowledge,gunId,book,skills,...hero}=p
  return [k,packing?{...hero,packing:{label:packing.label,start:packing.start,until:packing.until}}:hero]
 }))
 const trades=offers.map(({instance,itemRev,...proposal})=>proposal)
 return JSON.stringify({...state,players:roster,offers:trades}).slice(0,-1)
}
export function worldFrame(w:World,id:string,base=commonFrame(w),ack?:number){
 const actor=w.players[id]
 const drops=w.drops.filter(b=>dist(actor,b)<=45&&visible(w,actor,b))
 return base+',"insights":'+JSON.stringify(fieldInsights(w,id))+',"drops":'+JSON.stringify(drops)+(ack===undefined?'':',"inputAck":'+ack)+'}'
}
