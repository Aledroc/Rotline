import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,move,type Mob,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {populate} from '../infected/origin.ts'
import {streetsOf,nextSurface,type Track} from '../worldgen/transport.ts'
import {allowed,type Lane} from '../worldgen/roads.ts'
import {axis,offset,leftNormal,intersects,lerp} from '../worldgen/shape.ts'
import {waterAt,traversable,planAt,type Scene,type Position} from '../worldgen/scene.ts'
import {around,byId,cellId,distance} from '../worldgen/spatial.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {weatherAt} from '../survival/weather.ts'
const land=(lane:Lane)=>!lane.level&&!lane.bridge&&!lane.tunnel&&lane.za===0&&lane.zb===0&&lane.foot
export const sameDeck=(a:Position,b:Position)=>(a.track?.deck??0)===(b.track?.deck??0)&&(a.level??0)===(b.level??0)
export function physicalStep(w:World,scene:Scene,p:Position,target:Position,speed=1.35){
 const before={...p,track:p.track&&{...p.track}},dx=target.x-p.x,dy=target.y-p.y;move(w,p,{x:dx,y:dy},speed)
 const d=distance(before,p);assert.ok(d<=speed/20+1e-6,'one native fixed step');assert.ok(d===0||!waterAt(scene,p,.31)||!!p.track,'never walk on water without an actual deck')
 if(d&&before.track?.lane!==p.track?.lane){const received=nextSurface(scene,w,before,p,false);assert.equal(received?.lane,p.track?.lane,'deck changes only via existing native transition');assert.equal(received?.deck,p.track?.deck)}
 return d
}
/** Test-only geometric selection from the actual bundled OSM snapshot. The
 * original foot bridge and BOTH actual connected ground streets must pass a
 * genuine movement-kernel walk first. No synthetic river/road/warp. */
export function actualBridge(w:World,scene:Scene){
 const graph=streetsOf(scene),prefer=['osm/way/1031290332/1','osm/way/1323867326/1','osm/way/675866548/1','osm/way/75786142/1','osm/way/1409974808/1'],roads=graph.lanes.filter(l=>l.bridge&&l.foot&&l.za===0&&l.zb===0&&l.meters>=6&&l.meters<=20&&l.width>=1.5).sort((a,b)=>(prefer.indexOf(a.id)<0?999:prefer.indexOf(a.id))-(prefer.indexOf(b.id)<0?999:prefer.indexOf(b.id))||byId(a,b))
 for(const lane of roads){if(!waterAt(scene,lerp(lane.a,lane.b,.5),.05))continue
  const options=(end:'a'|'b')=>{const key=end==='a'?lane.from:lane.to,at=lane[end],others=(graph.adj.get(key)??[]).filter(l=>l!==lane&&land(l)&&l.meters>2)
   return others.flatMap(l=>{const other=l.from===key?l.b:l.a,u=axis(at,other);return [2,3.2,1.4].filter(d=>d<l.meters-.1).map(d=>({p:{...offset(at,u,d),level:0},approach:{...offset(at,u,.7),level:0},road:l}))}).filter(v=>clear(w,v.p)&&clear(w,v.approach)&&!planAt(scene,v.p)&&traversable(scene,w,v.p,v.approach))}
  for(const a of options('a'))for(const b of options('b')){
   if(traversable(scene,w,a.p,b.p)||!traversable(scene,w,a.p,lane.a)||!traversable(scene,w,lane.b,b.p))continue
   const heard=hear(w,{...b.p,seq:0,t:w.t,type:'noise',radius:38},a.p,true);if(!heard||heard.gate||distance(heard,b.p)>1e-6)continue
   const probe:Position={...a.p};let entered=false,mid:Position|undefined,ok=true
   for(const target of [{...lane.a,level:0},{...lane.b,level:0},b.p])for(let i=0;i<600&&distance(probe,target)>.10;i++){
    const moved=physicalStep(w,scene,probe,target);if(!moved){ok=false;break}if(probe.track?.lane===lane.id){entered=true;if(!mid&&distance(probe,lerp(lane.a,lane.b,.5))<.45)mid={...probe,track:{...probe.track}}}
   }
   if(!ok||!entered||!mid||probe.track||distance(probe,b.p)>.2)continue
   return {lane,start:a.p,end:b.p,entry:lane.a,exit:lane.b,startRoad:a.road,endRoad:b.road,mid}
  }
 }
 assert.fail('No actual OSM pedestrian water bridge with both dry, native connected approaches')
}
export function bridgeFixture(ids:readonly string[]=['target','peer'],count=2){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[];delete w.settlement.day;let found=false
 for(let t=20000;t<720000;t+=500){const minute=(1100+t/50)%1440;if(minute>590&&minute<920&&[0,500].every(d=>weatherAt(t+d,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart).rain===0)){w.t=t;found=true;break}}assert.ok(found)
 const bridge=actualBridge(w,scene),walk=axis(bridge.start,bridge.entry),side=leftNormal(walk),far=axis(bridge.exit,bridge.end),sideFar=leftNormal(far)
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i?'medic':'mechanic',i);let at=bridge.end
  if(i)at=[offset(bridge.end,sideFar,.75),offset(bridge.end,sideFar,-.75),offset(bridge.end,far,.75),bridge.end].map(q=>({...q,level:0})).find(q=>clear(w,q)&&traversable(scene,w,bridge.end,q))??bridge.end
  Object.assign(p,at,{level:0,track:undefined,online:true});readyActor(w,id)
 }
 const groups:NonNullable<World['population']>['groups']={},bodies:Mob[]=[]
 for(let i=0;i<count;i++){
  // Physically legal near-bank starts; crowd overlap intentionally compressed
  // only for the 120-body bounded profile, never spawn through water.
  const at=[offset(offset(bridge.start,side,i%2===0?.34:-.34),walk,-Math.floor(i/2)%5*.18),bridge.start].map(q=>({...q,level:0})).find(q=>clear(w,q)&&traversable(scene,w,q,bridge.entry))!
  const body:Mob={...at,hp:100,cool:0,form:'ordinary',sight:{yaw:Math.atan2(bridge.end.y-at.y,bridge.end.x-at.x),progress:{}}},cell=cellId(at),g=groups[cell]??={id:cell,cell,kind:'residential',budget:0,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
  body.populationGroup=cell;body.populationSlot=g.budget++;populate(w,body,i%3===0?'shopper':'resident');body.form='ordinary';bodies.push(body)
 }
 w.mobs=bodies;w.population={version:1,groups,last:w.t};const source={...bridge.end,level:0};emit(w,{...source,type:'noise',radius:38,t:w.t});assert.ok(bodies.every(m=>{const a=hear(w,w.events.at(-1)!,m,true);return a&&distance(a,source)<1e-6&&!a.gate}),'actual direct audible source across legitimate open bridge')
 return {w,world:w,scene,bridge,bodies,ids,source}
}
