import {definition,waterTypes} from './catalog.ts'
import {freshness} from './climate.ts'
import {cookedSolid,hotMealReady} from './cooked-heat.ts'
import type {Root,Thing} from './model.ts'
import type {StorageKind,StoragePlacement} from './storage.ts'
import {freeRainTank} from './rain-state.ts'
import type {LargeRainPlacement} from './rain-collector.ts'
import {cartId,cartWheel,cartFloor,cartDonor,cartRepairable,cartWheelImproves} from './cart-service.ts'
import {dryable,driedHours} from './preservation.ts'
import {poweredCartRecipe,workshopBaseMs,type WorkshopPowerView} from './workshop-power-state.ts'

type Ingredient={id:string,count:number,alternatives?:readonly string[],label?:string,fresh?:boolean}
type Recipe={name:string,purpose:string,description:string,material:readonly Ingredient[],tool:string,result:string,ms:number,noise:number,skill:'repair'|'cooking'|'electrical'|'building'|'mechanics',placement?:StorageKind,heat?:boolean,waterMl?:number,minSkill?:number,target?:'jacket'|'receiver'|'dirtyWater'|'cartDonor'|'cartRepair'|'dryProduce'|'rainFrame'|'reheatMeal'}
/** Original GDD recipes (and the already existing water treatment), using
 * native Rotline stock, cooking and physical ledger. Fictional game values. */
export const recipes:{curtain:Recipe,jacket:Recipe,boil:Recipe,stew:Recipe,receiver:Recipe,crate:Recipe,shelf:Recipe,ration:Recipe,cartDonor:Recipe,cartRepair:Recipe,cartRepairPowered:Recipe,dryProduce:Recipe,baseBoard:Recipe,campStakes:Recipe,rainTank:Recipe,rainFrame:Recipe,stewBatch:Recipe,reheatMeal:Recipe}={
 curtain:{name:'Сшить штору',purpose:'Закрыть окно от света и обзора',description:'Получится настоящая штора. У окна выберите её в инвентаре и повесьте.',material:[{id:'salvage_01',count:3},{id:'salvage_02',count:1}],tool:'salvage_03',result:'home_03',ms:8000,noise:2,skill:'repair'},
 jacket:{name:'Починить куртку',purpose:'Сохранить одежду',description:'До +18% прочности, не выше предела ремонта. Выберите свою снятую куртку.',material:[{id:'salvage_01',count:1},{id:'salvage_02',count:1}],tool:'salvage_03',result:'wear_09',ms:7000,noise:2,skill:'repair',target:'jacket'},
 boil:{name:'Вскипятить воду',purpose:'Получить чистую воду',description:'Выберите свою ёмкость с технической водой. Игровое кипячение у очага меняет её качество, а не количество.',material:[],tool:'kitchen_11',result:'drink_01',ms:4000,noise:2,skill:'cooking',heat:true,target:'dirtyWater'},
 stew:{name:'Овощная похлёбка',purpose:'Накормить отряд · 4 порции',description:'Три порции любых свежих овощей, 1 л чистой воды, пустая кастрюля и тепло. Кастрюля остаётся у вас.',material:[{id:'fresh_01',alternatives:['fresh_02','fresh_03','fresh_04','fresh_05','fresh_06'],label:'Свежие овощи (любые)',count:3,fresh:true}],tool:'kitchen_01',result:'fresh_01',ms:8000,noise:4,skill:'cooking',heat:true,waterMl:1000},
 receiver:{name:'Сервис приёмника',purpose:'Восстановить связь',description:'Плата и провод возвращают исправность выбранному приёмнику до его текущего предела. Отвёртка сохраняется, заряд не добавляется.',material:[{id:'signal_09',count:1},{id:'salvage_10',count:1}],tool:'tools_02',result:'signal_01',ms:12000,noise:5,skill:'electrical',target:'receiver'},
 crate:{name:'Собрать ящик',purpose:'Общий запас · 65 л',description:'Три доски рядом или в личной таре, шесть гвоздей и молоток. Поставьте себя рядом со свободным полом; настоящий ящик появится на ближайшей допустимой площадке.',material:[{id:'build_01',count:3},{id:'build_06',count:6}],tool:'tools_01',result:'home_05',ms:15000,noise:18,skill:'building',placement:'crate'},
 ration:{name:'Походный набор',purpose:'Две порции еды · одна банка',description:'Две галеты и порция орехов упаковываются в ту же пустую герметичную банку. Две порции можно съесть по одной или передать банку напарнику; после второй останется пустая тара.',material:[{id:'pantry_07',count:2},{id:'snack_01',count:1}],tool:'kitchen_12',result:'kitchen_12',ms:5000,noise:2,skill:'cooking'},
 shelf:{name:'Собрать полку',purpose:'Общий запас на стене · 40 л / 25 кг',description:'Две доски рядом или в личной таре, четыре шурупа и отвёртка. Подойдите к глухой свободной стене внутри комнаты; полка будет закреплена на ней.',material:[{id:'build_01',count:2},{id:'build_07',count:4}],tool:'tools_02',result:'home_06',ms:12000,noise:8,skill:'building',placement:'shelf'},
 cartDonor:{name:'Снять донорское колесо',purpose:'Запчасть для складной тележки',description:'Разобрать пустую тележку на полу (остаток корпуса утрачивается). Полученное колесо сохраняет состояние донора. Нужен исправный гаечный ключ; он остаётся у вас.',material:[],tool:'tools_04',result:cartWheel,ms:10000,noise:8,skill:'mechanics',target:'cartDonor'},
 cartRepair:{name:'Починить тележку',purpose:'Восстановить ход · груз 70 кг',description:'Подкатите или оставьте тележку на земле. Нужно колесо с лучшим состоянием и крепёж. Восстанавливается та же тележка; груз и ключ сохраняются, ширина и вместимость не меняются.',material:[{id:cartWheel,count:1,label:'Колесо лучше состояния цели'},{id:'salvage_12',count:2}],tool:'tools_04',result:cartId,ms:14000,noise:10,skill:'mechanics',target:'cartRepair'},
 cartRepairPowered:{name:'Ремонт тележки у верстака',purpose:'180 Вт · быстрее ручного ремонта',description:'Действительный верстак и свободный резервный блок на полу рядом. Улучшается та же тележка с теми же деталями; заряд тратится во время работы.',material:[{id:cartWheel,count:1,label:'Колесо лучше состояния цели'},{id:'salvage_12',count:2}],tool:'tools_04',result:cartId,ms:workshopBaseMs,noise:10,skill:'mechanics',target:'cartRepair'},
 baseBoard:{name:'Собрать доску объявлений',purpose:'Постоянное убежище',description:'Одна обычная доска (можно рядом на полу), два гвоздя и молоток. Получится настоящая переносная доска объявлений; закрепите её в подходящем доме.',material:[{id:'build_01',count:1},{id:'build_06',count:2}],tool:'tools_01',result:'home_11',ms:7000,noise:8,skill:'building'},
 campStakes:{name:'Собрать колышки лагеря',purpose:'Четыре угла · постоянный лагерь',description:'Одна обычная доска (можно рядом на полу) и исправный топорик. Получится один физический комплект из четырёх колышков; установите молотком возле палатки и ящика.',material:[{id:'build_01',count:1}],tool:'melee_04',result:'camp_16',ms:8000,noise:8,skill:'building'},
 rainTank:{name:'Собрать бак 80 л',purpose:'Физический запас технической воды',description:'Два листа металла, трубка, прокладка, молоток. Получится пустой бак; оставьте его на земле для сборки дождесборника.',material:[{id:'build_04',count:2},{id:'salvage_13',count:1},{id:'salvage_14',count:1}],tool:'tools_01',result:'camp_15',ms:13000,noise:10,skill:'building'},
 rainFrame:{name:'Собрать дождесборник 2 м²',purpose:'Бак 80 л · обычный дождь',description:'Пустой бак 80 л на земле, две доски, брезент, сетка, четыре гвоздя и молоток. Поставится на свободной открытой площадке. Каркас навсегда остаётся с этим баком; можно сложить и перенести.',material:[{id:'build_01',count:2},{id:'build_13',count:1},{id:'build_05',count:1},{id:'build_06',count:4}],tool:'tools_01',result:'camp_15',ms:12000,noise:9,skill:'building',target:'rainFrame'},
 dryProduce:{name:'Высушить порцию',purpose:'Сухой запас · срок до '+driedHours+' ч',description:'Одна порция сырой моркови, томата, яблока или груши, исправная сковорода и действующее тепло. Игровой срок хранения возрастает с 96 до '+driedHours+' ч при обычной температуре; доля старения, масса, объём и сытость сохраняются.',material:[],tool:'kitchen_02',result:'fresh_07',ms:12000,noise:3,skill:'cooking',heat:true,target:'dryProduce'},
 stewBatch:{name:'Большая похлёбка',purpose:'Кулинария 7 · 8 порций',description:'6 свежих овощей до 1,2 л, 2 л чистой воды и пустая кастрюля 3,2 л. Одна варка вместо двух — меньше времени у огня.',material:[{id:'fresh_01',alternatives:['fresh_02','fresh_03','fresh_04','fresh_05','fresh_06'],label:'Свежие овощи (компактные)',count:6,fresh:true}],tool:'kitchen_01',result:'fresh_01',ms:12000,noise:4,skill:'cooking',heat:true,waterMl:2000,minSkill:7},
 reheatMeal:{name:'Подогреть порцию',purpose:'Горячий общий ужин · одна порция',description:'Одна остывшая свежая готовая порция, пустая кастрюля 3,2 л и действующее тепло. Нагревается до 65°C; срок, еда и вода не прибавляются.',material:[],tool:'kitchen_01',result:'fresh_01',ms:4000,noise:2,skill:'cooking',heat:true,target:'reheatMeal'}
}
export type RecipeId=keyof typeof recipes
export const stewBatchId='stewBatch' as const
export const reheatMealId='reheatMeal' as const
/** One actual edible cold fresh solid portion, never a new food lot. */
export const reheatable=(v:Thing)=>cookedSolid(v)&&!hotMealReady(v)&&freshness(v)==='fresh'&&Number.isFinite(v.tempC)&&v.durability>0&&!v.ration&&definition(v.definitionId).action==='cook'&&definition(v.definitionId).food>0&&definition(v.definitionId).volumeMl<=definition(recipes.reheatMeal.tool).liquidMl
export const stewBatchVegetableMl=definition(recipes.stewBatch.tool).liquidMl-recipes.stewBatch.waterMl!
export const recipeId=(id:unknown):id is RecipeId=>typeof id==='string'&&Object.hasOwn(recipes,id)
export type RecipeStock={item:Thing,root:Root,personal:boolean}
export function recipeStock(roots:readonly Root[],items:readonly Thing[],personal:readonly string[]):RecipeStock[]{
 const bins=new Map<string,Root|Thing>([...roots,...items].map(v=>[v.id,v]))
 const own=new Set(personal),result:RecipeStock[]=[]
 for(const v of items){
  let parent=bins.get(v.parent),steps=0
  while(parent&&'definitionId' in parent&&steps++<5){if(parent.sealed){parent=undefined;break}parent=bins.get(parent.parent)}
  if(!parent||!('kind' in parent)||parent.unavailable||['market','overflow','installed','loaded'].includes(parent.kind))continue
  if(parent.owner&&!own.has(parent.id))continue
  result.push({item:v,root:parent,personal:own.has(parent.id)})
 }
 return result.sort((a,b)=>a.item.id.localeCompare(b.item.id,'en'))
}
const unbound=(v:Thing)=>!v.bound&&!v.keyOwner&&!v.contents.length&&!v.magRounds&&!v.sealed
const usable=(v:Thing)=>unbound(v)&&v.durability>0&&!v.ration
const material=(v:Thing,need:Ingredient)=>(v.definitionId===need.id||need.alternatives?.includes(v.definitionId))&&usable(v)&&!v.fluid&&(!need.fresh||!v.cooked&&!v.meal&&!v.preserved&&freshness(v)!=='spoiled')
const cleanWater=(v:Thing)=>usable(v)&&v.fluid&&waterTypes.includes(v.fluid.type)&&v.fluid.quality>=80?v.fluid.ml:0
export const jacketTarget=(s:RecipeStock)=>s.personal&&!(s.root.kind==='body'&&s.item.parent===s.root.id)&&s.item.definitionId==='wear_09'&&s.item.durability<(s.item.maxDurability??100)&&unbound(s.item)
export const cartRepairRecipe=(id:RecipeId)=>id==='cartRepair'||id===poweredCartRecipe
export const cartRecipe=(id:RecipeId)=>id==='cartDonor'||cartRepairRecipe(id)
export const sharedConstructionRecipe=(id:RecipeId)=>!!recipes[id].placement||id==='baseBoard'||id==='campStakes'||id==='rainTank'||id==='rainFrame'
export const sharedGroundMaterial=(id:RecipeId,def:string)=>sharedConstructionRecipe(id)&&(def==='build_01'||id==='rainTank'&&def==='build_04'||id==='rainFrame'&&['build_05','build_13'].includes(def))
const targetFor=(s:RecipeStock,key:Recipe['target'])=>key==='rainFrame'?freeRainTank(s.item,s.root):key==='cartDonor'||key==='cartRepair'?cartFloor(s.item,s.root)&&(key==='cartDonor'?cartDonor(s.item):cartRepairable(s.item)):key==='jacket'?jacketTarget(s):s.personal&&unbound(s.item)&&(key==='dryProduce'?dryable(s.item):key==='reheatMeal'?usable(s.item)&&reheatable(s.item):key==='receiver'?s.item.definitionId==='signal_01'&&s.item.durability<(s.item.maxDurability??100):key==='dirtyWater'&&s.item.definitionId!=='camp_15'&&!!s.item.fluid&&waterTypes.includes(s.item.fluid.type)&&s.item.fluid.quality<80)
export type CraftPart={id:string,parent:string,revision:number,count:number,definitionId:string}
export type CraftLiquid={part:CraftPart,ml:number,type:string,quality:number}
export type CraftPlan={recipe:RecipeId,materials:CraftPart[],tool:CraftPart,target?:CraftPart,liquids?:CraftLiquid[],placement?:StoragePlacement,rain?:LargeRainPlacement}
const part=(v:Thing,count=1):CraftPart=>({id:v.id,parent:v.parent,revision:v.rev,count,definitionId:v.definitionId})
export const targetNames={rainFrame:'пустой бак 80 л на земле',jacket:'свою снятую изношенную куртку',receiver:'свой повреждённый приёмник',dirtyWater:'свою ёмкость с технической водой',cartDonor:'пустую донорскую тележку на земле (от 25%)',cartRepair:'изношенную тележку на земле',dryProduce:'свою пригодную сырую порцию (морковь, томат, яблоко, груша)',reheatMeal:'свою остывшую свежую готовую порцию'}
export function recipePreview(stock:readonly RecipeStock[],id:RecipeId,hands:number,targetId?:string,heat=false,skill=0,power?:WorkshopPowerView){
 const r=recipes[id],tools=stock.filter(s=>s.item.definitionId===r.tool&&usable(s.item)&&!s.item.fluid),tool=tools.find(s=>s.personal)?.item
 const targets=r.target?stock.filter(s=>targetFor(s,r.target)&&s.item.id!==tool?.id).map(s=>s.item):[],target=targets.find(s=>s.id===targetId)
 const suitable=(v:Thing,need:Ingredient)=>material(v,need)&&(!(cartRepairRecipe(id)&&need.id===cartWheel)||v.durability>=25&&(!target||cartWheelImproves(target,v)))
 const shared=(s:RecipeStock,need:Ingredient)=>sharedGroundMaterial(id,need.id)&&!s.personal&&s.root.kind==='ground'&&!!s.root.where,requirements=r.material.map(need=>{
  const available=stock.filter(s=>suitable(s.item,need))
  return {...need,personal:available.filter(v=>v.personal).reduce((n,v)=>n+v.item.count,0),nearby:available.filter(v=>!v.personal).reduce((n,v)=>n+v.item.count,0),ground:available.filter(v=>shared(v,need)).reduce((n,v)=>n+v.item.count,0)}
 })
 const missing=requirements.find(n=>n.personal+n.ground<n.count),water={personal:stock.filter(x=>x.personal).reduce((n,x)=>n+cleanWater(x.item),0),nearby:stock.filter(x=>!x.personal).reduce((n,x)=>n+cleanWater(x.item),0)}
 // Reserve the smallest actual eligible servings first, in stable existing
 // stock order on a tie. If these six do not fit, no other six can fit.
 const batch=id===stewBatchId?stock.filter(x=>x.personal&&material(x.item,r.material[0])).sort((a,b)=>definition(a.item.definitionId).volumeMl-definition(b.item.definitionId).volumeMl):undefined
 let batchVolume:number|undefined
 if(batch){let left=r.material[0].count,total=0
  for(const entry of batch){const count=Math.min(left,entry.item.count);total+=definition(entry.item.definitionId).volumeMl*count;left-=count;if(!left)break}
  if(!left)batchVolume=total
 }
 const code=(sharedConstructionRecipe(id)||cartRecipe(id))&&hands>0?'NEED_HANDS':undefined
 const error=r.minSkill&&skill<r.minSkill?'Нужна кулинария '+r.minSkill+' · у вас '+skill:code|| (hands>=2?'NEED_HANDS':r.target&&!target?'Выберите '+targetNames[r.target]:missing?'Не хватает: '+(missing.label??definition(missing.id).name)+(missing.nearby?' · возьмите из соседнего отделения':''):!tool?'Нужен инструмент: '+definition(r.tool).name+(id==='stew'||id===stewBatchId||id===reheatMealId||id==='boil'?' (пустой)':''):batchVolume!==undefined&&batchVolume>stewBatchVegetableMl?'Овощи не помещаются · нужно до '+stewBatchVegetableMl+' мл':r.waterMl&&water.personal<r.waterMl?'Нужно '+r.waterMl+' мл чистой воды в личных ёмкостях':r.heat&&!heat?'Нужен очаг или питание базы':id===poweredCartRecipe?(power?.reason??(power?.source&&power.root?'':'Нужны верстак и резервный блок на полу')):'')
 let plan:CraftPlan|undefined
 if(!error&&tool){
  const materials:CraftPart[]=[]
  for(const need of requirements){let left:number=need.count
   for(const s of batch??stock)if(left&&(s.personal||shared(s,need))&&suitable(s.item,need)){
    const n=Math.min(left,s.item.count);materials.push(part(s.item,n));left-=n
   }
  }
  const liquids:CraftLiquid[]=[];let remaining=r.waterMl??0
  for(const s of stock)if(remaining&&s.personal&&cleanWater(s.item)){
   const f=s.item.fluid!,ml=Math.min(remaining,f.ml);liquids.push({part:part(s.item),ml,type:f.type,quality:f.quality});remaining-=ml
  }
  plan={recipe:id,materials,tool:part(tool),...(target?{target:part(target)}:{}),...(liquids.length?{liquids}:{})}
 }
 return {id,requirements,tool,nearTool:tools.some(s=>!s.personal),targets,target,code:error,plan,water,...(id===stewBatchId?{batchVolume}: {})}
}
