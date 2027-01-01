import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {createScene,planAt,pointOf,traversable,type Plan,type Position,type Scene} from '../worldgen/scene.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {ground,owned} from '../inventory/actors.ts'
import {issue,children,inside,used,verify} from '../inventory/ledger.ts'
import {definition,waterTypes} from '../inventory/catalog.ts'
import {freshness} from '../inventory/climate.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize,searchable} from '../interiors/supplies.ts'
import {waterReserveScope} from '../survival/water-reserve.ts'
import {conditions} from '../survival/conditions.ts'
import type {World} from '../sim.ts'
import type {Root,Thing} from '../inventory/model.ts'
export const potable=(v:Thing)=>v.fluid&&waterTypes.includes(v.fluid.type)&&v.fluid.quality>=80&&freshness(v)!=='spoiled'?v.fluid.ml:0
export const litresIn=(s:NonNullable<World['store']>,id:string)=>owned(s,id).reduce((n,v)=>n+potable(v),0)
const pos=(x:number,y:number,level=0):Position=>({x,y,level})
function samples(plan:Plan,prefer:Position){const points=[prefer];for(let x=plan.bounds.left+.45;x<plan.bounds.right-.3;x+=.6)for(let y=plan.bounds.bottom+.45;y<plan.bounds.top-.3;y+=.6)points.push(pos(x,y,plan.level));return points.sort((a,b)=>distance(a,prefer)-distance(b,prefer))}
/** Test-only scenario placement in actual unchanged Vaduz OSM geometry. The
 * default imported laundry is single-storey: choose a genuine multilevel
 * mapped building and nearby distinct neighbour to reproduce same-XY bug.
 * Restore uses this same scenario placement; production map stays unchanged. */
export function mappedReserveFixture(ids:readonly string[]=['p','q','r','s']){
 const raw=buildScene('osm-47.141,9.521~map'),probe=district(raw.map.header.id,raw)
 const candidates=[['osm/way/1057687814','osm/way/243055710',1150.5,817.4,1150.7,823.4],['osm/way/1057614980','osm/way/1057614981',731.8,214.9,734.9,209],['osm/way/1058147772','osm/way/243055707',1163,971.3,1167.8,966.5]] as const
 let selected:{home:Plan,upper:Plan,neighbour:Plan,at:Position,above:Position,near:Position,outside:Position,door:Position}|undefined
 for(const [a,b,x,y,nx,ny] of candidates){
  const home=raw.plans.get(a+'@0/0/0'),upper=raw.plans.get(a+'@1/0/0'),neighbour=raw.plans.get(b+'@0/0/0');if(!home||!upper||!neighbour)continue
  const entry=home.entry&&raw.byEntry.get(home.entry);if(!entry)continue
  const mid=pointOf(entry),normal=leftNormal(axis(entry.a,entry.b)),outside=[home.approach&&{...home.approach,level:0},...[-1,1].flatMap(sign=>[1.2,1.8,2.4].map(d=>({...offset(mid,normal,d*sign),level:0})))].find(p=>p&&clear(probe,p)&&!planAt(raw,p));if(!outside)continue
  const neighbors=samples(neighbour,pos(nx,ny)).filter(p=>planAt(raw,p)?.id===neighbour.id&&clear(probe,p))
  for(const at of samples(home,pos(x,y))){
   const above={...at,level:1};if(planAt(raw,at)?.id!==home.id||planAt(raw,above)?.id!==upper.id||!clear(probe,at)||!clear(probe,above))continue
   const near=neighbors.find(p=>distance(p,at)<7.8);if(!near)continue
   selected={home,upper,neighbour,at,above,near,outside,door:{...mid,level:0}};break
  }
  if(selected)break
 }
 assert.ok(selected,'actual mapped ground/upper and neighbor within old radius8');const {home,at,above,near,outside,door}=selected
 const designated={...raw.map.places[0],...at,plan:home.id,door,outside},scene=createScene({...raw.map,places:[designated,...raw.map.places.slice(1)]},undefined,raw.interiorVersion),w=district(scene.map.header.id,scene);w.mobs=[];delete w.settlement.day
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,'mechanic',i);Object.assign(p,[at,above,near,outside][i],{online:true});readyActor(w,id)
 }
 assert.ok([at,above,near,outside].every(p=>clear(w,p)),'actual mapped physical positions remain clear');assert.equal(planAt(scene,at)?.id,home.id);assert.equal(planAt(scene,above)?.id,selected.upper.id);assert.equal(planAt(scene,near)?.id,selected.neighbour.id);assert.ok(distance(at,near)<8&&distance(at,above)===0)
 const scope=waterReserveScope(w);assert.ok(scope.at(at)&&scope.at(outside)&&!scope.at(above)&&!scope.at(near));const s=w.store!
 const base=ground(s,at,'Физический запас этажа'),staging=ground(s,outside,'Вода у входа'),up=ground(s,above,'Другой этаж'),neighbor=ground(s,near,'Соседнее здание')
 issue(s,base,'drink_01');for(let i=0;i<2;i++)issue(s,staging,'drink_01');for(let i=0;i<4;i++)issue(s,up,'drink_01');for(let i=0;i<3;i++)issue(s,neighbor,'drink_01');const dirty=issue(s,base,'drink_01');dirty.fluid!.quality=20
 const floor=floorOf(scene,home)!;assert.ok(floor);let opened:Root|undefined,unknown:Root|undefined
 for(const v of floor.fixtures.filter(searchable)){
  if(w.geo!.changes[v.id]?.broken||v.key)continue
  for(const r of materialize(w,floor,v)){
   if(used(s,r)+definition('drink_01').volumeMl>r.capacityMl)continue
   if(!opened){opened=r;r.opened=true;r.open=true;issue(s,r,'drink_01')}
   else if(!unknown){unknown=r;issue(s,r,'drink_01');break}
  }
  if(opened&&unknown)break
 }
 assert.ok(opened&&unknown&&!unknown.opened&&scope.stored(opened)&&!scope.stored(unknown));s.base.water=2000
 const expectedStored=[base,staging,opened].reduce((n,r)=>n+inside(s,r).reduce((m,v)=>m+potable(v),0),0),expectedCarried=litresIn(s,ids[0])+litresIn(s,ids[3])
 assert.ok(verify(s));return {w,world:w,scene,s,selected,base,staging,up,neighbor,opened,unknown,expectedStored,expectedCarried,ids}
}
/** Canonical actual game-generated hot island, no climate override. Four
 * physical participants, two at the real base anchor, one at the actual
 * entrance staging and one remote. Native heat states predate the playtest. */
export function hotReserveFixture(ids:readonly string[]=['p','q','r','s']){
 const scene=buildScene('51.5,-0.13~island'),w=district(scene.map.header.id,scene);w.mobs=[];delete w.settlement.day
 const home=w.sites[0],scope=waterReserveScope(w),anchor=home.outside!;assert.ok(anchor);assert.ok(conditions(w).tempC>30)
 const around=(p:Position,distances:number[])=>[pos(p.x,p.y,p.level??0),...distances.flatMap(r=>Array.from({length:16},(_,i)=>pos(p.x+Math.cos(i*Math.PI/8)*r,p.y+Math.sin(i*Math.PI/8)*r,p.level??0)))],inside=around(home,[.35,.55,.8,1.1,1.5]).filter(p=>clear(w,p)&&planAt(scene,p)?.id===home.plan&&distance(p,home)<1.9&&visible(w,p,home,false))
 const first=inside[0],second=inside.find(p=>distance(p,first)>.5),stage=around({...anchor,level:0},[.6,1.2,2,3]).find(p=>clear(w,p)&&!planAt(scene,p)&&scope.at(p)),remote=around({...anchor,level:0},[12,16,20,25]).find(p=>clear(w,p)&&!planAt(scene,p)&&!scope.at(p)&&distance(p,anchor)>10);assert.ok(first&&second&&stage&&remote)
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,'mechanic',i);Object.assign(p,[first,second,stage,remote][i],{online:true,water:100});p.vital.heat=[40,35,55,65][i];readyActor(w,id)
 }
 const s=w.store!,base=ground(s,first,'Питьевой запас базы'),outside=ground(s,stage,'Вода у входа'),away=ground(s,remote,'Дальний запас'),bottles=Array.from({length:3},()=>issue(s,base,'drink_01'));for(let i=0;i<2;i++)issue(s,outside,'drink_01');for(let i=0;i<4;i++)issue(s,away,'drink_01');const dirty=issue(s,base,'drink_01');dirty.fluid!.quality=20;s.base.water=2000
 const expectedStored=2500,expectedCarried=ids.slice(0,3).reduce((n,id)=>n+litresIn(s,id),0),expectedMl=expectedStored+expectedCarried+s.base.water;assert.ok(verify(s))
 return {w,world:w,scene,s,ids,base,outside,away,bottles,expectedStored,expectedCarried,expectedMl}
}
