import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {caravan,market,quote} from '../inventory/market.ts'
import {children,consume} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'

/** A deterministic real caravan shipment in a genuine playable training
 * district. This isolated pre-save deliberately clears its initial test
 * shipment then invokes the existing daily arrival, not a mock trade table. */
export function quantityFixture(ids:readonly string[]=['p','q']){
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];delete w.settlement.day
 const s=w.store!,counter=s.roots[market];for(const v of children(s,counter))assert.ok(consume(s,v,v.count))
 s.seed='market-quantity-0';s.market={arrival:-1,cash:0,trades:0,relation:0};w.t=0;caravan(w)
 const stock=children(s,counter).find(v=>v.definitionId==='med_01'&&v.count===4)!;assert.ok(stock)
 assert.equal(stock.source,'shipment/0');assert.equal(quote(s,stock).value,12);assert.equal(quote(s,stock,3).value,35)
 const site=w.sites[2],choices=[{x:site.x,y:site.y,level:0},...[.35,.55,.8,1.05,1.3].flatMap(d=>Array.from({length:16},(_,i)=>({x:site.x+d*Math.cos(i*Math.PI/8),y:site.y+d*Math.sin(i*Math.PI/8),level:0})))].filter(p=>clear(w,p)&&visible(w,p,site,false)&&distance(p,site)<1.4)
 const positions:typeof choices=[]
 for(const [i,id] of ids.entries()){
  const at=choices.find(p=>positions.every(q=>distance(p,q)>.3));assert.ok(at,'actual reachable market stand');positions.push(at)
  const p=w.players[id]=spawnHero(w,i?'mechanic':'medic',i);Object.assign(p,at,{online:true,marketCredit:100});readyActor(w,id)
 }
 return {w,world:w,scene,s,counter,stock,ids,positions}
}
