import type {World} from '../sim.ts'
import {repaired} from '../characters/work.ts'
import {level,practice,workTime} from '../characters/growth.ts'
import {bin,consume,inside,item,move,rootOf,touch} from './ledger.ts'
import {grant,rollDrops,wear} from './actors.ts'
import {cookingHeat,drain,nourishment} from './care.ts'
import {freshness} from './climate.ts'
import {definition} from './catalog.ts'
import type {Request,Root} from './model.ts'
import {cartRecipe,cartRepairRecipe,recipeId,recipePreview,recipes,recipeStock,stewBatchId,stewBatchVegetableMl,reheatMealId,reheatable,type CraftPart,type CraftPlan} from './recipes.ts'
import {sharedConstructionRecipe,sharedGroundMaterial} from './recipes.ts'
import {freeRainTank,largeRainPlacement,validLargeRainPlacement,mountLargeRain} from './rain-collector.ts'
import {buildStorage,findStoragePlacement,validStoragePlacement,storageReason} from './storage.ts'
import {freeHands} from '../survival/model.ts'
import {cartFloor,cartDonor,cartWheel,cartRepairable,cartRestored,cartWheelImproves} from './cart-service.ts'
import {dryable,driedWarm,driedName} from './preservation.ts'
import {poweredCartRecipe} from './workshop-power-state.ts'
import {reserveWorkshopPower,workshopPowerView,completedWorkshopPower} from './workshop-power.ts'

/** Personal resources, exact instance/revision/quantity reservation in the
 * existing busy inventory job. Check entire plan before atomic completion. */
export function prepareCraft(w:World,id:string,c:Request,roots:Root[],allowed:Set<string>){
 const s=w.store!,p=w.players[id],r=recipeId(c.option)?c.option:undefined
 if(!r)return {code:'BAD_COMMAND'}
 const selected=item(s,c.itemId??'')
 if(!selected||!allowed.has(selected.id)||selected.parent!==c.from.id||selected.rev!==c.itemRev)return {code:'STALE_CONTAINER'}
 const parent=s.roots[c.from.id]??s.items[c.from.id]
 if(!parent||parent.rev!==c.from.rev||rootOf(s,parent).owner!==id&&!(cartRecipe(r)&&cartFloor(selected,rootOf(s,parent)))&&!(r==='rainFrame'&&freeRainTank(selected,rootOf(s,parent))))return {code:'STALE_CONTAINER'}
 const own=roots.filter(b=>b.owner===id)
 const sources=sharedConstructionRecipe(r)||cartRecipe(r)?roots:own
 // Ground boards are exact physical stock; a second construction job cannot
 // reserve the same instance while the first is progressing. The final
 // revision/ownership check also rejects concurrent pickup or window work.
 const reserved=new Set(Object.entries(w.players).filter(([key])=>key!==id).flatMap(([,a])=>{const craft=a.packing?.craft;return craft&&sharedConstructionRecipe(craft.recipe)?[...craft.materials.map(x=>x.id),...(craft.recipe==='rainFrame'&&craft.target?[craft.target.id]:[])]:craft&&cartRecipe(craft.recipe)&&craft.target?[craft.target.id]:[]}))
 const stock=recipeStock(sources,sources.flatMap(b=>inside(s,b).filter(v=>allowed.has(v.id)&&!reserved.has(v.id))),own.map(b=>b.id))
 const ms=workTime(p,recipes[r].skill,recipes[r].ms)
 const power=r===poweredCartRecipe?workshopPowerView(w,id,roots,allowed,ms):undefined
 const preview=recipePreview(stock,r,p.carry.hands,recipes[r].target?selected.id:undefined,cookingHeat(w,id),level(p,recipes[r].skill),power)
 if(!preview.plan)return {code:preview.code}
 if(!recipes[r].target&&selected.id!==preview.plan.tool.id)return {code:'STALE_CONTAINER'}
 if(recipes[r].placement){
  if(freeHands(p)<2)return {code:'NEED_HANDS'}
  const place=findStoragePlacement(w,id,recipes[r].placement!)
  if(!place)return {code:storageReason(recipes[r].placement!)}
  preview.plan.placement=place
 }
 if(r==='rainFrame'){const place=largeRainPlacement(w,id,rootOf(s,selected));if(!place)return {code:'Нужна открытая площадка 2 м² вдали от дверей и дорог'};preview.plan.rain=place}
 if(r===poweredCartRecipe){const code=reserveWorkshopPower(w,id,roots,allowed,ms,preview.plan,c.other,c.to);if(code)return {code}}
 return {code:'',plan:preview.plan,ms,label:recipes[r].name}
}
function proof(w:World,id:string,part:CraftPart,allowed:Set<string>,liquid=false,shared=false,cart=false,loadedCart=false,rainTank=false){
 const s=w.store!,v=item(s,part.id)
 if(!v||!allowed.has(v.id)||v.parent!==part.parent||v.definitionId!==part.definitionId||v.rev!==part.revision||v.count<part.count||v.bound||v.keyOwner||v.contents.length&&!loadedCart||v.ration||(!liquid&&v.fluid)||v.magRounds||v.sealed)return undefined
 const root=rootOf(s,v)
 if(cart&&!cartFloor(v,root)||rainTank&&!freeRainTank(v,root))return undefined
 if(root.owner!==id&&!(cart&&cartFloor(v,root))&&!(shared&&root.kind==='ground'&&!root.owner&&root.where)&&!rainTank)return undefined
 return v
}
export function finishCraft(w:World,id:string,plan:CraftPlan,allowed:Set<string>){
 const s=w.store!,p=w.players[id],recipe=recipes[plan.recipe]
 if(plan.recipe===poweredCartRecipe&&!completedWorkshopPower(w,plan))return {code:'Питание верстака прервано'}
 if(recipe.minSkill&&level(p,recipe.skill)<recipe.minSkill)return {code:'Нужна кулинария '+recipe.minSkill+' · у вас '+level(p,recipe.skill)}
 if(p.carry.hands>=2||(sharedConstructionRecipe(plan.recipe)||cartRecipe(plan.recipe))&&freeHands(p)<2)return {code:'NEED_HANDS'}
 if(recipe.placement&&(!plan.placement||plan.placement.kind!==recipe.placement||!validStoragePlacement(w,id,plan.placement)))return {code:storageReason(recipe.placement)}
 if(recipe.heat&&!cookingHeat(w,id))return {code:'Нужен очаг или питание базы'}
 const tool=proof(w,id,plan.tool,allowed),target=plan.target&&proof(w,id,plan.target,allowed,plan.recipe==='boil',false,cartRecipe(plan.recipe),cartRepairRecipe(plan.recipe),plan.recipe==='rainFrame')
 const materials=plan.materials.map(part=>({part,v:proof(w,id,part,allowed,false,sharedGroundMaterial(plan.recipe,part.definitionId))})),water=(plan.liquids??[]).map(lot=>({lot,v:proof(w,id,lot.part,allowed,true)}))
 if(!tool||tool.durability<=0||materials.some(({v})=>!v||v.durability<=0)||plan.target&&!target)return {code:'STALE_CONTAINER'}
 if(water.some(({lot,v})=>!v?.fluid||v.fluid.ml<lot.ml||v.fluid.type!==lot.type||v.fluid.quality!==lot.quality||v.fluid.quality<80))return {code:'STALE_CONTAINER'}
 if((plan.recipe==='stew'||plan.recipe===stewBatchId)&&materials.some(({v})=>v!.cooked||v!.meal||freshness(v!)==='spoiled'))return {code:'WARM'}
 if(plan.recipe===stewBatchId){
  // The actual six detached portions and the 2L in the plan must fit the
  // existing pot; no changed item/capacity or ingredient shortcut.
  if(materials.some(({v})=>v!.preserved)||materials.reduce((n,x)=>n+x.part.count,0)!==6||
    water.reduce((n,x)=>n+x.lot.ml,0)!==recipes.stewBatch.waterMl||
    materials.reduce((n,x)=>n+definition(x.v!.definitionId).volumeMl*x.part.count,0)>stewBatchVegetableMl)return {code:'Овощи не помещаются · нужно до '+stewBatchVegetableMl+' мл'}
 }
 if(plan.recipe==='jacket'&&(!target||target.durability>=(target.maxDurability??100)||s.roots[target.parent]?.kind==='body'))return {code:'NO_NEED'}
 if(plan.recipe==='receiver'&&(!target||target.durability>=(target.maxDurability??100)))return {code:'NO_NEED'}
 if(plan.recipe===reheatMealId){
  if(!target||!reheatable(target))return {code:'Нужна остывшая свежая готовая порция'}
  // Reheat one existing serving. A physical split is the only possible new
  // ID; the remainder retains its cold temperature and all actual food age.
  let output=target
  if(target.count>1){const split=move(s,target,bin(s,target.parent)!,1);if(split.code||!split.id)return {code:split.code||'STALE_CONTAINER'};output=item(s,split.id)!}
  output.tempC=65;touch(s,output);wear(s,tool,.25)
  return {code:'',id:output.id,message:'Порция подогрета · срок и сытость прежние'}
 }
 if(plan.recipe==='dryProduce'){
  if(!target||!dryable(target))return {code:'Нужна пригодная сырая порция'}
  // A stack is not a single serving. Split exactly once using the native
  // ledger and preserve the original birth/age and condition of the lot.
  let output=target
  if(target.count>1){const split=move(s,target,bin(s,target.parent)!,1);if(split.code||!split.id)return {code:split.code||'STALE_CONTAINER'};output=item(s,split.id)!}
  output.warm=driedWarm(output);output.preserved='dried';touch(s,output);wear(s,tool,.5)
  practice(w,id,{skill:'cooking',op:'dry-preserve',object:output.id,source:'Сухой запас'})
  return {code:'',id:output.id,message:driedName(output.definitionId)+' · срок продлён, возраст сохранён'}
 }
 if(plan.recipe==='cartDonor'){
  if(!target||!cartDonor(target)||!cartFloor(target,rootOf(s,target)))return {code:'STALE_CONTAINER'}
  const condition=target.durability
  // A donor is deliberately dismantled, not cloned. Exactly one usable
  // wheel survives; no second generic salvage of its destroyed chassis.
  if(!consume(s,target))return {code:'STALE_CONTAINER'}
  const output=grant(w,id,cartWheel);output.durability=condition;touch(s,output);wear(s,tool,2)
  practice(w,id,{skill:'mechanics',op:'salvage-cart',object:target.id,source:'Донорская тележка'})
  return {code:'',id:output.id,message:'Колесо '+Math.floor(condition)+'% · '+(rootOf(s,output).owner===id?'в личных вещах':'на земле у ног')+' · донор разобран'}
 }
 const repairWheel=cartRepairRecipe(plan.recipe)?materials.find(x=>x.v?.definitionId===cartWheel)?.v:undefined
 if(cartRepairRecipe(plan.recipe)&&(!target||!cartRepairable(target)||!repairWheel||!cartWheelImproves(target,repairWheel)))return {code:'Нужно колесо лучше состояния тележки'}
 if(plan.recipe==='boil'){
  if(!target||target===tool)return {code:'NO_TARGET'}
  const code=nourishment(w,id,tool,target)
  return {code:code??'INCOMPATIBLE',id:target.id,message:code?undefined:'Вода очищена · качество 100% · '+(target.fluid?.ml??0)+' мл'}
 }
 if(plan.recipe==='rainFrame'){
  if(!target||!plan.rain||!validLargeRainPlacement(w,id,plan.rain,rootOf(s,target)))return {code:'Нужна открытая площадка 2 м² вдали от дверей и дорог'}
  const code=mountLargeRain(w,id,target,plan.rain,true);if(code)return {code}
  for(const {part,v} of materials)if(!consume(s,v!,part.count))throw Error('Rain frame reservation changed inside transaction')
  wear(s,tool,2);practice(w,id,{skill:'building',op:'construct-rain-frame',object:target.id,source:recipe.name});rollDrops(w)
  return {code:'',id:target.id,message:'Дождесборник 2 м² · тот же бак 80 л · техническая вода'}
 }
 // All identities, counts, ownership, freshness and heat are valid before spending.
 for(const {part,v} of materials)if(!consume(s,v!,part.count))throw Error('Craft reservation changed inside transaction')
 for(const {lot,v} of water)if(!drain(s,v!,lot.ml))throw Error('Craft liquid reservation changed inside transaction')
 if(plan.recipe==='campStakes'){
  const output=grant(w,id,'camp_16');wear(s,tool,1);practice(w,id,{skill:'building',op:'construct-camp-stakes',object:output.id,source:recipe.name});rollDrops(w)
  return {code:'',id:output.id,message:'Четыре колышка лагеря · '+(rootOf(s,output).owner===id?'в личных вещах':'на земле у ног')}
 }
 if(plan.recipe==='baseBoard'||plan.recipe==='rainTank'){
  const output=grant(w,id,plan.recipe==='baseBoard'?'home_11':'camp_15');wear(s,tool,1);practice(w,id,{skill:'building',op:plan.recipe==='baseBoard'?'construct-base-board':'construct-rain-tank',object:output.id,source:recipe.name});rollDrops(w)
  return {code:'',id:output.id,message:(plan.recipe==='baseBoard'?'Доска объявлений готова · ':'Бак 80 л готов · ')+(rootOf(s,output).owner===id?'в личных вещах':'на земле у ног')}
 }
 if(recipe.placement&&plan.placement){
  const output=buildStorage(w,id,plan.placement);wear(s,tool,2)
  practice(w,id,{skill:'building',op:'construct-'+recipe.placement,object:output.id,source:recipe.name})
  return {code:'',id:output.id,message:recipe.placement==='crate'?'Ящик собран · 65 л на полу':'Полка закреплена · 40 л / 25 кг'}
 }
 if(target&&repairWheel&&cartRepairRecipe(plan.recipe)){
  const before=target.durability;target.durability=cartRestored(target,repairWheel)
  if(target.durability>=Math.min(35,Math.max(0,(target.maxDurability??100)-5)))delete target.severeRepair
  touch(s,target);wear(s,tool,2)
  practice(w,id,{skill:'mechanics',op:'restore-cart',object:target.id,source:'Складная тележка',useful:target.durability>before})
  return {code:'',id:target.id,message:'Тележка · '+Math.floor(before)+' → '+Math.floor(target.durability)+'% · тот же груз сохранён'}
 }
 if(target&&plan.recipe==='receiver'){
  const before=target.durability;target.durability=target.maxDurability??100;delete target.severeRepair
  touch(s,target);wear(s,tool,2)
  practice(w,id,{skill:'electrical',op:'restore',object:target.id,source:'Приёмник',useful:target.durability>before})
  return {code:'',id:target.id,message:'Приёмник исправен · '+Math.round(target.durability)+'% · заряд без изменений'}
 }
 if(target){
  const before=target.durability;let ceiling=target.maxDurability??100
  if(before<Math.min(35,Math.max(0,ceiling-5))&&!target.severeRepair){ceiling=Math.max(5,ceiling-5);target.maxDurability=ceiling;target.severeRepair=true}
  target.durability=Math.min(ceiling,before+18)
  if(target.durability>=Math.min(35,Math.max(0,ceiling-5)))delete target.severeRepair
  repaired(w,id,target,before);touch(s,target)
  return {code:'',id:target.id,message:'Куртка · прочность '+Math.round(before)+' → '+Math.round(target.durability)+'%'}
 }
 if(plan.recipe==='ration'){
  tool.ration=2;touch(s,tool);rollDrops(w)
  practice(w,id,{skill:'cooking',op:'pack-ration',object:tool.id,source:'Походный набор'})
  return {code:'',id:tool.id,message:'Походный набор · 2 порции · та же банка'}
 }
 if(plan.recipe==='stew'||plan.recipe===stewBatchId){
  // Native exact same food per serving; the expert saves only elapsed heat
  // time, not ingredients, utensil wear or fictional calories.
  const servings=plan.recipe===stewBatchId?8:4
  const output=grant(w,id,'fresh_01',servings);output.cooked=true;output.meal='stew';output.tempC=65;output.warm=0;touch(s,output);wear(s,tool,servings/8);rollDrops(w)
  practice(w,id,{skill:'cooking',op:'cook',object:output.id,source:servings===8?'Большая похлёбка':'Овощная похлёбка'})
  return {code:'',id:output.id,message:'Овощная похлёбка · '+servings+(servings===8?' порций ':' порции ')+(rootOf(s,output).owner===id?'в личных вещах':'на земле у ног')}
 }
 const output=grant(w,id,'home_03')
 practice(w,id,{skill:'repair',op:'sew',object:output.id,source:'Сшита штора'})
 const where=rootOf(s,output).owner===id?'в личных вещах':'на земле у ног'
 return {code:'',id:output.id,message:'Штора готова · '+where}
}
