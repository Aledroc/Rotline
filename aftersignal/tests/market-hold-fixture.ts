import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {defaultRules} from '../survival/model.ts'
import {readyActor} from '../inventory/state.ts'
import {market,marketPreview,marketStock,quote} from '../inventory/market.ts'
import {children,verify} from '../inventory/ledger.ts'
import {inReach,reachables} from '../inventory/access.ts'
import {distance} from '../worldgen/spatial.ts'
/** Use a genuinely generated finite caravan and actual legal workshop
 * stands. Controlled pre-entry skills/credits and peaceful bodies only. */
export function marketHoldFixture(ids:readonly [string,string]=['expert','peer']){
 const diagnostics:unknown[]=[]
 for(const region of ['osm-47.141,9.521~map','osm-47.231,9.546~map']){
  const scene=buildScene(region),w=district(region,scene,defaultRules(region)),s=w.store!,counter=s.roots[market],site=w.sites[2]
  const stands=[{x:site.x,y:site.y,level:0},...[.35,.55,.8,1.05,1.3].flatMap(d=>Array.from({length:16},(_,i)=>({x:site.x+d*Math.cos(i*Math.PI/8),y:site.y+d*Math.sin(i*Math.PI/8),level:0})))].filter(p=>clear(w,p)&&visible(w,p,site,false)&&distance(p,site)<1.4)
  const all=children(s,counter),stock=all.find(v=>v.definitionId==='med_01'&&v.count>=2&&v.count<=5&&quote(s,v,v.count).value<=75)??all.find(v=>['pantry_07','wash_01','power_01','camp_06','snack_01','build_06','salvage_12','utility_07'].includes(v.definitionId)&&v.count>=2&&v.count<=5&&quote(s,v,v.count).value<=75)
  const positions=stands.flatMap(a=>{const b=stands.find(q=>distance(a,q)>.45);return b?[a,b]:[]}).slice(0,2)
  if(positions.length!==2||!site.plan||!stock){diagnostics.push({region,site:site.id,plan:site.plan,stands:stands.length,stock:all.map(v=>[v.definitionId,v.count])});continue}
  w.mobs=[];delete w.population
  const [expert,peer]=ids
  for(const [i,id] of ids.entries()){
   const p=w.players[id]=spawnHero(w,i?'medic':'mechanic',i);Object.assign(p,positions[i],{online:true,marketCredit:100});p.skills.trade={level:i?6:7,xp:0,perks:[]};readyActor(w,id)
   assert(inReach(w,id,site)&&reachables(w,id).allowed.has(stock.id))
  }
  const eligible=marketPreview(s,expert,stock,marketStock(s),{life:w.players[expert].vital.life,credit:100})
  assert.equal(eligible?.reserveUntil,s.market!.arrival+1);assert(verify(s))
  console.log('ROTLINE_ACTUAL_HOLD_FIXTURE '+JSON.stringify({region,plan:site.plan,site:site.id,positions,stock:stock.id,definition:stock.definitionId,count:stock.count,source:stock.source,arrival:s.market!.arrival,price:quote(s,stock,stock.count).value,diagnostics}))
  return {w,s,scene,counter,stock,expert,peer,ids,positions,region}
 }
 throw Error('No actual reachable mapped market with real multi-unit lot '+JSON.stringify(diagnostics))
}
