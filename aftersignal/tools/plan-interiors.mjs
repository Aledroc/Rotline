import assert from 'node:assert/strict'
import {prepareBuilding,inspectLayout,layoutMap} from '../interiors/layout.ts'
import {overview} from '../worldgen/generate.ts'

/** Imports can spend seconds proving paths on the most complex shapes. Store only
 * a per-floor attempt number, never a hand-edited layout or the contents of a cabinet. */
export function preflight(scene,issues){
 const {map:m}=scene,{groups,context}=layoutMap(scene)
 const totals={approved:0,rooms:0,fixtures:0,compact:0,missing:0,tenants:0,attempts:0}
 const required=new Set(m.places.map(s=>s.plan).filter(Boolean))
 const missing=(p,kind,reason)=>{
  issues.push({id:p.id,cause:reason,area:p.area})
  if(!kind||kind==='unknown'||kind==='abandoned')return
  m.missing.push({x:p.anchor.x,y:p.anchor.y,kind,level:p.level})
 }
 for(const plans of groups.values()){
  const results=prepareBuilding(plans,context)
  const complete=results.every(r=>r.floor)
  for(const {plan:p,floor:f,errors} of results){
   if(!f){
    assert.ok(!required.has(p.id),'Не размещена обязательная функция '+p.id)
    if(p.usable){
     missing(p,p.uses[0]?.kind,errors.at(-1)?.cause??'Нет пригодного помещения')
     totals.missing++
    }
    continue
   }
   totals.approved++
   totals.rooms+=f.zones.length
   totals.fixtures+=f.fixtures.length
   totals.compact+=Number(f.simplified)
   totals.attempts+=f.attempt+1
   if(complete&&!f.legacyFallback)p.layout={version:scene.interiorVersion,attempt:f.attempt}
   for(const ref of f.unplaced){
    missing(p,p.uses.find(u=>u.ref===ref)?.kind,'Не хватает места для секции '+ref)
    totals.tenants++
   }
   if(required.has(p.id)){
    assert.equal(f.primary,p.id)
    if(p.id===context.home)assert.ok(f.fixtures.some(v=>v.binding==='bed'))
    if(p.id===context.clinic)assert.ok(f.fixtures.some(v=>v.binding==='case'))
    required.delete(p.id)
   }
  }
 }
 assert.equal(required.size,0)
 m.header.missing=m.missing.length
 m.overview=overview(m)
 return totals
}

/** The runtime must recreate the same geometry after compact coordinates and JSON transport. */
export function verifyInteriors(scene,totals){
 let approved=0,rooms=0,fixtures=0,compact=0
 for(const p of scene.map.plans){
  const {floor:f}=inspectLayout(scene,p)
  if(p.layout?.version===scene.interiorVersion&&!f?.legacyFallback)assert.equal(f?.attempt,p.layout.attempt,p.id)
  if(!f)continue
  approved++
  rooms+=f.zones.length
  fixtures+=f.fixtures.length
  compact+=Number(f.simplified)
 }
 assert.deepEqual({approved,rooms,fixtures,compact},
  {approved:totals.approved,rooms:totals.rooms,fixtures:totals.fixtures,compact:totals.compact})
}
