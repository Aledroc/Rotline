/** Original household game mechanic: one finite board lot powers an already
 * placed kitchen appliance for a bounded interval of the authoritative clock.
 * These are fictional gameplay quantities, not instructions for real stoves. */
import type {World} from '../sim.ts'
import {change,floorAt,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
import {zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {freeHands,awake} from '../survival/model.ts'
import {owned,notify,refresh,rollDrops,wear} from './actors.ts'
import {children,consume,item,line,rootOf,isItem} from './ledger.ts'
import {tickHour} from './catalog.ts'
import type {Thing} from './model.ts'

export const stoveDuration=2*tickHour
export function kitchenStove(f:Interior,v:Fixture){
 // Existing counter identity, true footprint, stock and reach are retained.
 return v.kind==='table'&&!v.binding&&f.zones.some(z=>z.id===v.room&&z.kind==='kitchen')
}
export function stoveTicks(w:World,id:string){
 const state=w.geo?.changes[id]
 return !state?.broken&&Number.isSafeInteger(state?.stoveUntil)?Math.max(0,state!.stoveUntil!-w.t):0
}
/** One bounded scan of the occupant's actual floor, not the world's
 * fireplaces. No new tick loop, spots, cross-floor heat or double burn. */
export function stoveHeat(w:World,p:Position,cooking=false){
 const scene=sceneOf(w),f=scene&&floorAt(w,p)
 if(!scene||!f)return false
 const zone=zoneAt(f,p)
 if(zone.kind!=='kitchen')return false
 return f.fixtures.some(v=>v.room===zone.id&&stoveTicks(w,v.id)>0&&kitchenStove(f,v)&&distance(p,v.face)<=(cooking?1.4:2.8)&&
  (!cooking||(p.x-v.face.x)*(v.face.x-v.centre.x)+(p.y-v.face.y)*(v.face.y-v.centre.y)>=-.001)&&
  traversable(scene,w,p,v.face,cooking?'hand':'vision',v.id))
}
function atStove(w:World,id:string,fixture:string){
 const p=w.players[id],f=p&&floorAt(w,p)
 if(!p?.online||!awake(p)||inAnyVehicle(w,id)||!f)return
 const v=nearbyFixtures(w,p).find(v=>v.id===fixture&&kitchenStove(f,v)&&zoneAt(f,p).id===v.room)
 return v
}
export function stoveReason(w:World,id:string,fixture:string,light:boolean){
 const p=w.players[id]
 if(!atStove(w,id,fixture))return 'Подойдите к кухонной печи'
 if(freeHands(p)<(light?2:1)||p.carry.cart)return light?'Освободите обе руки':'Освободите руку'
 if(light&&stoveTicks(w,fixture))return 'Печь уже работает'
 if(!light&&!stoveTicks(w,fixture))return 'Печь уже погасла'
 if(light&&!p.bag.camp_11&&!p.bag.camp_12)return 'Нужны спички или зажигалка'
 return ''
}
type Reserved={id:string,rev:number,parent:string}
type StovePlan={board:Reserved,igniter:Reserved}
const reference=(v:Thing):Reserved=>({id:v.id,rev:v.rev,parent:v.parent})
const reservations=new WeakMap<object,StovePlan>()
function accessible(w:World,id:string,v:Thing,groundAllowed=false){
 const s=w.store!,p=w.players[id],root=rootOf(s,v)
 if(v.bound||v.keyOwner||v.contents.length||v.fluid||v.magRounds||v.ration||v.durability<=0||line(s,v).some(b=>isItem(b)&&b.sealed)||root.unavailable)return false
 if(root.owner===id)return !['overflow','loaded','installed'].includes(root.kind)
 const scene=sceneOf(w)
 return !!(groundAllowed&&scene&&!root.owner&&root.kind==='ground'&&root.where&&distance(root.where,p)<=1.4&&traversable(scene,w,p,root.where,'hand'))
}
export function reserveStove(w:World,id:string,fixture:string):StovePlan|string{
 const reason=stoveReason(w,id,fixture,true)
 if(reason)return reason
 const s=w.store!,p=w.players[id],scene=sceneOf(w)!
 const stock=owned(s,id).filter(v=>accessible(w,id,v))
 const igniter=stock.find(v=>v.definitionId==='camp_12')??stock.find(v=>v.definitionId==='camp_11')
 if(!igniter)return 'Достаньте средство розжига из личных вещей'
 // Boards retain original mass/length. They can be staged on the actual
 // reachable ground, like existing window work, never in a new pocket.
 const board=stock.find(v=>v.definitionId==='build_01')??Object.values(s.roots).filter(b=>b.kind==='ground'&&!b.owner&&!b.unavailable&&b.where&&distance(b.where,p)<=1.4&&traversable(scene,w,p,b.where,'hand'))
  .flatMap(b=>children(s,b)).find(v=>v.definitionId==='build_01'&&accessible(w,id,v,true))
 if(!board)return 'Положите одну доступную доску рядом на пол'
 return {board:reference(board),igniter:reference(igniter)}
}
export function bindStoveJob(job:object,plan:StovePlan){reservations.set(job,plan)}
export function finishStove(w:World,id:string,job:NonNullable<World['players'][string]['job']>){
 const plan=reservations.get(job),s=w.store!
 if(!plan)return 'Материалы изменились'
 const reason=stoveReason(w,id,job.subject,true)
 if(reason)return reason
 const proof=(part:Reserved,groundAllowed=false)=>{const v=item(s,part.id);return v&&v.rev===part.rev&&v.parent===part.parent&&accessible(w,id,v,groundAllowed)?v:undefined}
 const board=proof(plan.board,true),igniter=proof(plan.igniter)
 if(!board||board.definitionId!=='build_01'||!igniter||!['camp_11','camp_12'].includes(igniter.definitionId))return 'Материалы изменились · ничего не потрачено'
 // Single synchronous guarded transaction. Other simultaneous jobs on
 // this fixture lose by existing room revision; a second stove cannot
 // consume the same board or ignition item by ID/revision proof.
 if(!consume(s,board))throw Error('Stove fuel changed during transaction')
 if(igniter.definitionId==='camp_11'){if(!consume(s,igniter))throw Error('Stove igniter changed during transaction')}
 else wear(s,igniter,3)
 change(w,job.subject,{stoveUntil:w.t+stoveDuration})
 refresh(w,id);rollDrops(w);notify(w,id,'Печь работает · 2 игровых часа')
 return ''
}
export function extinguishStove(w:World,id:string,fixture:string){
 const reason=stoveReason(w,id,fixture,false)
 if(reason)return reason
 change(w,fixture,{stoveUntil:0})
 notify(w,id,'Печь погашена · остаток топлива израсходован')
 return ''
}
export function stoveStatus(w:World,id:string){
 const ticks=stoveTicks(w,id)
 return ticks?'Печь работает · осталось '+Math.ceil(ticks/tickHour*60)+' игровых мин.':'Печь холодная · нужна порция топлива'
}
