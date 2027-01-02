/** Two independent real grips on one placed native 65L crate.
 * The transient session is not a ledger root/owner and never survives restart. */
import type {World,Input} from '../sim.ts'
import {visible} from '../sim.ts'
import {sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {moveInScene} from '../worldgen/locomotion.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadDoorBlocksMove} from '../worldgen/road-door-geometry.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {distance} from '../worldgen/spatial.ts'
import {distance2} from '../worldgen/shape.ts'
import {armPain,freeHands} from '../survival/model.ts'
import {mass,load,touch} from './ledger.ts'
import {refresh,limit,notify} from './actors.ts'
import type {GroundItem,Root,Thing} from './model.ts'

export type CrateGrip={root:string,side:1|-1,shareG:number,paired:boolean}
export type CrateLook={revision:number,massG:number,grips:[boolean,boolean]}
type Pair={root:Root,item:Thing,ids:[string?,string?],until:number}
type Actor=World['players'][string]
type Projection={ids:Map<string,GroundItem>,cells:Map<string,Set<GroundItem>>}
const pairs=new WeakMap<World,Map<string,Pair>>(),projected=new WeakMap<World,Projection>(),weights=new WeakMap<Root,{rev:number,g:number}>()
const map=(w:World)=>{let m=pairs.get(w);if(!m){m=new Map();pairs.set(w,m)}return m}
const index=(side:1|-1)=>side===-1?0:1
// Visual only: .36m box at .55m carry height puts its rim at .91m;
// ground shadow and physical sweep/anchor are unchanged.
export const crateRaised=(v:GroundItem)=>v.crate?.grips.every(Boolean) ? .55 : 0
const onGround=(p:Position)=>!(p.level??0)&&!p.track
const cell=(q:Position)=>Math.floor(q.x/2)+'/'+Math.floor(q.y/2)
function insert(index:Projection,v:GroundItem){const k=cell(v),b=index.cells.get(k)??new Set<GroundItem>();b.add(v);index.cells.set(k,b)}
export function resetCrateProjection(w:World){projected.set(w,{ids:new Map(),cells:new Map()})}
export function rememberCrateProjection(w:World,v:GroundItem){const i=projected.get(w);if(v.crate&&i){i.ids.set(v.id,v);insert(i,v)}}
function shiftDrop(w:World,v:GroundItem,to:Position){const i=projected.get(w),old=cell(v),next=cell(to);if(i&&old!==next){const b=i.cells.get(old);b?.delete(v);if(!b?.size)i.cells.delete(old)}Object.assign(v,to);if(i&&old!==next)insert(i,v)}
export function nearCrateDrops(w:World,p:Position,r=1.4):GroundItem[]{
 if(!w.store)return w.drops.filter(v=>v.crate&&distance(v,p)<=r)
 const result:GroundItem[]=[],i=projected.get(w);if(!i)return result
 const x0=Math.floor((p.x-r)/2),x1=Math.floor((p.x+r)/2),y0=Math.floor((p.y-r)/2),y1=Math.floor((p.y+r)/2)
 for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(const q of i.cells.get(x+'/'+y)??[])if(distance(q,p)<=r)result.push(q)
 return result
}
/** Actual placed/raised crate prevents a door being closed through its
 * physical conservative radius, using only nearby already indexed cells. */
export function crateDoorwayFree(w:World,p:{a:{x:number,y:number},b:{x:number,y:number},level:number}){
 if(p.level!==0)return true
 const mid={x:(p.a.x+p.b.x)/2,y:(p.a.y+p.b.y)/2,level:0},r=distance(p.a,p.b)*.5+.54
 return !nearCrateDrops(w,mid,r).some(q=>onGround(q)&&distance2(q,p.a,p.b)<.54**2)
}
export function crateDrop(w:World,root:string){return w.store?projected.get(w)?.ids.get(root):w.drops.find(v=>v.id===root&&v.crate)}
export function crateReserved(w:World,root:string){return !!pairs.get(w)?.has(root)}
function physical(w:World,root:string){const s=w.store,b=s?.roots[root],v=b?.contents.length===1?s?.items[b.contents[0]]:undefined
 return b&&b.kind==='ground'&&b.object==='built-storage'&&!b.unavailable&&b.where&&onGround(b.where)&&v?.definitionId==='home_05'&&v.storage?.kind==='crate'&&!v.bound&&Number.isFinite(v.storage.yaw)?{b,v}:undefined
}
function weight(w:World,b:Root,v:Thing){let x=weights.get(b);if(!x||x.rev!==b.rev){x={rev:b.rev,g:mass(w.store!,v)};weights.set(b,x)}return x.g}
export function crateLook(w:World,b:Root,v:Thing):CrateLook|undefined{
 if(physical(w,b.id)?.v!==v)return
 const p=pairs.get(w)?.get(b.id)
 return {revision:b.rev,massG:weight(w,b,v),grips:[!!p?.ids[0],!!p?.ids[1]]}
}
function syncDrop(w:World,b:Root,v:Thing){const drop=crateDrop(w,b.id);if(drop&&b.where){shiftDrop(w,drop,b.where);drop.crate=crateLook(w,b,v)}}
function local(p:Position,q:Position,yaw:number){const x=p.x-q.x,y=p.y-q.y;return {x:x*Math.cos(yaw)+y*Math.sin(yaw),y:-x*Math.sin(yaw)+y*Math.cos(yaw)}}
export function crateSide(p:Position,drop:GroundItem):1|-1{return local(p,drop,drop.storage!.yaw).x>=0?1:-1}
function atGrip(p:Position,q:Position,yaw:number,side:1|-1){if(!onGround(p)||!onGround(q))return false
 const a=local(p,q,yaw);return a.x*side>=.48&&a.x*side<=.86&&Math.abs(a.y)<=.32
}
function availableActor(w:World,id:string,gripping=false){
 const p=w.players[id];if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||p.wake||p.job||p.packing||p.vital.job||p.vital.drag||p.vital.pressure!==undefined||p.carry.cart||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.push||p.swing||inAnyVehicle(w,id)||!onGround(p)||armPain(p)>=70)return false
 if(w.mobs.some(z=>z.grasp?.target===id||z.grab?.target===id))return false
 if(gripping)return !!p.vital.crateGrip&&(!w.store||w.store.roots['p/'+id+'/hands']?.contents.length===0)
 return !p.vital.crateGrip&&freeHands(p)===2
}
export function crateGripReason(w:World,id:string,drop:GroundItem,side:1|-1){
 const p=w.players[id],look=drop.crate
 if(!look||!p||!availableActor(w,id))return 'Нужны две свободные руки'
 if(!atGrip(p,drop,drop.storage!.yaw,side)||!visible(w,p,drop,false))return 'Встаньте у свободного торца ящика'
 if(look.grips[index(side)])return 'Этот торец уже занят'
 if(p.carry.massG+Math.ceil(look.massG/2)>limit(p))return 'Слишком большой вес даже вдвоём'
 return ''
}
function setGrip(p:Actor,value:CrateGrip){
 // Runtime only: JSON saves and ordinary structured clones don't retain
 // carriers. Public state explicitly projects this actual transient marker.
 Object.defineProperty(p.vital,'crateGrip',{value,enumerable:false,writable:true,configurable:true})
 p.aiming=false;p.vital.revision++
}
function validPair(w:World,pair:Pair){if(!pair.ids.every(Boolean)&&w.t>=pair.until)return false;const found=physical(w,pair.root.id);if(!found||found.b!==pair.root||found.v!==pair.item)return false
 const where=pair.root.where!,yaw=pair.item.storage!.yaw,share=Math.ceil(weight(w,pair.root,pair.item)/2)
 for(let i=0;i<2;i++){const id=pair.ids[i];if(!id)continue
  const p=w.players[id],g=p?.vital.crateGrip,side=i===0?-1:1
  if(!availableActor(w,id,true)||g?.root!==pair.root.id||g.side!==side||!atGrip(p,where,yaw,side)||!visible(w,p,where,false)||p.carry.massG-g.shareG+share>limit(p))return false
 }
 return true
}
function safeCrate(w:World,root:string,from:Position,to:Position){const scene=sceneOf(w);if(!scene||!onGround(from)||!onGround(to)||!traversable(scene,w,from,to,'cart')||nearVanHull(w,to,.45)||w.roadVehicles?.some(v=>roadHullContains(v,to,.45)||roadDoorBlocksMove(v,from,to,.45)))return false
 // Only nearby occupied native crate cells; no scan of world inventory or drops.
 return !nearCrateDrops(w,to,.84).some(q=>q.id!==root&&onGround(q))
}
export function releaseCrateGrip(w:World,id:string,why='Ящик поставлен'){
 const p=w.players[id],g=p?.vital.crateGrip
 if(!p||!g)return false
 const pair=pairs.get(w)?.get(g.root),ids=pair?pair.ids.filter((x):x is string=>!!x):[id]
 if(pair)map(w).delete(g.root)
 for(const actor of ids){const q=w.players[actor];if(q?.vital.crateGrip?.root!==g.root)continue
  delete q.vital.crateGrip;q.vital.revision++;if(w.store?.roots['p/'+actor+'/hands'])refresh(w,actor);if(q.online)notify(w,actor,why)
 }
 if(pair&&w.store?.roots[g.root]===pair.root){touch(w.store,pair.root);syncDrop(w,pair.root,pair.item)}
 return true
}
export function gripCrate(w:World,id:string,root:string,revision:number,side:1|-1){
 const s=w.store,found=physical(w,root),drop=crateDrop(w,root),p=w.players[id]
 if(!s||!found||!drop||found.b.rev!==revision)return 'Ящик изменился · выберите снова'
 const look=crateLook(w,found.b,found.v);if(!look)return 'Ящик недоступен'
 const reason=crateGripReason(w,id,{...drop,crate:look},side);if(reason)return reason
 if(load(s,id)+Math.ceil(look.massG/2)>limit(p))return 'Слишком большой вес даже вдвоём'
 if(!safeCrate(w,root,found.b.where!,found.b.where!))return 'Для переноса нужен свободный проход'
 let pair=map(w).get(root)
 if(pair&&(!validPair(w,pair)||pair.root!==found.b||pair.item!==found.v)){const first=pair.ids.find(Boolean);if(first)releaseCrateGrip(w,first,'Захват прерван');return 'Ящик изменился · выберите снова'}
 if(!pair){pair={root:found.b,item:found.v,ids:[undefined,undefined],until:w.t+300};map(w).set(root,pair)}
 if(pair.ids[index(side)])return 'Этот торец уже занят'
 pair.ids[index(side)]=id;setGrip(p,{root,side,shareG:0,paired:false});touch(s,found.b)
 const paired=pair.ids.every(Boolean),share=paired?Math.ceil(weight(w,found.b,found.v)/2):0
 for(const actor of pair.ids)if(actor){const q=w.players[actor],grip=q.vital.crateGrip!;grip.paired=paired;grip.shareG=share;refresh(w,actor);notify(w,actor,paired?'Держите ящик вместе · двигайтесь в одном направлении':'Держите торец · ждём второго игрока 15 с')}
 syncDrop(w,found.b,found.v);return ''
}
/** Called for an existing actor grip even with zero input, after ordinary
 * bleed/life handling. No group scan when nobody grips. Each player moves
 * only their own body and half of their own valid displacement shifts the
 * real crate. The other actor is never moved by us. */
export function advanceCrateGrip(w:World,id:string,d:Input,speed:number){
 const p=w.players[id],g=p.vital.crateGrip;if(!g)return false
 const pair=pairs.get(w)?.get(g.root)
 if(!pair||!validPair(w,pair)){releaseCrateGrip(w,id,'Захват прерван · ящик поставлен');return true}
 const active=pair.ids.every(Boolean)
 if(!active){if(d.x||d.y)releaseCrateGrip(w,id,'Захват отменён');return true}
 const share=Math.ceil(weight(w,pair.root,pair.item)/2)
 for(const actor of pair.ids)if(actor&&w.players[actor].vital.crateGrip!.shareG!==share){w.players[actor].vital.crateGrip!.shareG=share;refresh(w,actor)}
 p.aiming=false
 if(!d.x&&!d.y)return true
 const scene=sceneOf(w),old=pair.root.where!,yaw=pair.item.storage!.yaw,drop=crateDrop(w,g.root)
 if(!scene||!drop)return true
 const q:Position={x:p.x,y:p.y,level:p.level??0};moveInScene(scene,w,q,d,speed,false,false,d.tiles)
 if(!onGround(q)||nearVanHull(w,q,.32)||q.x===p.x&&q.y===p.y)return true
 const dx=(q.x-p.x)*.5,dy=(q.y-p.y)*.5,to:Position={x:old.x+dx,y:old.y+dy,level:0},probe:Position={...old}
 // Exact same swept cart radius .45m covers all .34×.205m crate corners.
 moveInScene(scene,w,probe,{x:dx,y:dy},Math.hypot(dx,dy)*20,false,true,d.tiles)
 if(!onGround(probe)||distance(probe,to)>1e-7||!safeCrate(w,g.root,old,to))return true
 for(let i=0;i<2;i++){const actor=pair.ids[i]!,at=actor===id?q:w.players[actor],side=i===0?-1:1
  if(!atGrip(at,to,yaw,side)||!visible(w,at,to,false))return true}
 // Same physical root and contents; release provides the durable revision,
 // just like moving existing remains. No rollDrops/world inventory pass.
 p.x=q.x;p.y=q.y;pair.root.where=to;shiftDrop(w,drop,to)
 return true
}
