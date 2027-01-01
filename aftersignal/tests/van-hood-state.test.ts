import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,action,matchesPrimaryContext} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {vanFixture} from './van-fixture.ts'
import {vanHoodOpen,vanHoodGeneration,vanHoodPrompt,setVanHood,validVanHood} from '../inventory/van-hood.ts'
import {vanStatus} from '../worldgen/van-resources.ts'
import {setVanLock,lockGeneration} from '../inventory/van-lock.ts'
import {boardVan,boardPassenger,leaveVan} from '../worldgen/van-control.ts'
function fixture(){const scene=buildScene('training'),w=district('training',scene);for(const id of ['p','q']){w.players[id]=spawnHero(w,'mechanic');readyActor(w,id)}const f=vanFixture(w,scene,'p','q');const p=w.players.p,q=w.players.q;Object.assign(p,{x:f.start.x+2.85,y:f.start.y});Object.assign(q,{x:f.start.x+2.75,y:f.start.y+.45});w.fixed=true;w.store!.items[w.store!.equipment.auto_01].charge=80;w.store!.van.fuel=8000;return {w,p,q,f}}
test('Actual reciprocal hood tickets, private parts untouched, exact stale/reach/locked/parked validation and legacy closed',()=>{
 const {w,p,q,f}=fixture(),s=w.store!,parts={...s.equipment},ids=[...s.roots['van/installed'].contents]
 assert.equal(vanHoodOpen(w),false);assert.equal(vanHoodGeneration(w),0);assert.equal(vanStatus(w)?.hoodOpen,undefined);assert.equal(vanStatus(w)?.hoodGeneration,undefined);assert.ok(validVanHood(s))
 const a=vanHoodPrompt(w,'p')!,b=vanHoodPrompt(w,'q',true)!;assert.ok(a&&b&&matchesPrimaryContext(w,'p',a.context)&&matchesPrimaryContext(w,'q',b.context))
 action(w,'p','KeyE',{x:0,y:0},false,undefined,Math.random,undefined,a.context);assert.ok(vanHoodOpen(w));assert.equal(vanHoodGeneration(w),1);assert.equal(vanStatus(w)?.hoodOpen,true)
 assert.ok(!matchesPrimaryContext(w,'q',b.context));assert.equal(setVanHood(w,'q',false,0),false)
 const close=vanHoodPrompt(w,'q',true,true)!;assert.ok(close&&matchesPrimaryContext(w,'q',close.context));action(w,'q','KeyE',{x:0,y:0},false,undefined,Math.random,undefined,close.context);assert.equal(vanHoodOpen(w),false);assert.equal(vanHoodGeneration(w),2)
 assert.deepEqual(s.equipment,parts);assert.deepEqual(s.roots['van/installed'].contents,ids);assert.ok(verify(s))
 Object.assign(q,{x:f.start.x,y:f.start.y+1.52});assert.equal(setVanHood(w,'q',true,2),false);w.sites[1].speed=.3;assert.equal(setVanHood(w,'p',true,2),false);w.sites[1].speed=0
 assert.ok(setVanHood(w,'p',true,2));const key=grant(w,'q','pocket_02');key.keyOwner='van';assert.equal(setVanLock(w,'q','lock',lockGeneration(w),key),'');assert.equal(vanHoodOpen(w),false);assert.ok(!vanHoodPrompt(w,'p'));assert.equal(setVanHood(w,'p',true,4),false);assert.ok(verify(s))
})
test('Actual passenger and driver boarding close the same physical hood, preserved storage is valid and new optional state isolated',()=>{
 const {w,p,q,f}=fixture(),s=w.store!;assert.ok(setVanHood(w,'p',true,0));const saved=structuredClone(s);assert.ok(saved.van.hoodOpen&&saved.van.hoodGeneration===1&&validVanHood(saved))
 Object.assign(q,{x:f.start.x+.65,y:f.start.y-1.52});assert.ok(boardPassenger(w,'q',1));assert.equal(vanHoodOpen(w),false);assert.equal(vanHoodGeneration(w),2)
 assert.ok(setVanHood(w,'p',true,2));assert.ok(leaveVan(w,'q')!==false);Object.assign(q,{x:f.start.x+.65,y:f.start.y+1.52});assert.ok(boardVan(w,'q'));assert.equal(vanHoodOpen(w),false);assert.equal(vanHoodGeneration(w),4);assert.ok(verify(s))
 const invalid=structuredClone(saved);invalid.van.locked=true;assert.equal(validVanHood(invalid),false)
})
