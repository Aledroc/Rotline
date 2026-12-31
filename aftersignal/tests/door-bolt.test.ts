import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {grant} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {change,pointOf,traversable} from '../worldgen/scene.ts'
import {offset} from '../worldgen/shape.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {restore} from '../persistence.ts'
import {bashHeardDoor} from '../infected/barrier.ts'
test('Actual door bolt spends exact material once, cancels safely; infected attacks consume strength',()=>{
 const {w,s,p,q}=ward(2,'door-bolt'),plan=scene.plans.get(w.sites[0].plan!)!,door=plan.walls.find(x=>x.kind==='door'&&x.id!==plan.entry)!,mid=pointOf(door)
 assert.ok(door)
 const a={...offset(mid,door.normal!,-.9),level:0},b={...offset(mid,door.normal!,.9),level:0}
 assert.ok(traversable(scene,w,a,a)&&traversable(scene,w,b,b))
 Object.assign(p,a);Object.assign(q,b);change(w,door.id,{open:false})
 const make=(id:string)=>['tools_02','salvage_11','build_09','build_07'].map((key,i)=>grant(w,id,key,i===3?4:1))
 const one=make('p'),two=make('q')
 const op=(id:string)=>roomOptions(w,id).find(v=>v.subject===door.id&&v.op==='install-door-bolt')!
 assert.equal(op('p').reason,undefined);assert.ok(useRoom(w,'p',exactIntentOf(op('p'))));workRoom(w,'p',true)
 assert.ok(one.every(v=>s.items[v.id]))
 assert.ok(useRoom(w,'p',exactIntentOf(op('p'))));assert.ok(useRoom(w,'q',exactIntentOf(op('q'))))
 w.t=p.job!.until;assert.ok(workRoom(w,'p',false));assert.equal(w.geo!.changes[door.id]?.strength,60)
 assert.ok(one.slice(1).every(v=>!s.items[v.id]));assert.ok(s.items[one[0].id]);assert.ok(workRoom(w,'q',false));assert.ok(two.every(v=>s.items[v.id]))
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(restored.geo!.changes[door.id].strength,60);assert.ok(verify(restored.store!))
 const mob={...b,hp:100,cool:0,heard:{...mid,level:0,gate:door.id,seq:1,until:w.t+500}}
 w.mobs=[mob]
 assert.ok(bashHeardDoor(w,mob));w.t+=20;assert.ok(bashHeardDoor(w,mob));assert.equal(w.geo!.changes[door.id].strength,50);assert.equal(w.geo!.changes[door.id].doorDamage,0)
})
