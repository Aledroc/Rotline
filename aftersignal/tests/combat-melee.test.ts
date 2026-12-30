import assert from 'node:assert/strict'
import test from 'node:test'
import {meleeSpecs} from '../combat/melee-spec.ts'
import {populate} from '../infected/origin.ts'
import {grant,personal,refresh} from '../inventory/actors.ts'
import {definition} from '../inventory/catalog.ts'
import {arm,loadWeapon} from '../inventory/loadout.ts'
import {commonFrame} from '../inventory/public.ts'
import {children,move,verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {action,fresh,hero,tick,type Mob} from '../sim.ts'
import {idle,scene,ward} from './ward.ts'

function armed(index:number){
 const env=ward(1,'melee-'+index),{w,p,s}=env
 Object.assign(p,{x:930,y:910})
 const tool=grant(w,'p','melee_'+String(index+1).padStart(2,'0'))
 if(tool.parent!==personal(s,'p','hands').id)assert.equal(arm(w,'p',tool),'')
 refresh(w,'p')
 return {...env,tool}
}

test('Ближний бой · двенадцать предметов, замах, урон, расход и один контакт',()=>{
 for(const [index,spec] of meleeSpecs.entries()){
  const {w,p,tool,run}=armed(index)
  const z:Mob={x:p.x+spec.reach-.1,y:p.y,hp:100,cool:0,stagger:1000}
  w.mobs=[z]
  assert.equal(definition(tool.definitionId).damage,spec.damage)
  action(w,'p','hit',{x:1,y:0})
  assert.equal(p.energy,100-spec.energy,tool.definitionId)
  const swing=p.swing!
  assert.ok(swing,tool.definitionId)
  action(w,'p','hit',{x:1,y:0})
  assert.equal(p.energy,100-spec.energy,tool.definitionId)
  run(swing.windup-1)
  assert.equal(z.hp,100,tool.definitionId)
  run(2)
  assert.ok(Math.abs(z.hp-(100-spec.damage))<1e-8,tool.definitionId)
  assert.ok(Math.abs(tool.durability-99.2)<1e-8,tool.definitionId)
  run(swing.duration)
  assert.equal(p.swing,undefined,tool.definitionId)
  assert.ok(Math.abs(z.hp-(100-spec.damage))<1e-8,tool.definitionId)
 }
})

test('Ближний бой · предмет в руках важнее заряженного оружия в сумке',()=>{
 const {w,p,s,run}=ward(1)
 Object.assign(p,{x:930,y:910})
 grant(w,'p','ranged_01');grant(w,'p','ammo_08');grant(w,'p','ammo_01',2)
 assert.equal(loadWeapon(w,'p'),'')
 const tool=grant(w,'p','melee_01')
 if(tool.parent!==personal(s,'p','hands').id)assert.equal(move(s,tool,personal(s,'p','hands')).code,'')
 refresh(w,'p')
 const z:Mob={x:931,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 assert.ok(p.swing)
 run(p.swing!.windup+2)
 assert.equal(z.hp,69)
 assert.equal(p.ammo,2)
})

test('Ближний бой · цель на другом этаже или ярусе недоступна',()=>{
 for(const layer of ['floor','deck']){
  const {w,p,run}=armed(0)
  const z:Mob={x:931,y:910,hp:100,cool:0,stagger:1000,...(layer==='floor'?{level:1}:{track:{lane:'bridge',deck:1}})}
  w.mobs=[z]
  action(w,'p','hit',{x:1,y:0})
  run(p.swing!.windup+2)
  assert.equal(z.hp,100,layer)
 }
})

test('Ближний бой · своевременный удар отражает начатую атаку',()=>{
 const {w,p,run}=armed(5)
 const z:Mob={x:930.7,y:910,hp:100,cool:0,strike:{start:0,target:'p',x:-1,y:0,hit:false}}
 w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 run(p.swing!.windup+1)
 assert.equal(z.strike,undefined)
 assert.ok(z.hp<100)
 assert.equal(p.skills.melee.xp,3)
})

test('Ближний бой · гибель открывает прежние вещи заражённого без копий',()=>{
 const {w,p,s,run}=armed(0)
 const z:Mob={x:931,y:910,hp:1,cool:0,stagger:1000}
 populate(w,z,'resident')
 const root=s.roots[z.lootRoot!],items=children(s,root).map(v=>v.id)
 w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 run(p.swing!.windup+2)
 assert.equal(w.mobs.length,0)
 assert.equal(root.unavailable,false)
 assert.deepEqual(children(s,root).map(v=>v.id),items)
 assert.ok(verify(s))
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.deepEqual(children(next.store!,next.store!.roots[root.id]).map(v=>v.id),items)
})

test('Ближний бой · широкая дуга задевает вторую цель один раз с 45% силы',()=>{
 const {w,p,run}=armed(1)
 const a:Mob={x:931,y:909.8,hp:100,cool:0,stagger:1000}
 const b:Mob={x:931,y:910.2,hp:100,cool:0,stagger:1000}
 const c:Mob={x:931.2,y:910.4,hp:100,cool:0,stagger:1000}
 w.mobs=[a,b,c]
 action(w,'p','hit',{x:1,y:0})
 run(p.swing!.windup+2)
 const values=[a.hp,b.hp,c.hp].sort((x,y)=>x-y)
 assert.ok(Math.abs(values[0]-73)<1e-8)
 assert.ok(Math.abs(values[1]-87.85)<1e-8)
 assert.equal(values[2],100)
})

test('Ближний бой · нож попадает только в одну цель и не достаёт за пределы длины',()=>{
 const {w,p,run}=armed(5)
 const a:Mob={x:930.55,y:909.9,hp:100,cool:0,stagger:1000}
 const b:Mob={x:930.55,y:910.1,hp:100,cool:0,stagger:1000}
 const far:Mob={x:932,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[a,b,far]
 action(w,'p','hit',{x:1,y:0})
 run(p.swing!.windup+2)
 assert.equal([a,b].filter(z=>z.hp<100).length,1)
 assert.equal(far.hp,100)
})

test('Ближний бой · препятствие обрывает дугу, цель за стеной не ранена',()=>{
 const w=fresh(),p=w.players.p=hero('mechanic')
 Object.assign(p,{x:900,y:914.4})
 action(w,'p','Escape',{x:0,y:0})
 const tool=grant(w,'p','melee_01')
 assert.equal(arm(w,'p',tool),'')
 refresh(w,'p')
 const z:Mob={x:900,y:913,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 action(w,'p','hit',{x:0,y:-1})
 const windup=p.swing!.windup
 for(let i=0;i<windup+2;i++)tick(w,new Map([['p',idle]]))
 assert.equal(z.hp,100)
 assert.equal(p.swing!.blocked,true)
 assert.ok(Math.abs(tool.durability-98.4)<1e-8)
})

test('Ближний бой · отмена, урон игроку и повторная загрузка не завершают замах',()=>{
 const {w,p,tool,run}=armed(0)
 const z:Mob={x:931,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 p.energy=12
 action(w,'p','hit',{x:1,y:0})
 assert.equal(p.swing,undefined)
 assert.equal(p.energy,12)
 p.energy=100
 action(w,'p','hit',{x:1,y:0})
 const windup=p.swing!.windup
 const wire=JSON.parse(commonFrame(w)+'}').players.p.swing
 assert.equal(wire.weaponDef,tool.definitionId)
 assert.equal('weapon' in wire,false)
 assert.equal('hit' in wire,false)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(restored.players.p.swing,undefined)
 p.hp--
 run(windup+2)
 assert.equal(p.swing,undefined)
 assert.equal(z.hp,100)
 p.cool=0
 action(w,'p','hit',{x:1,y:0})
 action(w,'p','Escape',{x:0,y:0})
 assert.equal(p.swing,undefined)
 run(windup+2)
 assert.equal(z.hp,100)
})
