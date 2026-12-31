import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {chooseWheel,flushWheelWear,initializeWheels,syncWheelCondition,wheelAt,wheelDef,wheelLabel} from '../worldgen/van-wheels.ts'
import {owned,wear,ground,refresh,rollDrops} from './actors.ts'
import {consume,move,rootOf,touch} from './ledger.ts'
import {practice} from '../characters/growth.ts'

/** Called only by the existing geographic garage reach/visibility/parking
 * guard. Commands still belong to the existing inventory authority. */
export function wheelService(w:World,id:string,v:Thing,option?:string){
 const s=w.store!,p=w.players[id]
 if(rootOf(s,v).owner!==id)return 'NO_ACCESS'
 if(v.durability<=0)return 'BROKEN'
 const patch=v.definitionId==='garage_06'
 if(!patch&&v.definitionId!==wheelDef(s))return 'Нужна шина '+s.van.tyre
 initializeWheels(s);flushWheelWear(s)
 const slot=chooseWheel(s,option)
 if(!slot)return 'STALE_CONTAINER'
 const current=wheelAt(s,slot);if(!current||v===current)return 'NO_TARGET'
 const tools=owned(s,id)
 const jack=tools.find(v=>v.definitionId==='garage_01'&&v.durability>0)
 const key=tools.find(v=>['garage_02','tools_04'].includes(v.definitionId)&&v.durability>0)
 if(!jack||!key)return 'Нужны домкрат и гаечный/баллонный ключ'
 if(patch){
  if(current.durability<=0)return 'Шина разрушена · нужна замена'
  const max=Math.min(85,current.maxDurability??100)
  if(current.durability>=max)return 'NO_NEED'
  // Consumed only on a committed repair; original mounted item is retained.
  if(!consume(s,v))return 'NO_STOCK'
  current.durability=Math.min(max,current.durability+20);touch(s,current)
 }else{
  const dest=s.roots['van/installed'],oldWhere=ground(s,p)
  // Check both physical moves before committing the synchronous swap.
  // Old tyre stays at the mechanic's feet, never enters another slot.
  const into=move(s,v,dest,1,{preview:true}).code,out=move(s,current,oldWhere,1,{preview:true}).code
  if(into||out)return into||out
  if(move(s,current,oldWhere).code)return 'NO_VOLUME'
  const result=move(s,v,dest)
  if(result.code){move(s,current,dest,1,{internal:true});return result.code}
  s.van.wheels![slot]=v.id
 }
 s.van.wheelGeneration![slot]++
 syncWheelCondition(s)
 wear(s,jack,.4);wear(s,key,.2)
 practice(w,id,{skill:'mechanics',op:'service',object:'van/wheel/'+slot,source:wheelLabel[slot]+' колесо',kind:'expert'})
 refresh(w,id);rollDrops(w)
 return ''
}
