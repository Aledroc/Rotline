/** Green Lamp fallback. A stationed fictional NPC and the one physical
 * communal inventory that supports the existing in-game clinic service.
 * These are game resource rules, not real medical procedures. */
import type {World} from '../sim.ts'
import {caseSpot,clear,dist,visible} from '../sim.ts'
import {change,floorAt,planAt,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {children,addRoot,consume,line,move,touch} from '../inventory/ledger.ts'
import {owned,notify,refresh} from '../inventory/actors.ts'
import type {Thing} from '../inventory/model.ts'
import {freeHands} from '../survival/model.ts'
export const clinicKey='community/green-lamp',clinicStock='community/green-lamp/stock',clinicCap=4
export type Supply='water'|'dressing'
export const supplyKey=(kind:Supply)=>clinicKey+'/'+kind
const def:Record<Supply,string>={water:'drink_01',dressing:'med_01'}
const name:Record<Supply,string>={water:'бутылка чистой воды',dressing:'бинт'}
export type ClinicEvent={where:Position,cot:string,yaw:number,knownAt:number,openedAt?:number,
 water:number,dressing:number,served:number,field?:boolean,history:{at:number,text:string}[]}
export type ClinicWorld=Pick<World,'campaign'|'geo'>
const ready=(x:ClinicEvent)=>x.water>0&&x.dressing>0
export const clinicReady=(w:ClinicWorld)=>{
 const c=w.campaign.clinic
 return !!c&&c.openedAt!==undefined&&ready(c)&&!w.geo?.changes[c.cot]?.broken
}
export function clinicNeed(w:ClinicWorld){
 const c=w.campaign.clinic
 if(!c)return ''
 if(w.geo?.changes[c.cot]?.broken)return 'Койка разрушена'
 if(!ready(c))return 'Вода '+c.water+'/'+clinicCap+' · бинты '+c.dressing+'/'+clinicCap
 return c.openedAt===undefined?'Открыть перевязочную':'Перевязочная работает'
}
export function clinicSpeech(w:ClinicWorld){
 const c=w.campaign.clinic
 if(!c)return ''
 if(w.geo?.changes[c.cot]?.broken)return 'Лампа: здесь больше нельзя принимать людей.'
 if(c.openedAt===undefined)return ready(c)?'Лампа: запасы есть. Можно открыть приём.':'Лампа: партию в кейсе потеряли. Нужны вода и перевязочный материал.'
 if(!ready(c))return 'Лампа: запас исчерпан. Принесите ещё, приём приостановлен.'
 return (c.field?'Лампа: принимаю у аптечного шкафа. Запас ':'Лампа: принимаю здесь. Запас ')+Math.min(c.water,c.dressing)+' посещ. · принятых '+c.served+'.'
}
export function clinicReach(w:World,p:Position){
 const c=w.campaign.clinic
 return !!c&&!p.track&&!w.geo?.changes[c.cot]?.broken&&dist(p,c.where)<=1.4&&visible(w,p,c.where,false)
}
export function nearClinic(w:World,id:string){
 const p=w.players[id]
 return !!p?.online&&clinicReach(w,p)
}
function adjacentSpace(w:World,from:Position,owner:string){
 const scene=sceneOf(w)!
 for(const r of [1.1,1.3,.85])for(let i=0;i<8;i++){
  const yaw=i*Math.PI/4,q={x:from.x+Math.cos(yaw)*r,y:from.y+Math.sin(yaw)*r,level:from.level??0}
  if(planAt(scene,q)?.id!==owner||!clear(w,q)||!traversable(scene,w,from,q,'walk')||!visible(w,from,q,false))continue
  return {where:q,yaw:yaw+Math.PI}
 }
}
function locate(w:World,fieldAllowed=false){
 const scene=sceneOf(w),at={...caseSpot(w),level:0},floor=floorAt(w,at)
 if(!scene||!floor)return
 for(const bed of floor.fixtures)if(bed.kind==='cot'&&!bed.binding&&!w.geo!.changes[bed.id]?.broken){
  const pos=adjacentSpace(w,bed.stand,bed.owner)
  if(pos)return {...pos,cot:bed.id,field:false}
 }
 // Losing every cot must not create free supplies or strand the campaign.
 // A real accessible pharmacy approach can become a limited receiving post.
 const plan=planAt(scene,at)
 const pos=fieldAllowed&&plan&&clear(w,at)?adjacentSpace(w,at,plan.id):undefined
 if(pos)return {...pos,cot:'',field:true}
}
const checked=new WeakSet<World>(),unavailable=new WeakSet<World>()
function usable(v:Thing,kind:Supply){
 return v.definitionId===def[kind]&&v.count>0&&!v.bound&&v.durability>0&&
  (kind==='dressing'||v.fluid?.type==='drink_01'&&v.fluid.ml===500&&v.fluid.quality>=80)
}
function count(w:World,kind:Supply){
 const s=w.store!,root=s.roots[clinicStock]
 return root?children(s,root).filter(v=>usable(v,kind)).reduce((n,v)=>n+v.count,0):0
}
function note(w:World,text:string){
 const c=w.campaign.clinic!
 c.history.push({at:w.t,text});if(c.history.length>5)c.history.shift()
}
function revision(w:World,kinds:Supply[]=[]){
 // Native E action revisions, independent water & dressing submissions.
 change(w,clinicKey,{})
 for(const k of kinds)change(w,supplyKey(k),{})
}
function stock(w:World){
 const s=w.store!
 return s.roots[clinicStock]??addRoot(s,clinicStock,'shipment','Запас перевязочной Лампы',{where:w.campaign.clinic!.where})
}
function sync(w:World){
 const c=w.campaign.clinic!
 c.water=count(w,'water');c.dressing=count(w,'dressing')
}
/** After the saved signal and loss of the cold shipment, keep the already
 * completed legacy path. New episodes attach to an actual usable cot once;
 * if geometry has no such role, keep the previous fallback available. No NPC
 * scans, pathfinding or stock scans are performed every game tick. */
export function advanceClinic(w:World){
 if(!w.sent||!w.spoiled||!w.geo?.interiors||!w.store)return
 const c=w.campaign.clinic
 if(c){
  if(!checked.has(w)){
   checked.add(w)
   const b=stock(w),water=c.water,dressing=c.dressing
   sync(w)
   if(water!==c.water||dressing!==c.dressing){touch(w.store,b);revision(w,['water','dressing'])}
  }
  // Existing real cot lost: one checked relocation within this same clinic,
  // carrying its actual unopened/remaining communal supplies.
  if(w.geo.changes[c.cot]?.broken&&!unavailable.has(w)){
   const at=locate(w,true)
   if(at){Object.assign(c,at);const b=stock(w);b.where=at.where;touch(w.store,b);note(w,at.field?'Койки потеряны · временная приёмная у аптечного шкафа':'Приём перенесён к другой койке');revision(w,['water','dressing'])}
   else unavailable.add(w)
  }
  return
 }
 if(w.campaign.won||w.campaign.aid||unavailable.has(w))return
 const at=locate(w)
 if(!at){unavailable.add(w);return}
 w.campaign.clinic={...at,knownAt:w.t,water:0,dressing:0,served:0,history:[]}
 const b=stock(w);touch(w.store,b);checked.add(w)
 note(w,'Кейс потерян · Лампа осталась в больнице');revision(w,['water','dressing'])
}
export function donateClinic(w:World,id:string,kind:Supply){
 const c=w.campaign.clinic,p=w.players[id],s=w.store
 if(!c||!s||!nearClinic(w,id)||p.hp<=0||!freeHands(p))return 'NO_ACCESS'
 if(count(w,kind)>=clinicCap)return 'Запас уже полон'
 const v=owned(s,id,def[kind]).find(x=>usable(x,kind)&&!line(s,x).some(t=>'sealed' in t&&t.sealed))
 if(!v)return 'Нужна '+name[kind]
 const r=move(s,v,stock(w),1)
 if(r.code)return r.code
 sync(w);revision(w,[kind]);refresh(w,id)
 note(w,p.profile.call+' передал(а): '+name[kind])
 notify(w,id,'Лампа · принято: '+name[kind])
 return ''
}
export function openClinic(w:World,id:string){
 const c=w.campaign.clinic,p=w.players[id]
 if(!c||!w.store||c.openedAt!==undefined||!nearClinic(w,id)||p.hp<=0)return 'NO_ACCESS'
 sync(w)
 if(!ready(c))return 'Нужна вода и бинты'
 c.openedAt=w.t;w.campaign.aid=true
 touch(w.store,stock(w));revision(w)
 note(w,'Перевязочная открыта');notify(w,id,'Служба помощи восстановлена')
 return ''
}
/** Only the existing fictional clinic action consumes these exact physical
 * props. Existing legacy/non-spoiled treatment paths remain untouched.
 * No bonus items, arbitrary XP or automatic healing. */
export function consumeClinicVisit(w:World,id:string){
 const c=w.campaign.clinic,s=w.store
 if(!c||!s)return 'NO_ACCESS'
 if(!clinicReady(w)||!nearClinic(w,id))return 'Перевязочная недоступна'
 const b=stock(w),water=children(s,b).find(v=>usable(v,'water')),dressing=children(s,b).find(v=>usable(v,'dressing'))
 if(!water||!dressing)return 'Запас перевязочной исчерпан'
 if(!consume(s,water,1)||!consume(s,dressing,1))throw Error('Несогласованный запас перевязочной')
 c.served++;sync(w);revision(w,['water','dressing']);note(w,'Принят посетитель · '+w.players[id].profile.call)
 return ''
}
