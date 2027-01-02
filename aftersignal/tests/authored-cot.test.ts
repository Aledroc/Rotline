import test from 'node:test'
import assert from 'node:assert/strict'
import {authoredCotFixture} from './authored-cot-fixture.ts'
import {beginSleep,canSleep,district,spawnHero,action} from '../sim.ts'
import {authoredRest} from '../interiors/rest-pose.ts'
import {commonState,worldFrame} from '../inventory/public.ts'
import {roomOptions,useRoom,exactIntentOf} from '../interiors/actions.ts'
import {restore} from '../persistence.ts'
import {change} from '../worldgen/scene.ts'
import {hour,recoveryBoost} from '../characters/growth.ts'
import {metabolism} from '../survival/conditions.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {deployBed,sleepBed} from '../inventory/bedding.ts'
import {bedAt} from '../inventory/bedding-shape.ts'

test('actual authored cot receipt: native T and exact context, same real position and original rest, stale/legacy/unknown absent',()=>{
 const {w,scene,bed,a,b,sleepAt}=authoredCotFixture(['a','b'])
 const pos=(p:typeof a)=>({x:p.x,y:p.y,level:p.level})
 assert.equal(commonState(w).players.a.sleepCot,undefined)
 const start=w.t,alert=a.alertness,originalGain=11*recoveryBoost(a)/hour
 action(w,'a','KeyT',{x:0,y:0});assert.equal(a.wake,start+4*hour)
 assert.equal(authoredRest(w,a),bed.id);assert.equal(commonState(w).players.a.sleepCot,bed.id)
 assert.equal(JSON.parse(worldFrame(w,'b')).players.a.sleepCot,bed.id)
 assert.deepEqual(pos(a),sleepAt);assert.ok(!JSON.stringify(w).includes('"sleepCot"'))
 for(let i=0;i<40;i++){w.t++;metabolism(w,'a',false,false)}assert.ok(Math.abs((a.alertness-alert)/40-originalGain)<1e-10)
 action(w,'a','KeyT',{x:0,y:0});assert.equal(a.wake,0);assert.equal(authoredRest(w,a),undefined);assert.equal(commonState(w).players.a.sleepCot,undefined)
 const option=roomOptions(w,'a').find(o=>o.subject===bed.id&&o.op==='sleep'&&!o.reason)!;assert.ok(option);assert.equal(useRoom(w,'a',exactIntentOf(option)),true);assert.equal(authoredRest(w,a),bed.id);assert.deepEqual(pos(a),sleepAt)
 // Existing authored co-occupancy remains unchanged; no duplicate game
 // root/lock or change to eligibility. The renderer shows just one on bed,
 // other profile retains previous standing fallback (not hidden).
 Object.assign(b,sleepAt);assert.ok(canSleep(w,b)&&beginSleep(w,'b',bed.id));assert.equal(authoredRest(w,b),bed.id)
 b.wake=0;a.x+=.001;assert.equal(authoredRest(w,a),undefined);a.x=sleepAt.x
 change(w,bed.id,{broken:true});assert.equal(authoredRest(w,a),undefined);change(w,bed.id,{broken:false})
 const loaded=restore(structuredClone(w),w.region,scene);assert.equal(loaded.players.a.wake,0);assert.equal(commonState(loaded).players.a.sleepCot,undefined)
 a.wake=0;assert.ok(beginSleep(w,'a','unknown-cot'));assert.equal(authoredRest(w,a),undefined)
 a.wake=0;assert.ok(beginSleep(w,'a',false));assert.equal(authoredRest(w,a),undefined)
 a.wake=0;assert.ok(beginSleep(w,'a'));a.online=false;assert.equal(authoredRest(w,a),undefined)
 console.log('ROTLINE_AUTHORED_COT_FOCUS '+JSON.stringify({bed:bed.id,position:sleepAt,originalGain,context:true,peer:true,coOccupancyUnchanged:true,transient:true}))
})
test('actual old portable sleep has no authored marker and same physical sleep contract',()=>{
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];w.settlement.day={tempC:20,rain:0}
 const p=w.players.p=spawnHero(w,'mechanic');Object.assign(p,{x:900,y:908,level:0,alertness:40,energy:65});readyActor(w,'p')
 const item=grant(w,'p','camp_02');assert.equal(deployBed(w,'p',item),'');const bed=bedAt(w,p)!;assert.ok(bed);Object.assign(p,{x:bed.x,y:bed.y,level:0});assert.ok(canSleep(w,p))
 assert.equal(sleepBed(w,'p',item),'');assert.ok(p.wake>0);assert.equal(commonState(w).players.p.sleepCot,undefined);assert.equal(authoredRest(w,p),undefined)
})
