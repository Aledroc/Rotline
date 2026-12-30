import assert from 'node:assert/strict'
import test from 'node:test'
import {advanceProjectiles,launchProjectile} from '../combat/projectiles.ts'
import {shotClear} from '../combat/raycast.ts'
import {world} from '../interiors/geometry.ts'
import {floorOf} from '../interiors/layout.ts'
import {palette} from '../interiors/presets.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {worldFrame} from '../inventory/public.ts'
import {initialize} from '../inventory/state.ts'
import {restore} from '../persistence.ts'
import {action as gameAction,district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {doorFixture,paneFixture,syntheticPiece} from './glass-fixture.ts'
import {setOpen} from '../worldgen/scene.ts'

// The geometric tests exercise the centre ray, independent of random spread.
const action=(w:Parameters<typeof gameAction>[0],id:string,key:string,aim:Parameters<typeof gameAction>[3],head=false,zone?:Parameters<typeof gameAction>[5])=>gameAction(w,id,key,aim,head,zone,()=>.5)

function prepared(model:'ranged_09'|'ranged_10'='ranged_09'){
 const map=buildScene('training'),w=district('training',map),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:930,y:910});w.mobs=[];initialize(w,'projectile-test')
 const gun=grant(w,'p',model);p.gunId=gun.id
 grant(w,'p',model==='ranged_09'?'ammo_06':'ammo_07',1)
 assert.equal(loadWeapon(w,'p'),'')
 return {w,p,map}
}
function add(w:ReturnType<typeof prepared>['map'],id:string,kind:'wall'|'window',x:number){w.walls.add(syntheticPiece(id,kind,x,909,911))}

for(const [model,damage,speed] of [['ranged_09',36,1.5],['ranged_10',54,2.25]] as const)test('Снаряд · полёт и расход '+model,()=>{
 const {w,p}=prepared(model),z:Mob={x:934,y:910,hp:100,cool:0};w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 assert.equal(p.ammo,0);assert.equal(z.hp,100);assert.equal(w.projectiles.length,1)
 advanceProjectiles(w);assert.equal(w.projectiles[0].x,930+speed);assert.equal(z.hp,100)
 for(let i=0;i<4&&w.projectiles.length;i++)advanceProjectiles(w)
 assert.equal(z.hp,100-damage);assert.equal(w.projectiles.length,0)
})

test('Снаряд · пересекает стену между тиками и останавливается',()=>{
 const {w,map}=prepared();add(map,'test/projectile-wall','wall',931.1)
 const z:Mob={x:934,y:910,hp:100,cool:0};w.mobs=[z]
 action(w,'p','hit',{x:1,y:0});advanceProjectiles(w)
 assert.equal(z.hp,100);assert.equal(w.projectiles.length,0)
})

test('Снаряд · союзник останавливает стрелу после её запуска',()=>{
 const {w}=prepared(),z:Mob={x:934,y:910,hp:100,cool:0};w.mobs=[z]
 action(w,'p','hit',{x:1,y:0});advanceProjectiles(w)
 const ally=w.players.q=spawnHero(w,'medic');Object.assign(ally,{x:932.7,y:910})
 advanceProjectiles(w)
 assert.equal(z.hp,100);assert.equal(ally.hp,100);assert.equal(w.projectiles.length,0)
})

test('Снаряд · стекло разбивается на границе шага, ослабление сохраняется',()=>{
 const {w,p,map}=prepared(),f=paneFixture(w,map,'window')
 Object.assign(p,f.from)
 const z:Mob={...f.to,hp:100,cool:0};w.mobs=[z]
 action(w,'p','hit',{x:z.x-p.x,y:z.y-p.y})
 for(let i=0;i<4&&w.projectiles.length;i++)advanceProjectiles(w)
 assert.equal(w.geo!.changes[f.piece.id].broken,true)
 assert.equal(w.events.filter(e=>e.type==='glass').length,1)
 assert.equal(z.hp,73)
})

test('Снаряд · состояние полёта после сохранения и смена позиции стрелка',()=>{
 const {w,p,map}=prepared(),z:Mob={x:934,y:910,hp:100,cool:0};w.mobs=[z]
 action(w,'p','hit',{x:1,y:0});advanceProjectiles(w)
 Object.assign(p,{x:929,y:909})
 const next=restore(JSON.parse(JSON.stringify(w)),'training',map)
 assert.equal(next.projectiles.length,1)
 for(let i=0;i<4&&next.projectiles.length;i++)advanceProjectiles(next)
 assert.equal(next.mobs[0].hp,64);assert.equal(next.projectiles.length,0)
})


test('Снаряд · низкая мебель останавливает стрелу, но не пулю',()=>{
 const {w,p,map}=prepared()
 let found=false
 for(const plan of map.map.plans){
  const floor=floorOf(map,plan)
  if(!floor)continue
  for(const fixture of floor.fixtures){
   if(palette[fixture.kind].height>=1.38)continue
   const b=fixture.bounds,mid=(b.bottom+b.top)/2
   const from=world(floor.frame,{x:b.left-1,y:mid},plan.level),to=world(floor.frame,{x:b.right+1,y:mid},plan.level)
   if(!shotClear(w,from,to)||shotClear(w,from,to,true)||!shotClear(w,from,from,true))continue
   Object.assign(p,from)
   launchProjectile(w,'p',{x:to.x-from.x,y:to.y-from.y},'arrow',36,16,false,'torso')
   for(let i=0;i<5&&w.projectiles.length;i++)advanceProjectiles(w)
   assert.equal(w.projectiles.length,0)
   found=true;break
  }
  if(found)break
 }
 assert.equal(found,true,'Подходящая мебель не найдена')
})


test('Снаряд · сетевое состояние скрывает далёкий и чужой этаж',()=>{
 const {w}=prepared()
 const q=w.players.q=spawnHero(w,'medic')
 Object.assign(q,{x:930,y:908})
 action(w,'p','hit',{x:1,y:0})
 assert.equal(JSON.parse(worldFrame(w,'p')).projectiles.length,1)
 assert.equal(JSON.parse(worldFrame(w,'q')).projectiles.length,1)
 q.level=1
 assert.equal(JSON.parse(worldFrame(w,'q')).projectiles.length,0)
 Object.assign(q,{x:1000,y:1000,level:0})
 assert.equal(JSON.parse(worldFrame(w,'q')).projectiles.length,0)
})


test('Снаряд · дверь, закрытая после выстрела, останавливает стрелу',()=>{
 const {w,p,map}=prepared(),f=doorFixture(w,map)
 setOpen(w,f.piece,true);Object.assign(p,f.from)
 const z:Mob={...f.to,hp:100,cool:0};w.mobs=[z]
 action(w,'p','hit',{x:z.x-p.x,y:z.y-p.y})
 assert.equal(w.projectiles.length,1)
 setOpen(w,f.piece,false)
 for(let i=0;i<4&&w.projectiles.length;i++)advanceProjectiles(w)
 assert.equal(z.hp,100);assert.equal(w.projectiles.length,0)
})
