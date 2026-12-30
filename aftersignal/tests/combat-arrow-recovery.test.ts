import assert from 'node:assert/strict'
import test from 'node:test'
import {advanceProjectiles,launchProjectile} from '../combat/projectiles.ts'
import {traceShot} from '../combat/raycast.ts'
import {collect,grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {children,verify} from '../inventory/ledger.ts'
import {worldFrame} from '../inventory/public.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {restore} from '../persistence.ts'
import {action,clear,district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {syntheticPiece} from './glass-fixture.ts'

function prepared(){
 const map=buildScene('training'),w=district('training',map),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:930,y:910});w.mobs=[];initialize(w,'arrow-recovery')
 const gun=grant(w,'p','ranged_09');p.gunId=gun.id;grant(w,'p','ammo_06',1)
 assert.equal(loadWeapon(w,'p'),'')
 return {w,p,map}
}
function fire(w:ReturnType<typeof prepared>['w'],roll:number){
 const previous=Math.random
 try{Math.random=()=>roll;action(w,'p','hit',{x:1,y:0})}finally{Math.random=previous}
}
function arrows(w:ReturnType<typeof prepared>['w']){
 return Object.values(w.store!.roots).filter(r=>r.kind==='ground').flatMap(r=>children(w.store!,r).filter(v=>v.definitionId==='ammo_06').map(v=>({r,v})))
}

test('Стрелы · часть сохраняется на земле, подбирается и снова заряжается',()=>{
 const {w,p}=prepared(),z:Mob={x:932,y:910,hp:100,cool:0};w.mobs=[z]
 fire(w,.1);assert.equal(p.ammo,0);assert.equal(arrows(w).length,0)
 for(let i=0;i<4&&w.projectiles.length;i++)advanceProjectiles(w)
 assert.equal(z.hp,64);assert.equal(arrows(w).length,1)
 const {r,v}=arrows(w)[0]
 assert.equal(v.count,1);assert.ok(w.drops.some(d=>d.id===r.id));assert.ok(clear(w,r.where!))
 collect(w,'p',r);assert.equal(p.bag.ammo_06,1)
 assert.equal(loadWeapon(w,'p'),'');assert.equal(p.ammo,1);assert.equal(arrows(w).length,0)
 assert.ok(verify(w.store!))
})

test('Стрелы · неудачный бросок и болт не оставляют предметов',()=>{
 for(const kind of ['arrow','bolt'] as const){
  const {w}=prepared();w.mobs=[{x:932,y:910,hp:100,cool:0}]
  launchProjectile(w,'p',{x:1,y:0},kind,20,16,false,'torso',()=>.9)
  for(let i=0;i<4&&w.projectiles.length;i++)advanceProjectiles(w)
  assert.equal(arrows(w).length,0)
  assert.equal(Object.values(w.store!.roots).filter(r=>r.kind==='ground').flatMap(r=>children(w.store!,r)).filter(v=>v.definitionId==='ammo_07').length,0)
 }
})

test('Стрелы · стена останавливает снаряд, предмет остаётся перед преградой',()=>{
 const {w,map}=prepared(),wall=syntheticPiece('test/recovery-wall','wall',931.1,909,911)
 map.walls.add(wall)
 map.walls.add(syntheticPiece('test/recovery-pane','window',931.3,909,911))
 const hit=traceShot(w,'p',{x:1,y:0},1.5,false,w.players.p,true)
 assert.ok(hit.stopped&&Math.abs(hit.distance-1.1)<.001)
 fire(w,.1);advanceProjectiles(w)
 const {r}=arrows(w)[0]
 assert.ok(r.where!.x<931.1);assert.ok(clear(w,r.where!))
 assert.ok(r.where!.x>930)
 assert.equal(w.geo!.changes['test/recovery-pane'],undefined)
})

test('Стрелы · решение о возврате сохраняется во время полёта и не раскрывается клиенту',()=>{
 const {w,map}=prepared()
 w.mobs=[{x:934,y:910,hp:100,cool:0}]
 fire(w,.1);assert.equal(w.projectiles[0].recoverable,true)
 assert.equal('recoverable' in JSON.parse(worldFrame(w,'p')).projectiles[0],false)
 advanceProjectiles(w)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',map)
 for(let i=0;i<4&&next.projectiles.length;i++)advanceProjectiles(next)
 assert.equal(arrows(next).length,1)
 const again=restore(JSON.parse(JSON.stringify(next)),'training',map)
 advanceProjectiles(again)
 assert.equal(arrows(again).length,1);assert.ok(verify(again.store!))
})

test('Стрелы · промах на предельной дальности может быть подобран',()=>{
 const {w}=prepared()
 launchProjectile(w,'p',{x:1,y:0},'arrow',36,1,false,'torso',()=>.1)
 for(let i=0;i<4&&w.projectiles.length;i++)advanceProjectiles(w)
 assert.equal(w.projectiles.length,0)
 assert.equal(arrows(w).length,1)
 assert.ok(Math.abs(arrows(w)[0].r.where!.x-933)<.001)
})

test('Стрелы · союзник останавливает стрелу без урона и может её поднять',()=>{
 const {w}=prepared(),ally=w.players.q=spawnHero(w,'medic')
 Object.assign(ally,{x:931.7,y:910});readyActor(w,'q')
 const z:Mob={x:934,y:910,hp:100,cool:0};w.mobs=[z]
 fire(w,.1)
 for(let i=0;i<4&&w.projectiles.length;i++)advanceProjectiles(w)
 assert.equal(ally.hp,100);assert.equal(z.hp,100);assert.equal(arrows(w).length,1)
 collect(w,'q',arrows(w)[0].r)
 assert.equal(ally.bag.ammo_06,1);assert.equal(arrows(w).length,0)
 assert.ok(verify(w.store!))
})
