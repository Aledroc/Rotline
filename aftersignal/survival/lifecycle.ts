import {actorMarketHold,marketKey,removeMarketHold} from '../inventory/market-hold-state.ts'
import {leaveBicycle} from '../worldgen/bicycle-control.ts'
import {expireStretcher,revokeStretcherPermission} from './stretcher.ts'
import {roadStretcher} from '../worldgen/road-vehicle-state.ts'
import {validMemorialMark} from './memorial.ts'
import {releaseCrateGrip} from '../inventory/crate-carry.ts'
import {clearVehicleBelt} from '../worldgen/vehicle-belts.ts'
import {leaveRoad} from '../worldgen/road-control.ts'
import {inVan} from '../worldgen/van-seats.ts'
import {dropReloadHand} from '../inventory/long-reload.ts'
import {leaveVan} from '../worldgen/van-control.ts'
import {clear,dist,spawnHero,visible,type World,type Mob} from '../sim.ts'
import {interrupt,weapon} from '../reload.ts'
import {dropCargo} from '../campaign.ts'
import {hour,day} from '../characters/growth.ts'
import {skillKeys,skills,limited,type Profile} from '../characters/catalog.ts'
import {validateProfile} from '../characters/creation.ts'
import {identifyMob} from '../characters/defence.ts'
import {dress} from './trauma.ts'
import {equip,notify,onFoot,owned,refresh,updateCarry,type Hero} from '../inventory/actors.ts'
import {addRoot,children,issue,item,line,move,personalRoots,touch} from '../inventory/ledger.ts'
import {readyActor} from '../inventory/state.ts'
import {packMagazine} from '../inventory/magazine.ts'
import {magazineSpec} from '../inventory/magazine-spec.ts'
import {stopInventory} from '../inventory/commands.ts'
import {clamp,type Memorial,type Remains} from './model.ts'
import {planAt,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {emit} from '../sound/events.ts'

export function movable(b:Remains){return !b.down&&!b.converted&&!b.carrier&&!b.stretcher}
export function attach(w:World,b:Remains,where:Position){
 const pos=onFoot(where)
 Object.assign(b,{track:undefined},pos)
 w.store!.roots[b.root!].where=pos
}
export function releaseDrag(w:World,p:Hero){
 const record=w.dead.find(b=>b.root===p.vital.drag&&b.carrier)
 if(record){
  const root=w.store!.roots[record.root!]
  root.unavailable=false
  delete record.carrier
  touch(w.store!,root)
 }
 delete p.vital.drag
}
export function disconnect(w:World,id:string){
 const p=w.players[id];leaveBicycle(w,id,true);releaseCrateGrip(w,id);revokeStretcherPermission(w,id)
 if(inVan(w,id))leaveVan(w,id,true)
 leaveRoad(w,id,true)
 clearVehicleBelt(w,id)
 releaseDrag(w,p)
 if(p.vital.job)p.vital.revision++
 delete p.vital.job;delete p.vital.pressure;delete p.vital.restAt;delete p.clearJam;delete p.cycleWeapon;delete p.singleLoad;delete p.longReload;delete p.magPrep;delete p.swing
}
export function collapse(w:World,id:string){
 const p=readyActor(w,id),s=w.store!,state=p.vital
 if(state.down||state.deceased)return
 if(w.campaign.carrier===id)dropCargo(w,id)
 if(inVan(w,id))leaveVan(w,id,true)
 leaveRoad(w,id,true)
 if(p.packing)stopInventory(w,id)
 dropReloadHand(w,id)
 disconnect(w,id)
 if(p.reloading)interrupt(p)
 w.offers=w.offers.filter(o=>o.from!==id&&o.to!==id)
 const name='body/'+(++s.serial)
 const root=addRoot(s,name,'remains','Снаряжение · '+p.profile.call,{where:onFoot(p),unavailable:true})
 const kit=owned(s,id,'clinic_07').find(v=>v.durability>0&&p.pinned?.includes(v.id)&&!line(s,v).some(b=>'sealed' in b&&b.sealed))
 const {ammo,inserted,hand,chamber,progress,reloadMag,gunId,roundDef,magDef,pinned}=p
 const duration=state.falls?600:1200
 state.down={at:w.t,until:w.t+duration,root:name,loadout:{
  places:[],kit:kit?.id,pinned,clothing:{...p.clothing},gunId,roundDef,magDef,gun:{ammo,inserted,hand,chamber,progress,reloading:false,reloadMag}
 }}
 state.falls++
 // Lock one physical inventory at the fallen actor. Reattach original roots on rescue.
 for(const b of personalRoots(s,id))for(const v of children(s,b)){
  state.down.loadout.places.push([v.id,b.id])
  if(move(s,v,root,v.count,{internal:true}).code)throw Error('Не удалось закрепить снаряжение')
 }
 const body:Remains={...onFoot(p),root:name,down:id,bag:p.bag,accessKeys:p.accessKeys}
 w.dead.push(body)
 delete p.job;delete p.push;delete p.gunId;delete p.magDef;delete p.roundDef
 p.hp=0;p.wake=0;p.cool=0;p.light=false
 p.motion.pace=0
 Object.assign(p,weapon(),{bag:{},accessKeys:[],pinned:[]})
 refresh(w,id)
 emit(w,{...onFoot(p),type:'hurt',radius:8,t:w.t})
 w.settlement.changes++
}
export function revive(w:World,id:string,hp=20){
 const p=w.players[id],s=w.store!,state=p.vital,d=state.down
 if(!d||roadStretcher(w,id))return false
 const root=s.roots[d.root],bag=d.loadout
 if(!root?.unavailable)throw Error('Утрачена привязка снаряжения')
 for(const [key,source] of bag.places){
  const v=item(s,key)
  if(!v&&bag.kit===key)continue
  if(!v||v.parent!==root.id||!s.roots[source]||move(s,v,s.roots[source],v.count,{internal:true}).code)
   throw Error('Ошибка возврата '+key)
 }
 if(root.contents.length)throw Error('Лишнее содержимое у героя')
 delete s.roots[d.root]
 w.dead=w.dead.filter(x=>x.root!==d.root)
 delete state.down;delete state.deathReason;delete state.job
 state.saved=true
 Object.assign(p,bag.gun,{gunId:bag.gunId,roundDef:bag.roundDef,magDef:bag.magDef,pinned:bag.pinned?.filter(key=>!!s.items[key])})
 for(const z of p.body)if(z.loss)dress(z,w.t)
 p.hp=hp;p.energy=Math.max(15,p.energy)
 refresh(w,id)
 notify(w,id,'Стабилизирован · травмы сохранены')
 w.settlement.changes++
 return true
}
function convert(w:World,b:Remains){
 const m:Mob={...onFoot(b),hp:100,cool:24,remains:b.root}
 b.converted=identifyMob(w,m)
 w.mobs.push(m)
}
export function followTurned(w:World){
 for(const b of w.dead){
  if(!b.converted)continue
  const m=w.mobs.find(z=>z.uid===b.converted&&z.hp>0)
  if(m)attach(w,b,m)
  else{
   const root=w.store!.roots[b.root!]
   root.unavailable=false
   delete b.converted
   touch(w.store!,root)
  }
 }
}
export function expire(w:World,id:string,turn=false){
 const p=w.players[id],state=p.vital
 if(state.deceased)return
 collapse(w,id);revokeStretcherPermission(w,id)
 const s=w.store!,b=w.dead.find(v=>v.down===id)!,root=s.roots[b.root!]
 const held=actorMarketHold(s,id)
 if(held&&held[1].life===state.life&&removeMarketHold(s,held[0]))touch(s,s.roots[marketKey])
 const kit=state.down!.loadout
 if(kit.gunId&&s.items[kit.gunId]){
  const parts=kit.places.filter(([,source])=>source==='p/'+id+'/loaded').map(([key])=>s.items[key]).filter(Boolean)
  const mag=parts.find(v=>magazineSpec(v.definitionId)),spec=mag&&magazineSpec(mag.definitionId)
  if(mag&&spec)packMagazine(s,mag,parts.filter(v=>v.definitionId===spec.round),kit.gun.hand>=0?kit.gun.hand:kit.gun.inserted?kit.gun.ammo-Number(kit.gun.chamber):0)
 }
 const key=id+'/'+state.life
 const best=skillKeys.slice().sort((a,b)=>p.skills[b].level-p.skills[a].level||p.skills[b].xp-p.skills[a].xp).slice(0,2)
 const diary=issue(s,root,'paper_13',1,w.t)
 diary.bound='memory/'+key
 const record:Memorial={key,owner:id,name:p.profile.name,call:p.profile.call,at:w.t,last:onFoot(p),
  reason:turn?'Обращение':state.deathReason??'Тяжёлая травма',best,turn,diary:diary.id}
 w.settlement.records.push(record)
 w.settlement.knowledge=Array.from(new Set([...w.settlement.knowledge,...(p.knowledge??[])]))
 expireStretcher(w,id,b,turn)
 delete b.down;b.record=key
 delete state.down;delete state.job
 state.deceased=key
 root.label='Вещи · '+p.profile.call
 root.unavailable=turn||!!b.stretcher
 if(turn)convert(w,b)
 updateCarry(w)
 for(const q of Object.values(w.players))if(q!==p&&!q.vital.deceased)q.morale=clamp((q.morale??60)-8)
 w.settlement.changes++
}
export function endOfLife(w:World){
 for(const [id,p] of Object.entries(w.players)){
  const b=p.vital
  if(b.deceased)continue
  if(b.syndrome&&w.t>=b.syndrome.end){expire(w,id,true);continue}
  if(b.down){
   if(w.t>=b.down.until)expire(w,id,!!b.syndrome)
   else attach(w,w.dead.find(x=>x.down===id)!,p)
  }
 }
 followTurned(w)
}
function safePlace(w:World,p:Hero){
 const scene=sceneOf(w),home=w.sites[0]
 const allowed=(q:Position)=>clear(w,q)&&
  w.mobs.every(m=>m.hp<=0||dist(m,q)>=10||!visible(w,q,m))&&
  Object.values(w.players).every(a=>a.vital.deceased||dist(a,q)>.75)&&
  (w.store?.spots??[]).every(a=>a.kind!=='fire'||a.until<=w.t||dist(a,q)>1)
 for(const q of scene?.map.spawn??[onFoot(p)])if(allowed(q))return onFoot(q)
 for(const origin of [home,p])for(let r=1;r<=8;r++)for(let n=0;n<16;n++){
  const angle=n*Math.PI/8
  const q={x:origin.x+Math.sin(angle)*r,y:origin.y+Math.cos(angle)*r,level:0}
  if(allowed(q)&&visible(w,q,origin,false))return q
 }
 // No surviving teammate may be left to clear the entrance. Follow walkable approaches outwards.
 const outside=home.outside??{x:home.x,y:home.y-8,level:0}
 const queue=[outside],seen=new Set<string>()
 for(let i=0;i<queue.length&&i<6000;i++){
  const v=queue[i]
  for(const [x,y] of [[0,-1],[1,0],[0,1],[-1,0]]){
   const q={x:v.x+x,y:v.y+y,level:0}
   const key=q.x+'/'+q.y
   if(seen.has(key)||!clear(w,q)||scene&&planAt(scene,q))continue
   if(scene?!traversable(scene,w,v,q):!visible(w,v,q,false))continue
   if(allowed(q))return q
   queue.push(q);seen.add(key)
  }
 }
}
export function successor(w:World,id:string,record:string,draft:Profile){
 const p=w.players[id],s=w.store!
 if(!p?.online||!record||p.vital.deceased!==record||validateProfile(draft,limited(w.region)))return false
 const next=spawnHero(w,draft.role,0,draft)
 const pos=safePlace(w,next)
 if(!pos){notify(w,id,'База окружена. Освободите место для возвращения.');return false}
 Object.assign(next,pos)
 next.vital.life=p.vital.life+1
 next.vital.neighbour=p.vital.neighbour
 next.knowledge=[...w.settlement.knowledge]
 for(const b of personalRoots(s,id)){
  if(b.contents.length)throw Error('Лишнее имущество до возвращения')
  delete s.roots[b.id]
 }
 // Preserve the live reference held by the socket, never state from the previous body.
 for(const k of Object.keys(p))Reflect.deleteProperty(p,k)
 Object.assign(p,next)
 equip(w,id)
 w.settlement.changes++
 return true
}
export function readDiary(w:World,id:string,diary:string){
 const p=w.players[id],record=w.settlement.records.find(v=>v.diary===diary)
 if(!record)return
 if(record.read)return 'Дневник уже изучен'
 record.read=id+'/'+p.vital.life
 p.book.mentored=Array.from(new Set([...(p.book.mentored??[]),...record.best]))
 p.book.revision++
 return 'Дневник · '+record.call+' · +20% до уровня 3 · '+record.best.map(k=>skills[k][0]).join(', ')
}
export function validateLives(w:World){
 const s=w.store!,seen=new Set<string>()
 for(const [id,p] of Object.entries(w.players)){
  const v=p.vital,d=v.down
  const valid=(n:number)=>Number.isFinite(n)&&n>=0&&n<=100
  if(!Number.isSafeInteger(v.life)||v.life<1||!valid(p.hp)||!valid(v.cold)||!valid(v.wet)||!valid(v.heat??0)||
   p.body.length!==12||p.body.some(z=>!valid(z.trauma)||!valid(z.pain)||!valid(z.function)||!valid(z.loss))||
   v.deceased&&!w.settlement.records.some(m=>m.key===v.deceased&&m.owner===id))throw Error('Повреждены сведения о здоровье')
  if(v.deceased&&p.hp||!Number.isSafeInteger(v.revision)||v.revision<0||
   ![p.water,p.food,p.energy,p.alertness,p.panic??0,p.morale??60,p.cleanliness??0].every(valid)||
   !Array.isArray(v.exposures)||v.exposures.some(e=>!Number.isFinite(e.roll)||e.roll<0||e.roll>=1||
     ![0,.02,.35,1].includes(e.chance)||e.affected!==(e.roll<e.chance)||!p.body[e.zone]))throw Error('Повреждены сведения о состоянии')
  if(v.hotMeal!==undefined&&(!Number.isSafeInteger(v.hotMeal)||v.hotMeal<0||v.hotMeal>w.t||v.meal!==v.hotMeal))throw Error('Повреждён учёт горячей еды')
  if(v.waterSampleTicks!==undefined&&(!Number.isSafeInteger(v.waterSampleTicks)||v.waterSampleTicks<0||v.waterSampleTicks>=hour||!Number.isFinite(v.waterCost)||v.waterCost<0))throw Error('Повреждён учёт активного расхода воды')
  const illness=v.syndrome
  if(illness&&(!p.body[illness.zone]||!Number.isSafeInteger(illness.at)||illness.symptoms!==illness.at+4*hour||
   !Number.isSafeInteger(illness.end)||illness.end<illness.at+day||illness.end>illness.at+2*day))
   throw Error('Неверные сроки синдрома')
  if(!d)continue
  if(!Number.isSafeInteger(d.at)||d.at>w.t||![600,1200].includes(d.until-d.at)||d.until<=w.t)
   throw Error('Неверный срок спасения')
  const r=s.roots[d.root]
  if(p.hp||v.deceased||!r?.unavailable||!w.dead.some(b=>b.root===r.id&&b.down===id)||
    r.contents.length!==d.loadout.places.length||new Set(d.loadout.places.map(([k])=>k)).size!==r.contents.length||
    d.loadout.places.some(([k,b])=>!r.contents.includes(k)||s.roots[b]?.owner!==id))throw Error('Повреждено снаряжение пострадавшего')
 }
 for(const b of w.dead){
  if(!b.root||!s.roots[b.root]||seen.has(b.root)||
     !!s.roots[b.root].unavailable!==!!(b.down||b.carrier||b.converted||b.stretcher)||
     b.carrier&&w.players[b.carrier]?.vital.drag!==b.root||b.down&&w.players[b.down]?.vital.down?.root!==b.root||
     b.converted&&!w.mobs.some(z=>z.uid===b.converted&&z.remains===b.root))
   throw Error('Неверная привязка тела')
  seen.add(b.root)
 }
 for(const record of w.settlement.records){
  if(!validMemorialMark(record,w.t))throw Error('Повреждена памятная отметка')
  const v=s.items[record.diary]
  if(v&&v.bound!=='memory/'+record.key)throw Error('Повреждён дневник')
 }
}
