import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {applyItem} from '../inventory/use.ts'
import {carrying} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {fieldInsights} from '../characters/expertise.ts'
import {restore} from '../persistence.ts'
import {gardenFixture} from './garden-fixture.ts'
import type {Thing} from '../inventory/model.ts'

test('District actual inventory and mentor: practical crop, threshold and single harvest survive restart',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 w.players.p=spawnHero(w,'grower');w.players.q=spawnHero(w,'mechanic',1)
 const s=initialize(w),{novice,mentor,hoe,seedling,can,tool,at,ripe}=gardenFixture(w,scene,['p','q'])
 function use(id:string,v:Thing){return applyItem(w,id,v,undefined,{v:1,type:'UseItem',commandId:'garden-'+v.id,inputSeq:1,from:{id:v.parent,rev:1}}).code}
 assert.match(fieldInsights(w,'q').hints.join(),/урожай готов/)
 assert.equal(use('p',hoe),'')
 const bed=s.plots!.find(p=>p.x===at.x&&p.y===at.y)!
 const xp=novice.skills.farming.xp
 assert.ok(xp>0);assert.equal(novice.book.recent[0].taught,true)
 assert.notEqual(use('p',hoe),'')
 assert.equal(novice.skills.farming.xp,xp)
 novice.skills.farming.level=2
 assert.match(use('p',seedling),/земледелие 3/)
 assert.ok(s.items[seedling.id])
 novice.skills.farming.level=3
 assert.equal(use('p',seedling),'')
 assert.equal(bed.seed,'farm_07');assert.equal(bed.stage,25)
 assert.ok(!s.items[seedling.id]);assert.ok(novice.skills.farming.xp>xp)
 assert.equal(use('p',can),'')
 assert.equal(bed.water,20)
 assert.equal(can.fluid!.ml,750)
 assert.equal(novice.book.lessons,3)
 assert.match(fieldInsights(w,'p').hints.join(),/Томат · 25% роста/)
 assert.equal(use('q',tool),'')
 assert.ok(carrying(s,'q','fresh_04'));assert.ok(carrying(s,'q','farm_07'))
 const harvestXp=mentor.skills.farming.xp
 assert.ok(harvestXp>=8)
 assert.notEqual(use('q',tool),'')
 assert.equal(mentor.skills.farming.xp,harvestXp)
 assert.ok(!s.plots!.find(p=>p.x===ripe.x&&p.y===ripe.y)!.seed)
 assert.ok(verify(s))
 const next=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 assert.deepEqual(next.store!.plots,s.plots)
 assert.deepEqual(next.players.p.skills,novice.skills)
 assert.deepEqual(next.players.q.skills,mentor.skills)
 assert.ok(verify(next.store!))
})
