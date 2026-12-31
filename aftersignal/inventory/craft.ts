import type {World} from '../sim.ts'
import {repaired} from '../characters/work.ts'
import {practice,workTime} from '../characters/growth.ts'
import {consume,inside,item,rootOf,touch} from './ledger.ts'
import {grant} from './actors.ts'
import type {Request,Root} from './model.ts'
import {recipeId,recipePreview,recipes,recipeStock,type CraftPart,type CraftPlan} from './recipes.ts'

/** Scope: personal materials only. Public nearby stock is displayed but has to
 * be acquired using the existing ownership / revision transaction first.
 * The busy inventory job locks personal transfer; exact item identities and
 * revisions are captured, and all checks precede the single completion phase. */
export function prepareCraft(w:World,id:string,c:Request,roots:Root[],allowed:Set<string>){
 const s=w.store!,p=w.players[id],r=recipeId(c.option)?c.option:undefined
 if(!r)return {code:'BAD_COMMAND'}
 const selected=item(s,c.itemId??'')
 if(!selected||!allowed.has(selected.id)||selected.parent!==c.from.id||selected.rev!==c.itemRev)return {code:'STALE_CONTAINER'}
 const parent=s.roots[c.from.id]??s.items[c.from.id]
 if(!parent||parent.rev!==c.from.rev||rootOf(s,parent).owner!==id)return {code:'STALE_CONTAINER'}
 const own=roots.filter(b=>b.owner===id)
 const stock=recipeStock(own,own.flatMap(b=>inside(s,b).filter(v=>allowed.has(v.id))),own.map(b=>b.id))
 const preview=recipePreview(stock,r,p.carry.hands,r==='jacket'?selected.id:undefined)
 if(!preview.plan)return {code:preview.code}
 if(r==='curtain'&&selected.id!==preview.plan.tool.id)return {code:'STALE_CONTAINER'}
 return {code:'',plan:preview.plan,ms:workTime(p,'repair',recipes[r].ms),label:recipes[r].name}
}
function proof(w:World,id:string,part:CraftPart,allowed:Set<string>){
 const s=w.store!,v=item(s,part.id)
 if(!v||!allowed.has(v.id)||v.parent!==part.parent||v.definitionId!==part.definitionId||v.rev!==part.revision||v.count<part.count||v.bound||v.keyOwner||v.contents.length||v.fluid||v.magRounds||rootOf(s,v).owner!==id)return undefined
 return v
}
export function finishCraft(w:World,id:string,plan:CraftPlan,allowed:Set<string>){
 const s=w.store!,p=w.players[id]
 if(p.carry.hands>=2)return {code:'NEED_HANDS'}
 const tool=proof(w,id,plan.tool,allowed),target=plan.target&&proof(w,id,plan.target,allowed)
 const materials=plan.materials.map(part=>({part,v:proof(w,id,part,allowed)}))
 if(!tool||tool.durability<=0||materials.some(({v})=>!v||v.durability<=0)||plan.target&&!target)return {code:'STALE_CONTAINER'}
 if(plan.recipe==='jacket'&&(!target||target.durability>=(target.maxDurability??100)||s.roots[target.parent]?.kind==='body'))return {code:'NO_NEED'}
 // All identities, counts, ownership and result are valid before spending any
 // material. No external callbacks or await inside this atomic commit.
 for(const {part,v} of materials)if(!consume(s,v!,part.count))throw Error('Craft reservation changed inside transaction')
 if(target){
  const before=target.durability;let ceiling=target.maxDurability??100
  if(before<Math.min(35,Math.max(0,ceiling-5))&&!target.severeRepair){ceiling=Math.max(5,ceiling-5);target.maxDurability=ceiling;target.severeRepair=true}
  target.durability=Math.min(ceiling,before+18)
  if(target.durability>=Math.min(35,Math.max(0,ceiling-5)))delete target.severeRepair
  repaired(w,id,target,before);touch(s,target)
  return {code:'',id:target.id,message:'Куртка · прочность '+Math.round(before)+' → '+Math.round(target.durability)+'%'}
 }
 const output=grant(w,id,'home_03')
 practice(w,id,{skill:'repair',op:'sew',object:output.id,source:'Сшита штора'})
 const where=rootOf(s,output).owner===id?'в личных вещах':'на земле у ног'
 return {code:'',id:output.id,message:'Штора готова · '+where}
}
