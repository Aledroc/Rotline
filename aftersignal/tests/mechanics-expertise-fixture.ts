import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {rootOf,touch,verify} from '../inventory/ledger.ts'
import {roadElectricalReach,roadElectricalServiceView} from '../inventory/road-electrical-service.ts'
/** Actual independent existing mapped vehicle access. The two starting
 * skill levels and portable worn spare/tool are explicitly controlled test
 * save inputs; no car layout, installed hardware or stock is fabricated. */
export function mechanicsFixture(ids:readonly [string,string]){
 const {world:w,scene,first,second}=roadElectricalFixture(ids),s=w.store!;delete w.population
 const actors=[first,second].map((row,i)=>{
  const p=w.players[row.id],part=grant(w,row.id,'auto_04')!,tool=grant(w,row.id,'tools_02')!,installed=roadElectricalPart(s,row.v,'starter')!
  p.skills.mechanics={level:i?7:6,xp:0,perks:[]};part.durability=25;tool.durability=80;touch(s,part,tool);refresh(w,row.id)
  assert(rootOf(s,part).owner===row.id&&rootOf(s,tool).owner===row.id&&roadElectricalReach(w,row.id,row.v)&&!roadElectricalServiceView(w,row.id));assert(part.id!==installed.id)
  return {...row,p,part,tool,installed}
 })
 assert(actors.length===2&&verify(s));console.log('ROTLINE_ACTUAL_MECHANICS_FIXTURE '+JSON.stringify(actors.map(a=>({id:a.id,car:a.v.id,kind:a.v.kind,point:a.service,level:a.p.skills.mechanics.level,part:a.part.id,tool:a.tool.id,installed:a.installed.id,installedResource:a.installed.durability}))))
 return {w,s,scene,a:actors[0],b:actors[1]}
}
