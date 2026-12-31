import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {ground,grant} from '../inventory/actors.ts'
import {issue,capacity,move,verify,rootOf,limits} from '../inventory/ledger.ts'
import {findStoragePlacement,validStoragePlacement,buildStorage,removeShelf} from '../inventory/storage.ts'
import {recipes,recipePreview,recipeStock} from '../inventory/recipes.ts'
import {reachables} from '../inventory/access.ts'
import {prepareCraft,finishCraft} from '../inventory/craft.ts'
import {restore} from '../persistence.ts'

test('Real crate and wall shelf: exact recipes, shared boards, atomic stale check, remaining contents and old capacity',()=>{
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];const id='p',p=w.players[id]=spawnHero(w,'mechanic',0);Object.assign(p,{x:894,y:918.5,level:0})
 const s=initialize(w,'storage-fixture'),stock=ground(s,p,'Доски'),boards=Array.from({length:5},()=>issue(s,stock,'build_01'))
 const hammer=grant(w,id,'tools_01'),screw=grant(w,id,'tools_02'),nails=grant(w,id,'build_06',6),screws=grant(w,id,'build_07',4)
 const req=(recipe:'crate'|'shelf',tool:{id:string,parent:string,rev:number})=>({v:1 as const,type:'Craft' as const,commandId:recipe,inputSeq:1,itemId:tool.id,itemRev:tool.rev,from:{id:tool.parent,rev:(s.roots[tool.parent]??s.items[tool.parent]).rev},option:recipe})
 let ctx=reachables(w,id),a=prepareCraft(w,id,req('crate',hammer),ctx.roots,ctx.allowed);assert.ok(a.plan,a.code);assert.equal(a.plan.materials.filter(v=>v.definitionId==='build_01').length,3)
 // Real placement/materials checked again, no cost when a board changed.
 const first=s.items[a.plan.materials.find(v=>v.definitionId==='build_01')!.id];first.rev++
 assert.equal(finishCraft(w,id,a.plan,ctx.allowed).code,'STALE_CONTAINER');assert.ok(s.items[nails.id]);assert.equal(boards.filter(v=>s.items[v.id]).length,5)
 ctx=reachables(w,id);a=prepareCraft(w,id,req('crate',hammer),ctx.roots,ctx.allowed);assert.ok(a.plan,a.code);const made=finishCraft(w,id,a.plan,ctx.allowed);assert.equal(made.code,'');const crate=s.items[made.id!];assert.equal(capacity(crate),65000);assert.equal(rootOf(s,crate).kind,'ground');assert.equal(boards.filter(v=>s.items[v.id]).length,2);assert.equal(s.items[nails.id],undefined)
 ctx=reachables(w,id);const b=prepareCraft(w,id,req('shelf',screw),ctx.roots,ctx.allowed);assert.ok(b.plan,b.code);const done=finishCraft(w,id,b.plan,ctx.allowed);assert.equal(done.code,'');const shelf=s.items[done.id!];assert.equal(capacity(shelf),40000);assert.ok(shelf.storage?.wall);assert.equal(boards.filter(v=>s.items[v.id]).length,0);assert.equal(s.items[screws.id],undefined)
 const food=grant(w,id,'pantry_07');assert.equal(move(s,food,crate).code,'');assert.equal(move(s,food,shelf).code,'');assert.equal(shelf.contents[0],food.id)
 assert.equal(move(s,shelf,stock).code,'RESERVED');assert.match(removeShelf(w,id,shelf),/разгрузите/)
 const battery=issue(s,stock,'auto_01'),second=issue(s,stock,'auto_01');assert.equal(move(s,battery,shelf).code,'');assert.equal(move(s,second,shelf).code,'TOO_HEAVY');assert.equal(move(s,battery,stock).code,'');assert.equal(second.parent,stock.id)
 const next=restore(structuredClone(w),'training',scene);const saved=next.store!;assert.equal(saved.items[shelf.id].contents[0],food.id);assert.equal(saved.items[shelf.id].storage?.wall,shelf.storage.wall);assert.ok(verify(saved))
 assert.equal(move(s,food,crate).code,'');assert.equal(removeShelf(w,id,shelf),'');assert.equal(shelf.storage,undefined);assert.ok(s.items[shelf.id]);assert.ok(verify(s))
})
