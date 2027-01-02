import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {canTipTable} from '../interiors/table-work.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {planAt,traversable,type Plan,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {issue,rootOf,verify} from '../inventory/ledger.ts'
import {materialize} from '../interiors/supplies.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
/** Bounded selection of a genuine existing living-room table and two legal
 * stands. Only the pre-entry finite test goods/peaceful save are controlled. */
export function tableFixture(ids:string[]){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene),s=w.store!,[owner,peer]=ids
 w.mobs=[];const residential=new Set(['house','detached','apartments','terrace'])
 const anchor=scene.plans.get('osm/way/331295228@0/0/0')?.anchor??w.sites[0]
 const plans=[...scene.plans.values()].filter(p=>p.level===0&&p.usable&&p.id!==w.sites[0].plan&&residential.has(p.uses[0]?.kind??p.kind)).sort((a,b)=>distance(a.anchor,anchor)-distance(b.anchor,anchor)||a.id.localeCompare(b.id)).slice(0,48)
 let found:{plan:Plan,f:Interior,table:Fixture,a:Position,b:Position}|undefined
 scan:for(const plan of plans){const f=floorOf(scene,plan);if(!f)continue
  for(const table of f.fixtures.filter(v=>canTipTable(f,v))){
   const points=[table.stand,...[.35,.55,.75,.9].flatMap(radius=>Array.from({length:16},(_,i)=>({x:table.stand.x+radius*Math.cos(i*Math.PI/8),y:table.stand.y+radius*Math.sin(i*Math.PI/8),level:0})))]
   const legal=points.filter(q=>clear(w,q)&&planAt(scene,q)?.id===plan.id&&zoneAt(f,q).id===table.room&&nearbyFixtures(w,q).includes(table)&&traversable(scene,w,q,table.stand,'hand')&&visible(w,q,table.stand,false)&&distance(q,table.stand)<=1.4)
   // Two actual legal distinct stand points, at least .65m apart, both
   // safely inside the original real room. Prefer natural front stands.
   const pairs=legal.flatMap(a=>legal.filter(b=>distance(a,b)>=.65&&visible(w,a,b,false)).map(b=>({a,b,score:distance(a,table.stand)+distance(b,table.stand)}))).sort((a,b)=>b.score-a.score)
   if(pairs.length&&clear(w,table.stand)){found={plan,f,table,a:pairs[0].a,b:pairs[0].b};break scan}
  }
 }
 assert(found,'actual ordinary movable-form table with two legal stands in bounded mapped residential region')
 const {plan,f,table,a,b}=found
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id);Object.assign(w.players[id],i?b:a)}
 const [surface,drawer]=materialize(w,f,table),goods=grant(w,peer,'paper_01')!,extra=grant(w,peer,'paper_05')!
 assert(rootOf(s,goods).owner===peer&&rootOf(s,extra).owner===peer)
 // The drawer remains unopened. If the seed's actual drawer is empty,
 // put one finite test-save object there before entry to prove privacy.
 const originalDrawer=drawer.contents.slice();if(!drawer.contents.length)issue(s,drawer,'paper_05',1,w.t)
 updateCarry(w);assert(ids.every(id=>w.players[id].carry.hands===0));assert(verify(s))
 console.log('ROTLINE_ACTUAL_TABLE_FIXTURE '+JSON.stringify({plan:plan.id,table:table.id,stand:table.stand,a,b,surface:surface.contents,drawer:drawer.contents,originalDrawer,goods:goods.id,extra:extra.id}))
 return {w,s,scene,plan,f,table,surface,drawer,goods,extra,owner,peer}
}
