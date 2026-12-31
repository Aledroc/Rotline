import {stream} from '../worldgen/spatial.ts'
import type {Fixture,Interior} from './model.ts'
import type {FixtureKind} from './presets.ts'
export type Tone=readonly [string,string,string]
export type FurnitureLook={shape:string,wood:Tone,metal:Tone,fabric:Tone,detail:number}
const woods:Tone[]=[['#c1a076','#755242','#533e33'],['#b5a58a','#806b55','#5e5546'],['#a58b6d','#624c3d','#463b32'],['#cdba92','#958063','#68624e']]
const metals:Tone[]=[['#9caea9','#506668','#344b50'],['#b5beb2','#788b82','#536c67'],['#989d92','#5d6d62','#43554e']]
const fabrics:Tone[]=[['#b8a286','#806849','#625448'],['#91a58d','#5a796c','#3d5b54'],['#aba4a0','#786f6c','#5a5550'],['#a6b0ae','#648185','#455e62']]
const medicalFabric:Tone[]=[['#78948e','#4e6864','#364e4b'],['#a5b8ad','#6c9184','#496962'],['#a8ada0','#638079','#4a6259']]
const shapes:Partial<Record<FixtureKind,readonly string[]>>={
 cot:['slatted-bed','platform-bed','iron-bed'],couch:['club-sofa','wood-arm-sofa','low-sofa'],chair:['ladder-chair','padded-chair','tubular-chair'],bench:['wood-slat','pad-bench','steel-bench'],
 table:['four-leg','trestle','pedestal'],desk:['drawer-desk','frame-desk','pedestal-desk'],workbench:['steel-workbench','shelf-workbench','timber-workbench'],
 wardrobe:['double-wardrobe','sliding-wardrobe','drawer-wardrobe'],nightstand:['small-drawers','small-cupboard','small-open'],locker:['vent-locker','twin-locker','full-locker'],
 shelf:['open-wood','metal-rack','mixed-rack'],parts:['open-wood','metal-rack','mixed-rack'],sink:['cabinet-sink','pedestal-sink','utility-sink'],
 dryer:['round-loader','rectangular-loader','top-loader'],cold:['upper-freezer','lower-freezer','single-fridge'],shower:['glass-shower','framed-shower']
}
const native:FurnitureLook={shape:'native',wood:woods[0],metal:metals[0],fabric:fabrics[0],detail:0}
const cache=new WeakMap<Fixture,FurnitureLook>()
const ranks=new WeakMap<Interior,Map<string,{ids:string[],rotation:number}>>()
/** Neighboring copies of one furniture kind should not accidentally all choose
 * the same model. Use the immutable generated room's stable fixture IDs, not
 * iteration order, player ID, or runtime randomness. Distinct semantics stay
 * separate (e.g. a grocery glass cooler vs a household fridge). */
function rankedShape(f:Interior,v:Fixture,family:readonly string[],fallback:string){
 let map=ranks.get(f);if(!map){map=new Map();ranks.set(f,map)}
 const key=v.room+'|'+v.kind+'|'+(v.semantic??''),old=map.get(key)
 let row=old
 if(!row){const ids=f.fixtures.filter(x=>x.room===v.room&&x.kind===v.kind&&x.semantic===v.semantic).map(x=>x.id).sort();row={ids,rotation:Math.floor(stream('rotline-fixture-family-v1',v.kind,key)()*family.length)};map.set(key,row)}
 if(row.ids.length<2)return fallback
 const index=row.ids.indexOf(v.id)
 return index<0?fallback:family[(index+row.rotation)%family.length]
}
/** Look is a pure rendering choice. Same stable fixture role and ID produce
 * the same shape, finish and details after restore/stream. Never changes the
 * fixture's physical size, interaction, loot category or persisted fields. */
export function furnitureLook(f:Interior,v:Fixture):FurnitureLook{
 const old=cache.get(v);if(old)return old
 const opts=shapes[v.kind];if(!opts)return native
 const z=f.zones.find(z=>z.id===v.room),role=z?.openKind??z?.kind??'hall',medical=z?.floor==='medical',work=z?.floor==='service',wet=z?.floor==='wet'
 let family=opts
 if(v.kind==='cot'&&medical)family=['clinical-rail','clinical-platform']
 else if(v.kind==='couch'&&medical)family=['exam-frame','exam-padded']
 else if(v.kind==='sink'&&role==='kitchen')family=['cabinet-sink','utility-sink']
 else if(v.kind==='sink'&&work)family=['utility-sink','cabinet-sink']
 else if(v.kind==='cold'&&v.semantic==='cold-display')family=['glass-single','glass-double']
 else if(v.kind==='table'&&role==='kitchen')family=['cooker-cabinet','cooker-frame']
 const r=stream('rotline-native-furniture-look-v1',v.kind+'/'+role,v.id),pick=<T>(items:readonly T[])=>items[Math.floor(r()*items.length)]
 const look={shape:rankedShape(f,v,family,pick(family)),wood:pick(woods),metal:pick(metals),fabric:pick(medical||wet?medicalFabric:fabrics),detail:Math.floor(r()*3)}
 cache.set(v,look);return look
}
