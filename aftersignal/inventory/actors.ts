import {crateLook,resetCrateProjection,rememberCrateProjection} from './crate-carry.ts'
import {solarLook} from './solar-panel.ts'
import {roadGloveVehicle,physicalRoadKey} from './road-lock.ts'
import {roadCargoVehicle} from './road-cargo.ts'
import {isBedBase} from './bedding-shape.ts'
import {freeHands} from '../survival/model.ts'
import {capacityOf} from '../characters/growth.ts'
import type {World} from '../sim.ts'
import type {Ledger,Root,RootKind,Thing,GroundItem} from './model.ts'
import {definition,catalog,fuelTypes} from './catalog.ts'
import {addRoot,children,inside,issue,load,move,personalRoots,pickupHands,rootOf,fluid,consume,touch,item} from './ledger.ts'
import type {Position} from '../worldgen/scene.ts'
import {physicalVanKey} from './van-lock.ts'
import {reason} from './reasons.ts'

export type Hero=World['players'][string]
export const personal=(s:Ledger,id:string,kind:RootKind)=>s.roots['p/'+id+'/'+kind]
export const pockets=(s:Ledger,id:string)=>personalRoots(s,id).filter(b=>b.kind!=='loaded')
export function owned(s:Ledger,id:string,d?:string,roots?:readonly Root[]){
 return (roots?roots.filter(b=>b.kind!=='loaded'):pockets(s,id)).flatMap(b=>inside(s,b)).filter(v=>!d||d===v.definitionId)
}
export const carrying=(s:Ledger,id:string,d:string)=>owned(s,id,d)[0]
export const limit=(p:Hero)=>Math.floor(p.carry.comfortG*1.6)
export const bodySlot=(s:Ledger,id:string,key:string)=>children(s,personal(s,id,'body')).find(v=>v.slot===key)
export const onFoot=(p:Position)=>({x:p.x,y:p.y,level:p.level??0,...(p.track?{track:p.track}:{})})
export function notify(w:World,id:string,text:string,seconds=4){
 w.players[id].notice={text:reason(text),until:w.t+seconds*20}
}
export function ground(s:Ledger,p:Position,label='На земле'){
 const where=onFoot(p)
 const found=Object.values(s.roots).find(b=>b.kind==='ground'&&b.label===label&&b.where?.level===where.level&&
  b.where.track?.deck===where.track?.deck&&Math.hypot(b.where.x-where.x,b.where.y-where.y)<.22)
 return found??addRoot(s,'g/'+(++s.serial).toString(36),'ground',label,{where})
}
export function rollDrops(w:World){
 const s=w.store!;resetCrateProjection(w)
 w.drops=Object.values(s.roots).filter(r=>r.kind==='ground'&&r.where&&r.contents.length).map(b=>{
  const rows=children(s,b),v=rows.find(x=>x.definitionId==='carry_12')??s.items[b.contents[0]]
  const crate=crateLook(w,b,v),camp=s.baseClaims?.[v.id]?.camp,drop:GroundItem={...b.where!,id:b.id,definitionId:v.definitionId,count:b.contents.length,...(crate?{crate}:{}),...(camp?{camp:camp.bounds}:{}),...(v.meal?{meal:v.meal}:{}),...(v.storage?{storage:{...v.storage,filled:!!v.contents.length}}:{}),...(b.tentYaw!==undefined?{tentYaw:b.tentYaw}:{}),...(b.bedYaw!==undefined&&isBedBase(v.definitionId)?{bedding:{kind:v.definitionId,yaw:b.bedYaw,blanket:rows.some(x=>x.definitionId==='camp_14'),pillow:rows.some(x=>x.definitionId==='home_02')}}:{}),...(b.solar?{solar:solarLook(w,b,v)}:{}),...(b.rain?{rain:Math.ceil((v.fluid?.ml??0)/definition(v.definitionId).liquidMl*10),...(b.rain.yaw!==undefined?{rainYaw:b.rain.yaw,rainClog:Math.round((v.rainFrame?.dirt??0)/10)}:{})}:{}),...(v.definitionId==='carry_12'?{cart:true}:{})};rememberCrateProjection(w,drop);return drop
 })
}
const tracked=['auto_01','power_05','clinic_05','clinic_06','clinic_12','drink_01','pantry_07','med_01','tools_04']
export function recoverable(w:World){
 const s=w.store!,lost:World['lost']={}
 const index=(v:Thing,pos:Position,seen=false)=>{
  if(!seen&&!v.leftByGroup)return
  const d=v.definitionId
  if(tracked.includes(d)&&!lost[d]&&(d!=='drink_01'||v.fluid?.type===d&&v.fluid.ml===500&&v.fluid.quality>=80))
   lost[d]=onFoot(pos)
  for(const child of children(s,v))index(child,pos,true)
 }
 for(const b of Object.values(s.roots)){
  if(b.unavailable||b.owner||b.kind!=='ground'&&(!b.opened||!['fridge','furniture','vehicle'].includes(b.kind)))continue
  const at=b.kind==='vehicle'?(b.id==='van/trunk'||b.id==='van/glove'?w.sites[1]:(roadCargoVehicle(w,b.id)??roadGloveVehicle(w,b.id))):b.where
  if(at)for(const v of children(s,b))index(v,at,b.kind==='ground'&&b.label==='На земле')
 }
 w.lost=lost
}
function counts(s:Ledger,roots:Root[],old:Record<string,number>){
 const result:Record<string,number>={}
 for(const key of Object.keys(old))result[key]=0
 const access:string[]=[]
 for(const root of roots)for(const v of inside(s,root)){
  // The original route needs a full 500 ml unit. Partly filled bottles remain in the physical inventory.
  const k=v.definitionId
  if(k==='drink_01'&&(!v.fluid||v.fluid.type!==k||v.fluid.ml<500||v.fluid.quality<80))continue
  result[k]=(result[k]??0)+v.count
  if(v.keyOwner&&['pocket_01','pocket_03','pocket_04'].includes(k))access.push(v.keyOwner)
  if(k==='pocket_02'&&root.owner){if(physicalVanKey(s,root.owner,v))access.push('van');else if(physicalRoadKey(s,root.owner,v))access.push(v.keyOwner!)}
 }
 return {bag:result,accessKeys:access}
}
export function refresh(w:World,id:string){
 const s=w.store!,p=w.players[id],roots=pockets(s,id)
 const held=children(s,personal(s,id,'hands')),cart=bodySlot(s,id,'trailer')
 const support=s.roots['p/'+id+'/reloadhand'],mag=support?children(s,support)[0]:undefined
 const outfit=children(s,personal(s,id,'body'))
 p.clothing=Object.fromEntries(outfit.map(v=>[v.slot,v.definitionId]))
 const carry:Hero['carry']={massG:load(s,id)+(p.vital.crateGrip?.shareG??0),comfortG:capacityOf(p),
  hands:(p.vital.crateGrip?2:0)+held.reduce((n,v)=>n+pickupHands(v)-(mag&&v.id===p.gunId&&pickupHands(v)===2?1:0),cart?1:0)+Number(!!mag),packed:true}
 if(cart){carry.cart=true;carry.cartCondition=cart.durability}
 if(held[0]){carry.held=held[0].definitionId;if(carry.held==='home_05'&&held[0].contents.length)carry.heldCrateFilled=true}
 if(mag)carry.support=mag.definitionId
 if(p.gunId&&(!item(s,p.gunId)||rootOf(s,s.items[p.gunId]).owner!==id))delete p.gunId
 const heldGun=held.find(v=>definition(v.definitionId).tag==='ranged')
 if(heldGun&&!p.ammo&&!p.inserted&&!p.progress&&!p.reloading)p.gunId=heldGun.id
 if(p.torchId){
  const light=item(s,p.torchId)
  if(!light?.active||!light.charge||rootOf(s,light).owner!==id){
   if(light?.active){light.active=false;touch(s,light)}
   delete p.torchId;delete p.lightUntil;p.light=false
  }
 }
 Object.assign(p,counts(s,roots,p.bag),{carry})
 return p
}
export function updateCarry(w:World){
 const s=w.store!
 for(const id of Object.keys(w.players))if(personal(s,id,'body'))refresh(w,id)
 if(!s.equipment.sample){
  const sample=Object.values(s.items).find(v=>v.bound==='lamp/sample'||v.definitionId==='clinic_12'&&s.items[v.parent]?.bound==='lamp')
  if(sample){s.equipment.sample=sample.id;sample.bound='lamp/sample'}
 }
 for(const corpse of w.dead)if(corpse.root)Object.assign(corpse,counts(s,[s.roots[corpse.root]],corpse.bag))
 rollDrops(w);recoverable(w)
}
function targets(s:Ledger,id:string,v:Thing){
 const d=definition(v.definitionId),root=(k:RootKind)=>personal(s,id,k)
 const bags=children(s,root('body')).filter(x=>definition(x.definitionId).capacityMl&&x!==v)
 const cart=bags.find(x=>x.definitionId==='carry_12')
 const targets:(Root|Thing)[]=[]
 if(d.slot&&d.slot!=='grip')targets.push(root('body'))
 if(cart&&(d.massG>=1000||d.volumeMl>1000))targets.push(cart)
 if(d.id==='auto_01'||d.id==='power_05')return [...targets,root('hands')]
 targets.push(root('belt'),root('pocket'),...bags.filter(x=>x!==cart))
 if(d.tag==='melee'||d.tag==='ranged')targets.push(root('sling'))
 if(cart)targets.push(cart)
 targets.push(root('hands'))
 return targets
}
export function stow(s:Ledger,id:string,v:Thing,count:number,max:number,preview=false,actor?:Hero){
 let code='NO_VOLUME'
 for(const dest of targets(s,id,v)){
  if(dest.id===v.parent)continue
  if('kind' in dest&&dest.kind==='hands'&&actor&&pickupHands(v)>freeHands(actor))return {code:'NEED_HANDS'}
  const result=move(s,v,dest,count,{limit:max,preview})
  if(!result.code)return result
  if(['OVERLOAD','BAD_COUNT'].includes(result.code))return result
  if(result.code!=='NO_SLOT')code=result.code
 }
 return {code}
}
export function collect(w:World,id:string,source:Root,all=true){
 const s=w.store!,p=w.players[id],picked:string[]=[]
 if(source.unavailable||p.hp<=0)return picked
 for(const v of children(s,source)){
  const {code}=stow(s,id,v,v.count,limit(p),false,p)
  if(code){notify(w,id,code);break}
  picked.push(definition(v.definitionId).name)
  if(!all)break
 }
 refresh(w,id)
 if(source.kind==='ground'||source.opened){rollDrops(w);recoverable(w)}
 return picked
}
export function grant(w:World,id:string,d:string,n=1){
 const s=w.store!,p=w.players[id],here=ground(s,p),v=issue(s,here,d,n,w.t)
 const result=stow(s,id,v,n,limit(p),false,p)
 if(result.code){notify(w,id,'На земле · '+definition(d).name+' · '+reason(result.code));rollDrops(w);recoverable(w)}
 refresh(w,id)
 return v
}
export function remove(w:World,id:string,d:string,n=1){
 const s=w.store!,p=w.players[id]
 if(!(p.bag[d]>=n))return false
 const v=owned(s,id,d).find(v=>v.count>=n&&(d!=='drink_01'||v.fluid?.type===d&&v.fluid.ml===500&&v.fluid.quality>=80))
 if(!v||!consume(s,v,n))return false
 refresh(w,id)
 return true
}
export function wear(s:Ledger,v:Thing,amount:number){
 v.durability=Math.max(0,v.durability-amount);touch(s,v)
}
export function restoreBag(s:Ledger,to:Root,bag:Record<string,number>,keys:string[],t:number){
 const result:Thing[]=[]
 for(const [d,n] of Object.entries(bag)){
  if(!catalog.has(d)||n<0||!Number.isSafeInteger(n)||n>100000)throw Error('Повреждён запас '+d)
  const def=definition(d)
  for(let total=n;total;){
   const quantity=Math.min(total,def.stack)
   const v=issue(s,to,fuelTypes.includes(d)?d==='garage_08'?'garage_07':'camp_07':d,quantity,t)
   if(fuelTypes.includes(d))v.fluid=fluid(d,1000)
   if(d==='pocket_03'&&keys.length)v.keyOwner=keys.shift()
   if(d==='pocket_02')v.keyOwner='van'
   result.push(v)
   total-=quantity
  }
 }
 const box=result.find(v=>v.definitionId==='clinic_05')
 if(box){
  for(const v of result)if(['clinic_06','clinic_12'].includes(v.definitionId))move(s,v,box)
  box.sealed=true;box.bound='lamp'
 }
 return result
}
export function equip(w:World,id:string){
 const s=w.store!,p=w.players[id]
 p.carry??={comfortG:16000,hands:0,massG:0}
 p.accessKeys??=[]
 if(personal(s,id,'body'))return p
 const make=(k:RootKind,name:string,capacityMl:number,lengthMm:number)=>
  addRoot(s,'p/'+id+'/'+k,k,name,{capacityMl,lengthMm,owner:id})
 make('pocket','Карманы',3000,245)
 make('belt','Пояс',2000,310)
 make('body','Экипировка',250000,2000)
 make('hands','Руки',180000,2400)
 make('sling','Ремень для оружия',16000,1450)
 const loaded=make('loaded','В оружии',5000,950)
 if(p.inserted||p.hand>=0)issue(s,loaded,'ammo_08',1,w.t)
 const rounds=p.ammo+Math.max(0,p.hand)
 if(rounds>0)issue(s,loaded,'ammo_01',rounds,w.t)
 // Legacy overcapacity can only be emptied. It never grants new space.
 const legacy=make('overflow','Старый груз',1000000000,5000)
 restoreBag(s,legacy,p.bag,[...p.accessKeys],w.t)
 const rows=children(s,legacy).sort((a,b)=>Number(b.definitionId.startsWith('carry_'))-Number(a.definitionId.startsWith('carry_')))
 for(const v of rows)stow(s,id,v,v.count,1e9)
 return refresh(w,id)
}
export function reservedWeapon(w:World,id:string,v:Thing){
 const p=w.players[id],s=w.store!
 if(!p.reloading&&!p.progress&&!p.inserted&&!p.ammo&&!p.singleLoad&&!p.longReload&&!p.magPrep&&p.hand<0)return false
 return [v,...inside(s,v)].some(x=>x.id===p.gunId||!p.gunId&&x.definitionId==='ranged_01'||
  (p.reloading||p.progress>0||p.singleLoad||p.longReload||p.magPrep)&&x.definitionId.startsWith('ammo_'))
}
export function handover(w:World,from:string,to:string,d:string,preview=false,instance?:string){
 const s=w.store!,p=w.players[to]
 const v=instance?item(s,instance):carrying(s,from,d)
 if(!v||v.definitionId!==d||rootOf(s,v).owner!==from||v.bound||v.keyOwner&&d==='pocket_03')return false
 if(reservedWeapon(w,from,v)||v.contents.length&&inside(s,v).some(c=>c.bound))return false
 const result=stow(s,to,v,1,limit(p),preview,p)
 if(!result.code&&!preview){refresh(w,from);refresh(w,to)}
 return !result.code
}
