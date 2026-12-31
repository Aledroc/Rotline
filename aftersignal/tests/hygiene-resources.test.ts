import {test} from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {roomOptions,useRoom,workRoom} from '../interiors/actions.ts'
import {change} from '../worldgen/scene.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,owned} from '../inventory/actors.ts'
import {verify,touch} from '../inventory/ledger.ts'
import {care} from '../inventory/care.ts'
import {washItemMl} from '../inventory/hygiene.ts'
test('sink, exact item water and soap, body soap and towel distinct; no free wash or resource loss on failed check',()=>{
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];w.players.a=spawnHero(w,'mechanic');const p=w.players.a;Object.assign(p,{x:900,y:908,level:0,online:true,cleanliness:80});const s=initialize(w,'hygiene');readyActor(w,'a')
 const soap=grant(w,'a','wash_01'),shirt=grant(w,'a','wear_05'),bottle=grant(w,'a','drink_01'),cost=washItemMl(shirt);shirt.dirt=60
 // Strip spare water from the deterministic test only, not real profiles.
 for(const v of owned(s,'a'))if(v!==bottle&&v.fluid?.type==='drink_01'){delete v.fluid;touch(s,v)}
 bottle.fluid!.ml=cost-1;bottle.fluid!.quality=45;assert.match(String(care(w,'a',soap,shirt)),/Нужно/);assert.equal(shirt.dirt,60);assert.equal(bottle.fluid!.ml,cost-1);assert.ok(s.items[soap.id])
 bottle.fluid!.ml=500;assert.equal(care(w,'a',soap,shirt),'');assert.equal(shirt.dirt,15);assert.equal(p.cleanliness,80);assert.equal(bottle.fluid!.ml,500-cost);assert.equal(s.items[soap.id],undefined)
 const soap2=grant(w,'a','wash_01');shirt.dirt=0;assert.match(String(care(w,'a',soap2)),/100 мл чистой/);assert.ok(s.items[soap2.id]);bottle.fluid!.quality=100;const before=bottle.fluid!.ml;assert.equal(care(w,'a',soap2),'');assert.equal(bottle.fluid!.ml,before-100);assert.equal(p.cleanliness,15);assert.equal(s.items[soap2.id],undefined)
 const towel=grant(w,'a','wash_02');p.vital.wet=70;for(const v of owned(s,'a'))v.wet=0;assert.equal(care(w,'a',towel),'');assert.equal(p.vital.wet,40);assert.equal(p.cleanliness,15);assert.equal(towel.durability,97)
 const f=floorOf(scene,scene.plans.get(scene.map.places[0].plan!)!)!,sink=f.fixtures.find(v=>v.kind==='sink')!;Object.assign(p,sink.stand,{cleanliness:60});change(w,sink.id,{water:250})
 const opt=roomOptions(w,'a').find(o=>o.subject===sink.id&&o.op==='wash')!;assert.ok(useRoom(w,'a',opt));for(let i=0;i<26;i++){w.t++;workRoom(w,'a',false)}
 assert.equal(w.geo!.changes[sink.id].water,0);assert.equal(p.cleanliness,35);assert.match(p.notice!.text,/35/);assert.ok(roomOptions(w,'a').find(o=>o.subject===sink.id&&o.op==='wash')?.reason);assert.ok(verify(s))
})
