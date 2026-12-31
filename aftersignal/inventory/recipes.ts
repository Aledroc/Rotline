import {definition} from './catalog.ts'
import type {Root,Thing} from './model.ts'

/** First two original GDD-10 recipes. Counts are fictional game balance. */
export const recipes={
 curtain:{name:'Сшить штору',purpose:'Закрыть окно от света и обзора',description:'Получится настоящая штора. У окна выберите её в инвентаре и повесьте.',material:[{id:'salvage_01',count:3},{id:'salvage_02',count:1}],tool:'salvage_03',result:'home_03',ms:8000,noise:2},
 jacket:{name:'Починить куртку',purpose:'Сохранить одежду',description:'До +18% прочности, не выше предела ремонта. Выберите свою снятую куртку.',material:[{id:'salvage_01',count:1},{id:'salvage_02',count:1}],tool:'salvage_03',result:'wear_09',ms:7000,noise:2}
} as const
export type RecipeId=keyof typeof recipes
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
const material=(v:Thing,d:string)=>v.definitionId===d&&!v.bound&&!v.keyOwner&&!v.contents.length&&!v.fluid&&!v.magRounds&&v.durability>0
export const jacketTarget=(s:RecipeStock)=>s.personal&&!(s.root.kind==='body'&&s.item.parent===s.root.id)&&s.item.definitionId==='wear_09'&&s.item.durability<(s.item.maxDurability??100)&&!s.item.bound
export type CraftPart={id:string,parent:string,revision:number,count:number,definitionId:string}
export type CraftPlan={recipe:RecipeId,materials:CraftPart[],tool:CraftPart,target?:CraftPart}
const part=(v:Thing,count=1):CraftPart=>({id:v.id,parent:v.parent,revision:v.rev,count,definitionId:v.definitionId})
export function recipePreview(stock:readonly RecipeStock[],id:RecipeId,hands:number,targetId?:string){
 const r=recipes[id],requirements=r.material.map(need=>{
  const available=stock.filter(s=>material(s.item,need.id))
  return {...need,personal:available.filter(v=>v.personal).reduce((n,v)=>n+v.item.count,0),nearby:available.filter(v=>!v.personal).reduce((n,v)=>n+v.item.count,0)}
 })
 const tools=stock.filter(s=>material(s.item,r.tool)),tool=tools.find(s=>s.personal)?.item
 const targets=stock.filter(jacketTarget).map(s=>s.item),target=targets.find(s=>s.id===targetId)
 const missing=requirements.find(n=>n.personal<n.count)
 const code=hands>=2?'NEED_HANDS':id==='jacket'&&!target?'Выберите свою снятую изношенную куртку':missing?'Не хватает: '+definition(missing.id).name+(missing.nearby?' · возьмите из соседнего отделения':''):!tool?'Нужна игла в личных вещах':''
 let plan:CraftPlan|undefined
 if(!code&&tool){
  const materials:CraftPart[]=[]
  for(const need of requirements){let left:number=need.count
   for(const s of stock)if(left&&s.personal&&material(s.item,need.id)){
    const n=Math.min(left,s.item.count);materials.push(part(s.item,n));left-=n
   }
  }
  plan={recipe:id,materials,tool:part(tool),...(target?{target:part(target)}:{})}
 }
 return {id,requirements,tool,nearTool:tools.some(s=>!s.personal),targets,target,code,plan}
}
