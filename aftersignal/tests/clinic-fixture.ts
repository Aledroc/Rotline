import assert from 'node:assert/strict'
import type {World} from '../sim.ts'
import {clear,visible,dist} from '../sim.ts'
import {updateCampaign,serviceNames,hour} from '../campaign.ts'
import {clinicReach} from '../community/clinic.ts'
import {grant,owned} from '../inventory/actors.ts'
import {touch} from '../inventory/ledger.ts'
import {definition} from '../inventory/catalog.ts'
import {install,takeSite,putCase} from '../inventory/state.ts'

/** Actual route after the cold-lot loss; existing battery/services already
 * restored by real inventory mechanisms. No donated supplies or healed
 * characters in the initial fixture. */
export function clinicFixture(w:World,ids:[string,string]){
 const s=w.store!,[a,b]=ids
 const battery=grant(w,a,'power_05')
 battery.charge=500;touch(s,battery)
 assert.equal(install(w,a,battery),'')
 assert.ok(takeSite(w,a,4,true))
 const sample=s.items[s.equipment.sample]
 assert.ok(sample)
 sample.warm=definition(sample.definitionId).life*hour;touch(s,sample)
 assert.ok(putCase(w,a)&&w.spoiled,'existing physical cold lot lost and returned')
 w.sent=w.fridge=w.radio=true
 w.campaign.antenna=true;w.campaign.supplies=3;w.campaign.aid=false
 w.t=4*hour
 updateCampaign(w)
 const clinic=w.campaign.clinic
 assert.ok(clinic&&!clinic.openedAt)
 assert.ok(!serviceNames(w).includes('Помощь'))
 const {where}=clinic,positions:Array<{x:number,y:number,level:number}>=[]
 for(const r of [1.15,.85])for(let i=0;i<8;i++){
  const p={x:where.x+Math.cos(i*Math.PI/4)*r,y:where.y+Math.sin(i*Math.PI/4)*r,level:where.level??0}
  if(clear(w,p)&&clinicReach(w,p)&&visible(w,where,p,false)&&positions.every(q=>dist(p,q)>.7))positions.push(p)
 }
 assert.ok(positions.length>=2,'real reachable positions on the actual clinic floor')
 const water=owned(s,a,'drink_01')[0]??grant(w,a,'drink_01')
 const dressing=grant(w,b,'med_01')
 for(const [i,id] of ids.entries()){
  const hero=w.players[id]
  Object.assign(hero,positions[i])
  hero.vital.syndrome={at:0,symptoms:w.t,end:24*hour,strict:false,zone:2}
  hero.fever=12
 }
 return {clinic,water,dressing,battery}
}
