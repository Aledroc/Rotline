/** Fictional Rotline local appliance, not real electrical or clinical advice.
 * A physical reserve block powers one existing fridge and stock only.
 * The campaign fridge, generator and global base energy remain unchanged. */
import type {World} from '../sim.ts'
import {floorAt,change} from '../worldgen/scene.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {materialize} from '../interiors/supplies.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
import {freeHands} from '../survival/model.ts'
import {ageStock,roomTemp} from './climate.ts'
import {tickHour} from './catalog.ts'
import {addRoot,move,rootOf,touch,line,isItem} from './ledger.ts'
import {owned,ground,notify,refresh,rollDrops} from './actors.ts'
import type {Thing,Root} from './model.ts'

export type ColdPowerPublic={on:boolean,wh:number,watts:number}
export type ColdMount={root:string,at:number}
export const coldPowerRoot=(id:string)=>'cold-power/'+id
const closedWatts=48,openWatts=72,efficiency=.9
const rootsOf=(w:World,id:string)=>(w.store!.searched[id]??[]).map(k=>w.store!.roots[k]).filter((b):b is Root=>!!b&&b.kind==='fridge'&&b.object===id&&!b.unavailable)
export function ordinaryFridge(w:World,f:Interior,v:Fixture){
 const state=w.geo?.changes[v.id]
 // Already generated pharmacy refrigerators use the same physical fridge
 // roots. A keyed medical cabinet must first be opened by its existing
 // game lock workflow; installing power cannot materialize locked stock.
 return (v.kind==='cold'||v.kind==='pharmacy'&&(!v.key||state?.unlocked===true))&&!v.binding&&f.id!==w.sites[0].plan&&!state?.broken
}
function installed(w:World,id:string){
 const s=w.store,mount=s?.refrigerators?.[id],root=mount?s!.roots[mount.root]:undefined
 const block=root?.contents.length===1?s!.items[root.contents[0]]:undefined
 if(!mount||!root||root.kind!=='installed'||root.object!==id||root.id!==coldPowerRoot(id)||
  block?.definitionId!=='power_05'||block.parent!==root.id)return
 return {s:s!,mount,root,block}
}
function effective(w:World,id:string,block:Thing){return !!block.active&&block.charge>0&&block.durability>0&&!w.geo?.changes[id]?.broken}
function watts(w:World,id:string){return rootsOf(w,id).some(b=>b.open)?openWatts:closedWatts}
export function localColdRunning(w:World,id?:string){
 if(!id)return false
 const device=installed(w,id)
 return !!device&&effective(w,id,device.block)
}
function projection(w:World,id:string,block:Thing):ColdPowerPublic{
 const on=effective(w,id,block)
 return {on,wh:Math.ceil(block.charge),watts:on?watts(w,id):0}
}
function publish(w:World,id:string,block:Thing,action=false){
 const data=projection(w,id,block),old=w.geo!.changes[id]?.coldPower
 if(action||!old||old.on!==data.on)change(w,id,{coldPower:data})
 else if(old.wh!==data.wh||old.watts!==data.watts)w.geo!.changes[id].coldPower=data
}
/** Exactly one charge drain for the entire fridge, not one per section/item
 * or online player. Age stock through separate on/off integer tick windows,
 * including when no player observes this room or when sleeping advances time. */
export function advanceLocalFridge(w:World,id:string,to=w.t){
 const device=installed(w,id),handled:string[]=[]
 if(!device)return handled
 const {s,mount,root,block}=device,from=Math.min(to,Math.max(0,mount.at))
 const dt=Math.max(0,to-from),on=effective(w,id,block),rate=watts(w,id)/(tickHour*efficiency)
 // No fractional aged tick, and never round a final fraction of energy up
 // into another full cold tick.
 const powered=on?Math.min(dt,Math.floor(block.charge/rate+1e-9)):0
 for(const b of rootsOf(w,id)){
  if((b.lastCold??0)<from)ageStock(w,b,from,roomTemp(w),false)
  if(powered)ageStock(w,b,from+powered,roomTemp(w),true)
  ageStock(w,b,to,roomTemp(w),false)
  // The final zero-length unpowered interval preserves residual coolness;
  // a powered next tick starts with a full two-game-hour buffer.
  handled.push(b.id)
 }
 mount.at=to
 if(on&&dt)block.charge=Math.max(0,block.charge-dt*rate)
 if(block.active&&(!effective(w,id,block)||block.charge<1e-8)){block.active=false;if(block.charge<1e-8)block.charge=0;touch(s,block);publish(w,id,block,true)}
 else publish(w,id,block)
 // If a future environment event destroys the fixture, the mounted
 // physical power block must not be stranded in a hidden container.
 if(w.geo?.changes[id]?.broken&&root.where){
  block.active=false
  if(!move(s,block,ground(s,root.where,'Снятый резервный блок')).code){
   delete s.refrigerators![id];delete s.roots[root.id]
   change(w,id,{coldPower:undefined});rollDrops(w)
  }
 }
 return handled
}
export function advanceLocalFridges(w:World,to=w.t){
 const result=new Set<string>()
 for(const id of Object.keys(w.store?.refrigerators??{}))for(const root of advanceLocalFridge(w,id,to))result.add(root)
 return result
}
function reachable(w:World,id:string,fixture:string){
 const p=w.players[id],f=p&&floorAt(w,p)
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||!f)return
 const v=nearbyFixtures(w,p).find(v=>v.id===fixture)
 return v&&ordinaryFridge(w,f,v)?{p,f,v}:undefined
}
export function mountColdPower(w:World,id:string,fixture:string){
 const here=reachable(w,id,fixture),s=w.store
 if(!here||!s||installed(w,fixture))return 'Холодильник недоступен или блок уже установлен'
 const block=owned(s,id,'power_05').find(v=>v.durability>0&&v.charge>0&&!line(s,v).some(x=>isItem(x)&&x.sealed)&&s.equipment.power_05!==v.id)
 if(!block||rootOf(s,block).owner!==id)return 'Нужен заряженный резервный блок'
 if(!freeHands(here.p)&&rootOf(s,block).kind!=='hands')return 'NEED_HANDS'
 const key=coldPowerRoot(fixture)
 if(s.roots[key])return 'BUSY'
 // Materialize using original deterministic fixture stock, without opening
 // any section or reversing the unpowered period before today's mount.
 for(const r of materialize(w,here.f,here.v))ageStock(w,r,w.t,roomTemp(w),false)
 const root=addRoot(s,key,'installed','Питание холодильника',{object:fixture,where:here.v.stand,capacityMl:12000,lengthMm:1000,maxLoadG:15000})
 const result=move(s,block,root)
 if(result.code){delete s.roots[key];return result.code}
 block.active=false;touch(s,block)
 ;(s.refrigerators??={})[fixture]={root:root.id,at:w.t}
 publish(w,fixture,block,true);refresh(w,id);rollDrops(w)
 notify(w,id,'Блок установлен · холодильник выключен')
 return ''
}
export function switchColdPower(w:World,id:string,fixture:string,on:boolean){
 const here=reachable(w,id,fixture)
 if(!here||!freeHands(here.p))return 'NO_ACCESS'
 advanceLocalFridge(w,fixture)
 const d=installed(w,fixture)
 if(!d||!!d.block.active===on)return 'NO_ACCESS'
 if(on&&(d.block.charge<=0||d.block.durability<=0))return 'Блок разряжен или неисправен'
 d.block.active=on;touch(d.s,d.block);publish(w,fixture,d.block,true)
 notify(w,id,(on?'Холодильник включён':'Холодильник выключен')+' · '+Math.ceil(d.block.charge)+' Вт·ч')
 return ''
}
export function removeColdPower(w:World,id:string,fixture:string){
 const here=reachable(w,id,fixture)
 if(!here||!freeHands(here.p))return 'NO_ACCESS'
 advanceLocalFridge(w,fixture)
 const d=installed(w,fixture)
 if(!d||d.block.active)return 'Сначала выключите холодильник'
 const target=ground(d.s,here.v.stand,'Резервный блок холодильника')
 const result=move(d.s,d.block,target)
 if(result.code)return result.code
 delete d.s.refrigerators![fixture];delete d.s.roots[d.root.id]
 change(w,fixture,{coldPower:undefined});refresh(w,id);rollDrops(w)
 notify(w,id,'Снят тот же резервный блок · на земле')
 return ''
}
