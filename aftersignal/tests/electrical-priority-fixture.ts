import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,action,loadWatts} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {distance} from '../worldgen/spatial.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'
import {defaultRules} from '../survival/model.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {beginInventory,advanceInventory,ref} from '../inventory/commands.ts'
import {bin,rootOf,touch,verify} from '../inventory/ledger.ts'
/** Actual existing mapped main-binding site. Two legal same-floor stances,
 * controlled finite starting source and skills; install/toggle through the
 * unchanged real command path. No new or edited geography. */
export function priorityFixture(ids:readonly [string,string],charge=60){
 const diagnostics:unknown[]=[]
 for(const region of ['osm-47.141,9.521~map','osm-47.231,9.546~map']){
  const scene=buildScene(region),w=district(region,scene,defaultRules(region)),base=w.sites[0],plan=scene.plans.get(base.plan??''),f=floorOf(scene,plan),node=f?.fixtures.find(v=>v.binding==='main'&&v.id===f.id)
  if(!plan||!f||!node){diagnostics.push({region,plan:plan?.id,reason:'no actual main binding'});continue}
  w.mobs=[];delete w.population
  const all=[node.stand,...[.25,.4,.55,.72,.9].flatMap(radius=>Array.from({length:16},(_,i)=>({x:node.stand.x+radius*Math.cos(i*Math.PI/8),y:node.stand.y+radius*Math.sin(i*Math.PI/8),level:node.level})))]
  const good=all.filter(q=>clear(w,q)&&planAt(scene,q)?.id===plan.id&&zoneAt(f,q).id===node.room&&nearbyFixtures(w,q).includes(node)&&distance(q,base)<=1.4&&visible(w,q,base,false))
  let pair:{a:Position,b:Position}|undefined
  for(const a of good)for(const b of good)if(distance(a,b)>=.65&&traversable(scene,w,a,b,'walk')){pair={a,b};break}
  if(!pair){diagnostics.push({region,plan:plan.id,node:node.id,reason:'no two genuine reachable points',good:good.length,stand:node.stand,base:{x:base.x,y:base.y}});continue}
  const [expert,novice]=ids,s=w.store!
  for(const [i,id] of ids.entries()){
   const p=w.players[id]=spawnHero(w,i?'mechanic':'electrician',i);readyActor(w,id);Object.assign(p,i?pair.b:pair.a);p.skills.electrical={level:i?3:7,xp:0,perks:[]}
  }
  const source=grant(w,expert,'power_05')!;source.charge=charge;touch(s,source);refresh(w,expert);assert(rootOf(s,source).owner===expert)
  const c={v:1,type:'UseItem',commandId:'priority-fixture-source',inputSeq:1,from:ref(bin(s,source.parent)!),itemId:source.id,itemRev:source.rev} as const
  assert.equal(beginInventory(w,expert,c),undefined,'actual source installation begins at current native main')
  w.t=w.players[expert].packing!.until;assert.equal(advanceInventory(w,expert,false)?.code,'OK','actual same finite source installed')
  assert(w.power&&w.charge===charge&&s.equipment.power_05===source.id&&s.items[source.id].parent==='home/power')
  for(const key of ['Digit1','Digit2','Digit3'])action(w,expert,key,{x:0,y:0})
  assert(w.fridge&&w.radio&&w.lamps&&loadWatts(w)===72&&verify(s))
  console.log('ROTLINE_ACTUAL_PRIORITY_FIXTURE '+JSON.stringify({region,plan:plan.id,node:node.id,nodeKind:node.kind,base:base.id,stand:node.stand,a:pair.a,b:pair.b,source:source.id,charge:w.charge,load:loadWatts(w),candidateProof:diagnostics}))
  return {w,s,scene,plan,f,node,expert,novice,source,region}
 }
 throw Error('No actual mapped main circuit with legitimate two-player access '+JSON.stringify(diagnostics))
}
