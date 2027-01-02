import {visible,type World} from '../sim.ts'
import type {Hero} from '../inventory/actors.ts'
import type {GroundItem,Ledger} from '../inventory/model.ts'
import {definition} from '../inventory/catalog.ts'
import {freshness} from '../inventory/climate.ts'
import {floorAt,planAt,sceneOf,type Position} from '../worldgen/scene.ts'
import {zoneAt} from '../interiors/layout.ts'
import {distance} from '../worldgen/spatial.ts'
import {movable} from './lifecycle.ts'

type Cause='body'|'waste'|'both'
const range=4,cell=4
const coord=(x:number,y:number,level:number,deck:number)=>x+'/'+y+'/'+level+'/'+deck
const dropsIndex=new WeakMap<GroundItem[],Map<string,GroundItem[]>>()
/** Ground positions only, not freshness or contents. The existing inventory
 * projection is replaced on physical transfers. Read actual stock at each
 * local sample, including freshness changes without a new drop array. */
function index(drops:GroundItem[]){
 let map=dropsIndex.get(drops);if(map)return map
 map=new Map();dropsIndex.set(drops,map)
 for(const d of drops){
  // Installed objects, placed storage and bedding are not loose waste.
  if(d.storage||d.bedding||d.tentYaw!==undefined||d.rain!==undefined||d.solar||d.cart||d.camp)continue
  const k=coord(Math.floor(d.x/cell),Math.floor(d.y/cell),d.level??0,d.track?.deck??0),row=map.get(k)
  if(row)row.push(d);else map.set(k,[d])
 }
 return map
}
function looseSpoiled(s:Ledger,d:GroundItem){
 const r=s.roots[d.id]
 if(!r||r.kind!=='ground'||r.owner||r.object||r.unavailable||!r.where)return false
 return r.contents.some(id=>{
  const v=s.items[id]
  // Existing real loose solid food only; no nested container contents,
  // drink vessels, medication, hidden stock or arbitrary discarded loot.
  return !!v&&!v.bound&&!v.sealed&&!v.fluid&&!v.contents.length&&(v.cooked||definition(v.definitionId).tag==='fresh')&&freshness(v)==='spoiled'
 })
}
function scope(w:World,p:Position){
 const scene=sceneOf(w),plan=scene&&planAt(scene,p),floor=scene&&floorAt(w,p),room=floor&&zoneAt(floor,p).id
 return (q:Position)=>{
  if((q.level??0)!==(p.level??0)||(q.track?.deck??0)!==(p.track?.deck??0)||distance(q,p)>=range)return false
  if(scene){
   const other=planAt(scene,q)
   // Actual indoor room, or same genuine exterior. Unknown/legacy room
   // topology within the same building retains the existing four-metre ray.
   if(other?.id!==plan?.id||floor&&zoneAt(floor,q).id!==room)return false
  }
  return visible(w,p,q,false)
 }
}
/** Sample only an actual nearby body that the current player can remove
 * through the existing drag action. Infected cosmetic roots are not
 * sanitation sources until there is a real disposal mechanic for them. */
export function sampleSanitation(w:World,p:Hero):Cause|undefined{
 const s=w.store,near=scope(w,p)
 const body=w.dead.some(b=>{
  if(!movable(b))return false
  if(s){const r=b.root&&s.roots[b.root];if(!b.record||!r||r.kind!=='remains'||r.unavailable||!r.where||distance(r.where,b)>1e-6)return false}
  return near(b)
 })
 let waste=false
 if(s&&w.drops.length){
  const map=index(w.drops),level=p.level??0,deck=p.track?.deck??0
  scan:for(let x=Math.floor((p.x-range)/cell);x<=Math.floor((p.x+range)/cell);x++)for(let y=Math.floor((p.y-range)/cell);y<=Math.floor((p.y+range)/cell);y++){
   const row=map.get(coord(x,y,level,deck))
   if(row)for(const d of row)if(distance(d,p)<range&&looseSpoiled(s,d)&&near(d)){waste=true;break scan}
  }
 }
 return body?(waste?'both':'body'):waste?'waste':undefined
}
type Sample={tick:number,cause?:Cause}
const samples=new WeakMap<Hero,Sample>()
export function startRestSanitation(w:World,p:Hero){
 const cause=sampleSanitation(w,p);samples.set(p,{tick:w.t,cause});return cause
}
/** Runtime sleeping-only state. Cadence reuses the established one-second
 * metabolism boundary, plus immediate first-entry/restore fallback.
 * No general scan on awake ticks, no saved flags or per-tick root scan. */
export function restSanitation(w:World,p:Hero){
 if(!p.wake){samples.delete(p);return}
 const last=samples.get(p)
 if(!last||last.tick>w.t||w.t%20===0&&last.tick!==w.t)return startRestSanitation(w,p)
 return last.cause
}
/** Owner-only via the existing fieldInsights private suffix. Never includes
 * item/body identity, stock coordinates or a persistent cached cause. */
export function restSanitationHint(p:Hero){
 if(!p.wake)return
 const cause=samples.get(p)?.cause
 return cause?'Отдых −25% · '+(cause==='both'?'тело и испорченная еда рядом':cause==='body'?'тело рядом':'испорченная еда на полу'):undefined
}
