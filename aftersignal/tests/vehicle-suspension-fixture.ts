import assert from 'node:assert/strict'
import type {World} from '../sim.ts'
import {ground} from '../inventory/actors.ts'
import {move,issue} from '../inventory/ledger.ts'
/** Test fixture only: move the actual finite seeded cargo to ground, then
 * load genuine catalogue metal through the same physical capacity checks. */
export function loadCargo(w:World,key:string,id:string,target=.76){
 const s=w.store!,r=s.roots[key],floor=ground(s,w.players[id]);for(const k of r.contents.slice())assert.equal(move(s,s.items[k],floor).code,'')
 let left=Math.floor(r.maxLoadG*target/320),sample:string|undefined
 while(left>0){const n=Math.min(left,100),p=issue(s,floor,'salvage_11',n);assert.equal(move(s,p,r).code,'');sample=p.id;left-=n}
 return {root:r,sample:sample!,floor}
}
