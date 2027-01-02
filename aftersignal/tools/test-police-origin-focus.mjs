import assert from 'node:assert/strict'
import {policeOrigin,populate} from '../infected/origin.ts'
import {populate as oldPopulate} from '../infected/origin-parent-police.ts'
import {policeOriginFixture,ids} from '../tests/police-origin-fixture.ts'
import {stream,distance} from '../worldgen/spatial.ts'
import {bindScene} from '../worldgen/scene.ts'
import {populationStep} from '../infected/population.ts'
import {restore} from '../persistence.ts'
import {inside,verify} from '../inventory/ledger.ts'
import {originOutfit} from '../infected/art.ts'
const f=policeOriginFixture(),{world:w,scene,route,group,uid}=f
for(const [v,role] of [[0,'officer'],[.649999,'officer'],[.65,'visitor'],[.849999,'visitor'],[.85,'technician'],[.999999,'technician']])assert.equal(policeOrigin(v),role)
function clone(seed){
 const state=structuredClone(w);delete state.population;bindScene(state,scene);state.store.seed=seed;return state
}
function pair(seed,place){
 const a=clone(seed),b=clone(seed),old={...route.point,hp:100,cool:0},now={...old}
 oldPopulate(a,old,place);populate(b,now,place)
 assert.equal(old.uid,now.uid);assert.equal(old.lootRoot,now.lootRoot);assert.equal(old.form,now.form)
 return {a,b,old,now}
}
const unchanged=[],changed=[]
for(const seed of Array.from({length:24},(_,i)=>'q21-police-parity-'+i)){
 const roll=stream(seed,'infected',uid)(),x=pair(seed,3)
 if(roll<.85){assert.deepEqual(x.now,x.old);assert.deepEqual(x.b.store,x.a.store);unchanged.push({roll,role:x.now.origin})}
 else{assert.equal(x.old.origin,'visitor');assert.equal(x.now.origin,'technician');assert.equal(originOutfit(x.now.origin),'technician');assert(inside(x.b.store,x.b.store.roots[x.now.lootRoot]).some(v=>v.definitionId==='wear_09'));changed.push({roll,old:x.old.origin,now:x.now.origin})}
}
assert(unchanged.some(v=>v.role==='officer')&&unchanged.some(v=>v.role==='visitor')&&changed.length)
for(const place of [2,4,'resident','shopper']){const p=pair(f.seed,place);assert.deepEqual(p.now,p.old);assert.deepEqual(p.b.store,p.a.store)}
const materialized=pair(f.seed,3);materialized.a.mobs=[materialized.old];const oldRoot=materialized.old.lootRoot,oldItems=[...materialized.a.store.roots[oldRoot].contents];const loadedOld=restore(JSON.parse(JSON.stringify(materialized.a)),w.region,scene)
assert.equal(loadedOld.mobs[0].origin,'visitor');assert.equal(loadedOld.mobs[0].lootRoot,oldRoot);assert.deepEqual(loadedOld.store.roots[oldRoot].contents,oldItems)
// The actual reserve slot at a true mapped police service room materializes
// through the existing population step, with its one native RNG draw.
w.t=5;populationStep(w,new Map([[ids[0],{x:0,y:0,run:false,slow:false,nativeLivingView:true}]]))
assert.deepEqual(group.pending,[]);assert.equal(w.mobs.length,1);const z=w.mobs[0],root=z.lootRoot,items=inside(w.store,w.store.roots[root])
assert.equal(z.uid,uid);assert.equal(z.origin,'technician');assert.equal(z.form,'ordinary');assert.equal(distance(z,route.point),0)
assert(items.some(v=>v.definitionId==='wear_09')&&items.some(v=>['tools_02','power_06','tools_06'].includes(v.definitionId)));assert(items.every(v=>!v.keyOwner),'new technical role never receives fictional police key')
verify(w.store)
const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene),body=restored.mobs[0]
assert.equal(body.uid,uid);assert.equal(body.origin,'technician');assert.equal(body.lootRoot,root);assert.deepEqual(restored.store.roots[root].contents,w.store.roots[root].contents);assert.deepEqual(restored.population.groups[group.id].pending,[])
console.log('ROTLINE_Q21_POLICE_ROLE_FOCUS '+JSON.stringify({plan:f.plan,zone:route.zone,kind:route.kind,point:route.point,draw:f.roll,take:f.take,category:f.category,uid,unchanged:unchanged.length,changed:changed.length,otherRolesExact:4,oldMaterialized:'visitor',newActual:'technician',items:items.map(v=>[v.id,v.definitionId]),sameRoot:true,actualReserve:true}))
