import assert from 'node:assert/strict'
import test from 'node:test'
import {crossing,rayEntry,shotClear} from '../combat/raycast.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {restore} from '../persistence.ts'
import {action as gameAction,clear,district,spawnHero,visible,type Mob,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {change,setOpen,type Scene} from '../worldgen/scene.ts'
import {doorFixture,paneFixture,syntheticPiece} from './glass-fixture.ts'
import {scene,ward} from './ward.ts'

// The geometric tests exercise the centre ray, independent of random spread.
const action=(w:Parameters<typeof gameAction>[0],id:string,key:string,aim:Parameters<typeof gameAction>[3],head=false,zone?:Parameters<typeof gameAction>[5])=>gameAction(w,id,key,aim,head,zone,()=>.5)

function armed(w:World,id='p',amount=4){
 grant(w,id,'ranged_01');grant(w,id,'ammo_08');grant(w,id,'ammo_01',amount)
 assert.equal(loadWeapon(w,id),'')
}
function direction(a:{x:number,y:number},b:{x:number,y:number}){return {x:b.x-a.x,y:b.y-a.y}}
function isolated(){
 const map=buildScene('training'),w=district('training',map)
 w.players.p=spawnHero(w,'mechanic')
 w.mobs=[]
 initialize(w,'glass-isolated')
 return {w,map}
}
function add(scene:Scene,id:string,kind:'wall'|'window',x:number,lo:number,hi:number){
 scene.walls.add(syntheticPiece(id,kind,x,lo,hi))
}

test('Луч · точное пересечение, нулевой вектор и касание',()=>{
 const edge={a:{x:5,y:-1},b:{x:5,y:1}}
 assert.equal(crossing({x:0,y:0},{x:1,y:0},edge),5)
 assert.equal(crossing({x:0,y:1},{x:1,y:0},edge),5)
 assert.equal(crossing({x:0,y:2},{x:1,y:0},edge),undefined)
 assert.equal(crossing({x:0,y:0},{x:0,y:1},edge),undefined)
 assert.equal(crossing({x:0,y:0},{x:0,y:0},edge),undefined)
 assert.equal(rayEntry({x:0,y:0},{x:1,y:0},{x:-.1,y:0},.2),0)
})

for(const kind of ['window','glass'] as const)test('Стекло · реальный проём '+kind+', урон и сохранение',()=>{
 const {w,p}=ward(1,'glass-'+kind),fixture=paneFixture(w,scene,kind)
 Object.assign(p,fixture.from)
 armed(w)
 const z:Mob={...fixture.to,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 const aim=direction(p,z)
 action(w,'p','hit',aim)
 assert.equal(p.ammo,3)
 assert.ok(Math.abs(z.hp-82.75)<1e-8)
 assert.equal(w.geo!.changes[fixture.piece.id].broken,true)
 assert.equal(w.events.filter(e=>e.type==='glass').length,1)
 p.cool=0
 action(w,'p','hit',aim)
 assert.ok(Math.abs(z.hp-59.75)<1e-8)
 assert.equal(w.events.filter(e=>e.type==='glass').length,1)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.geo!.changes[fixture.piece.id].broken,true)
 assert.ok(Math.abs(next.mobs[0].hp-z.hp)<1e-8)
})

test('Стекло · открытое окно не разбивается, занавеска не останавливает пулю',()=>{
 for(const state of ['open','curtain']){
  const {w,p}=ward(1,'pane-'+state),fixture=paneFixture(w,scene,'window')
  Object.assign(p,fixture.from);armed(w)
  change(w,fixture.piece.id,state==='open'?{open:true}:{curtain:true})
  const z:Mob={...fixture.to,hp:100,cool:0,stagger:1000}
  w.mobs=[z]
  if(state==='curtain')assert.equal(visible(w,p,z),false)
  action(w,'p','hit',direction(p,z))
  assert.ok(Math.abs(z.hp-(state==='open'?77:82.75))<1e-8,state)
  assert.equal(!!w.geo!.changes[fixture.piece.id].broken,state==='curtain')
 }
})

test('Стекло · выстрел без живой цели всё равно разбивает окно',()=>{
 const {w,p}=ward(1,'empty-pane'),fixture=paneFixture(w,scene,'window')
 Object.assign(p,fixture.from);armed(w)
 w.mobs=[]
 action(w,'p','hit',direction(fixture.from,fixture.to))
 assert.equal(p.ammo,3)
 assert.equal(w.geo!.changes[fixture.piece.id].broken,true)
 assert.ok(w.events.some(e=>e.type==='glass'))
})

test('Стекло · стенка перед окном останавливает пулю и сохраняет окно',()=>{
 const {w,map}=isolated(),p=w.players.p,fixture=paneFixture(w,map,'window')
 Object.assign(p,fixture.from);armed(w)
 const delta=direction(fixture.from,fixture.to),len=Math.hypot(delta.x,delta.y),ux=delta.x/len,uy=delta.y/len
 const c={x:p.x+ux*1.1,y:p.y+uy*1.1}
 const wall=syntheticPiece('test/opaque','wall',0,0,1)
 Object.assign(wall,{a:{x:c.x-uy,y:c.y+ux},b:{x:c.x+uy,y:c.y-ux},bounds:{left:c.x-Math.abs(uy),right:c.x+Math.abs(uy),bottom:c.y-Math.abs(ux),top:c.y+Math.abs(ux)}})
 map.walls.add(wall)
 const z:Mob={...fixture.to,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 action(w,'p','hit',delta)
 assert.equal(p.ammo,3)
 assert.equal(z.hp,100)
 assert.equal(w.geo!.changes[fixture.piece.id]?.broken,undefined)
 assert.equal(w.events.some(e=>e.type==='glass'),false)
})

test('Луч · закрытая дверь останавливает выстрел, открытая пропускает',()=>{
 const {w,p}=ward(1,'shot-door'),fixture=doorFixture(w,scene)
 Object.assign(p,fixture.from);armed(w)
 const z:Mob={...fixture.to,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 const aim=direction(p,z)
 action(w,'p','hit',aim)
 assert.equal(p.ammo,3)
 assert.equal(z.hp,100)
 setOpen(w,fixture.piece,true)
 p.cool=0;action(w,'p','hit',aim)
 assert.equal(p.ammo,2)
 assert.equal(z.hp,77)
})

test('Стекло · союзник останавливает пулю до окна и после него',()=>{
 for(const after of [false,true]){
  const {w,p}=ward(1,'ally-'+after),fixture=paneFixture(w,scene,'window')
  Object.assign(p,fixture.from);armed(w)
  const d=direction(fixture.from,fixture.to),len=Math.hypot(d.x,d.y),ux=d.x/len,uy=d.y/len
  const ally=w.players.q=spawnHero(w,'medic')
  Object.assign(ally,{x:p.x+ux*(after?2:1.1),y:p.y+uy*(after?2:1.1),level:p.level})
  const z:Mob={...fixture.to,hp:100,cool:0,stagger:1000}
  w.mobs=[z]
  action(w,'p','hit',d)
  assert.equal(p.ammo,3)
  assert.equal(ally.hp,100)
  assert.equal(z.hp,100)
  assert.equal(!!w.geo!.changes[fixture.piece.id]?.broken,after)
 }
})

test('Стекло · два игрока не разбивают один и тот же проём дважды',()=>{
 const {w,p,q}=ward(2,'shared-pane'),fixture=paneFixture(w,scene,'window')
 Object.assign(p,fixture.from)
 const d=direction(fixture.from,fixture.to),len=Math.hypot(d.x,d.y),ux=d.x/len,uy=d.y/len
 const alternate=[.65,-.65].map(offset=>({
  from:{x:fixture.from.x-uy*offset,y:fixture.from.y+ux*offset,level:p.level},
  to:{x:fixture.to.x-uy*offset,y:fixture.to.y+ux*offset,level:p.level}
 })).find(v=>clear(w,v.from)&&clear(w,v.to)&&shotClear(w,v.from,v.to))
 assert.ok(alternate)
 Object.assign(q,alternate.from)
 armed(w,'p');armed(w,'q')
 const first:Mob={...fixture.to,hp:100,cool:0,stagger:1000}
 const second:Mob={...alternate.to,hp:100,cool:0,stagger:1000}
 w.mobs=[first,second]
 action(w,'p','hit',d)
 action(w,'q','hit',d)
 assert.ok(Math.abs(first.hp-82.75)<1e-8)
 assert.equal(second.hp,77)
 assert.equal(w.events.filter(e=>e.type==='glass').length,1)
})

test('Стекло · два отдельных окна ослабляют один луч последовательно',()=>{
 const {w,map}=isolated(),p=w.players.p
 Object.assign(p,{x:930,y:910});armed(w)
 add(map,'test/pane-a','window',933,909,911)
 add(map,'test/pane-b','window',935,909,911)
 const z:Mob={x:938,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 assert.ok(Math.abs(z.hp-(100-23*.75*.75))<1e-8)
 assert.equal(w.events.filter(e=>e.type==='glass').length,2)
 assert.equal(w.geo!.changes['test/pane-a'].broken,true)
 assert.equal(w.geo!.changes['test/pane-b'].broken,true)
 p.cool=0;action(w,'p','hit',{x:1,y:0})
 assert.ok(Math.abs(z.hp-(100-23*.75*.75-23))<1e-8)
})

test('Луч · преграда проверяется по линии выстрела, а не до центра цели',()=>{
 for(const blocksRay of [false,true]){
  const {w,map}=isolated(),p=w.players.p
  Object.assign(p,{x:930,y:910});armed(w)
  add(map,'test/slit','wall',933,blocksRay?909.92:910.1,blocksRay?910.08:911)
  const z:Mob={x:936,y:910.35,hp:100,cool:0,stagger:1000}
  w.mobs=[z]
  assert.equal(visible(w,p,z),blocksRay)
  assert.equal(shotClear(w,p,{x:936,y:910,level:0}),!blocksRay)
  action(w,'p','hit',{x:1,y:0})
  assert.equal(p.ammo,3)
  assert.equal(z.hp,blocksRay?100:77)
 }
})
