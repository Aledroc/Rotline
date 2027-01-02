import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {defaultRules} from '../survival/model.ts'
import {readyActor} from '../inventory/state.ts'
import {forageSource,forageOffer,forageCycle} from '../inventory/forage.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'
/** Exact actual points from read-only OSM preflight; no post-entry teleport,
 * no authored source or new geometry. Skills and optional saved clock are
 * controlled fixtures, not a claim of naturally earned skills. */
export function natureFixture(ids:readonly [string,string]=['expert','novice'],kind:'fresh_15'|'fresh_16'='fresh_15',nearBoundary=false){
 const region='osm-47.141,9.521~map',scene=buildScene(region),w=district(region,scene,defaultRules(region)),s=w.store!,source=forageSource(scene,kind==='fresh_15'?'212,34':'214,20')!
 assert(source&&source.definition===kind&&source.mask==='osm/relation/1690526#0/0')
 w.mobs=[];delete w.population
 if(nearBoundary){const next=forageCycle(source,w.t).next;w.t=(next>900?next:next+source.period)-900}
 const [expert,novice]=ids,positions=[{x:source.point.x+.66,y:source.point.y,level:0},{x:source.point.x+.66*Math.cos(3*Math.PI/8),y:source.point.y+.66*Math.sin(3*Math.PI/8),level:0}]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i?'mechanic':'ranger',i);Object.assign(p,positions[i],{online:true});p.skills.nature={level:i?2:7,xp:0,perks:[]};readyActor(w,id)
  assert(clear(w,p)&&visible(w,p,source.point,false)&&distance(p,source.point)<1.4)
 }
 const a=forageOffer(w,expert)!,b=forageOffer(w,novice)!
 assert(a&&!a.reason&&b&&!b.reason&&a.subject===b.subject&&a.label!==b.label&&a.tool&&b.tool===undefined&&verify(s))
 console.log('ROTLINE_ACTUAL_NATURE_FIXTURE '+JSON.stringify({region,source,positions,start:w.t,next:forageCycle(source,w.t).next,expert:a,novice:b}))
 return {w,s,scene,source,expert,novice,ids,positions,region}
}
