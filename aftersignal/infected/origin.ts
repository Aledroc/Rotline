import type {Mob,World} from '../sim.ts'
import {identifyMob} from '../characters/defence.ts'
import {onFoot} from '../inventory/actors.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {floorOf} from '../interiors/layout.ts'
import {sceneOf} from '../worldgen/scene.ts'
import {stream} from '../worldgen/spatial.ts'
import {chooseForm} from './forms.ts'
import {recordCorpse} from './corpses.ts'

export type Origin='technician'|'officer'|'patient'|'medical'|'visitor'|'resident'|'shopper'
/** GDD §09: only a newly materialized police-origin body uses this one
 * existing seeded draw. Former materialized roles and their actual stock
 * remain authoritative forever; no migration or reroll. */
export const policeOrigin=(roll:number):Origin=>roll<.65?'officer':roll<.85?'visitor':'technician'

/** Called once for the initial population of a new district. Existing saves
 * retain their existing inhabitants and do not receive a second stock. */
export function populate(w:World,m:Mob,place:number|'resident'|'shopper'){
 const s=w.store!,id=identifyMob(w,m)
 const random=stream(s.seed,'infected',id)
 const role:Origin=place==='resident'?'resident':place==='shopper'?'shopper':place===2?'technician':place===3?policeOrigin(random()):
  random()<.6?'patient':random()<.5?'medical':'visitor'
 const root=addRoot(s,'infected/'+id,'remains','Вещи заражённого',{
  where:onFoot(m),unavailable:true
 })
 m.origin=role;m.lootRoot=root.id;m.form=chooseForm(s.seed,id)
 issue(s,root,role==='technician'?'wear_09':role==='medical'?'wear_10':'wear_02',1,w.t)
 if(random()<.8){
  const roll=random()
  const item=roll<.5?'pocket_07':roll<.65?'pantry_07':roll<.9?
   role==='technician'?['tools_02','power_06','tools_06'][Math.floor(random()*3)]:
   role==='officer'?['signal_02','melee_03'][Math.floor(random()*2)]:'tools_02':'pocket_09'
  issue(s,root,item,1,w.t)
 }
 if(random()<.35)issue(s,root,'pocket_06',1,w.t)
 if(random()<.12){const bag=issue(s,root,'carry_03',1,w.t);issue(s,bag,'paper_14',1,w.t)}
 if(role==='officer'&&random()<.15){
  const scene=sceneOf(w)!,station=scene.plans.get(w.sites[3].plan!)
  const key=floorOf(scene,station)?.walls.find(e=>e.key?.endsWith('/shift'))?.key
  if(key)issue(s,root,'pocket_03',1,w.t).keyOwner=key
 }
}
export function followStock(w:World,m:Mob){
 const root=m.lootRoot&&w.store?.roots[m.lootRoot]
 if(root)root.where=onFoot(m)
}
export function releaseStock(w:World,m:Mob){
 const root=m.lootRoot&&w.store?.roots[m.lootRoot]
 if(!root||root.infectedCorpse)return
 root.where=onFoot(m);root.unavailable=false
 recordCorpse(w.store!,root,m,w.t)
 touch(w.store!,root)
}

