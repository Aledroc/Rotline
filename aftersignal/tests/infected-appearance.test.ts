import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,action,visible,type Mob} from '../sim.ts'
import {hitBody,falling} from '../infected/body.ts'
import {appearanceOf} from '../infected/appearance.ts'
import {populate} from '../infected/origin.ts'
import {populationStep,type PopulationGroup} from '../infected/population.ts'
import {corpseProjection} from '../infected/corpses.ts'
import {commonFrame} from '../inventory/public.ts'
import {readyActor} from '../inventory/state.ts'
import {restore} from '../persistence.ts'
import {buildScene} from '../worldgen/loader.ts'
const scene=buildScene('training')
test('an injury changes locomotion, not the original native appearance; old crawlers are not guessed or rerolled',()=>{
 const w=district('training',scene)
 for(const original of ['ordinary','fresh','limping','heavy','caller',undefined] as const){
  const m:Mob={x:927,y:910,hp:100,cool:0,form:original}
  const look=appearanceOf(m)
  hitBody(w,m,45,'leftLeg')
  assert.equal(m.form,original);assert.equal(m.appearanceForm,undefined)
  assert.equal(appearanceOf(m),look);assert.equal(m.legs![0],45)
  assert.equal(falling(w,m),true)
  w.t=m.fallUntil!
  assert.equal(falling(w,m),false);assert.equal(m.form,'crawling')
  assert.equal(m.appearanceForm,look);assert.equal(appearanceOf(m),look)
  assert.equal(falling(w,m),false);assert.equal(m.appearanceForm,look)
 }
 const legacy:Mob={x:928,y:910,hp:70,cool:0,form:'crawling',legs:[45,0]}
 w.mobs=[legacy]
 const old=restore(JSON.parse(JSON.stringify(w)),'training',scene).mobs[0]
 assert.equal(appearanceOf(old),'crawling');assert.equal(Object.hasOwn(old,'appearanceForm'),false)
 assert.equal(appearanceOf({...old,appearanceForm:'unknown' as never}),'crawling')
})
test('actual dormancy, save restore, reactivation and confirmed corpse preserve appearance, identity, loot and wounds',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 readyActor(w,'p');w.mobs=[]
 const z:Mob={x:927,y:910,hp:100,cool:0,arms:[12,0]}
 populate(w,z,'resident');z.form='heavy'
 hitBody(w,z,45,'leftLeg');w.t=z.fallUntil!;falling(w,z)
 w.events=w.events.filter(e=>w.t-e.t<8) // ordinary expired cue window before population step
 assert.equal(z.form,'crawling');assert.equal(z.appearanceForm,'heavy')
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:1,pending:[],dormant:[z],dead:[],heading:0,fatigue:0}
 z.populationGroup=group.id;z.populationSlot=0
 w.population={version:1,groups:{[group.id]:group},last:0}
 const root=z.lootRoot!,items=[...w.store!.roots[root].contents]
 Object.assign(p,{x:1040,y:1000})
 w.t=15;populationStep(w);assert.equal(w.mobs[0],z);assert.equal(group.dormant.length,0)
 const publicMob=JSON.parse(commonFrame(w)+'}').mobs[0]
 assert.equal(publicMob.form,'crawling');assert.equal(publicMob.appearanceForm,'heavy')
 Object.assign(p,{x:1500,y:1500});w.t=20;populationStep(w)
 assert.equal(group.dormant[0],z);assert.equal(w.mobs.length,0)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene),saved=restored.population!.groups[group.id]
 assert.equal(saved.dormant[0].appearanceForm,'heavy');assert.deepEqual(saved.dormant[0].legs,[45,0])
 restored.players.p.online=true;Object.assign(restored.players.p,{x:1040,y:1000});restored.t=25;populationStep(restored)
 const survivor=restored.mobs[0]
 assert.equal(survivor.uid,z.uid);assert.equal(survivor.lootRoot,root);assert.equal(appearanceOf(survivor),'heavy')
 assert.deepEqual(restored.store!.roots[root].contents,items);assert.equal(survivor.form,'crawling')
 survivor.hp=1;Object.assign(restored.players.p,{x:survivor.x+.7,y:survivor.y,cool:0,ammo:0})
 action(restored,'p','hit',{x:-1,y:0})
 assert.equal(restored.mobs.length,0);assert.deepEqual(saved.dead,[0])
 const dead=restored.store!.roots[root].infectedCorpse!
 assert.equal(dead.form,'crawling');assert.equal(dead.appearanceForm,'heavy');assert.deepEqual(dead.legs,[45,0])
 const again=restore(JSON.parse(JSON.stringify(restored)),'training',scene)
 assert.deepEqual(again.store!.roots[root].infectedCorpse,dead)
 const packet=corpseProjection().update(again.store,again.players.p,32,0,scene,(a,b)=>visible(again,a,b),again.t)
 const corpse=JSON.parse(packet!).corpseVisuals.find((x:any)=>x.uid===z.uid)
 assert.equal(corpse.appearanceForm,'heavy');assert.equal(corpse.form,'crawling');assert.deepEqual(corpse.legs,[45,0])
 assert.deepEqual(again.store!.roots[root].contents,items)
})
