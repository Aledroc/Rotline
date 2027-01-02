import assert from 'node:assert/strict'
import test from 'node:test'
import {aimTurnStep,turnToward,weaponTurnStep} from '../combat/turning.ts'
import {accuracy} from '../combat/accuracy.ts'
import {district,spawnHero,tick,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {activeMoodles} from '../hud/moodles.ts'
const idle={x:0,y:0,run:false,slow:false},arc=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
const eq=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`)
test('Native game aim turn: only alertness below 25 changes existing turn, actual tick progress, shortest arc and normal movement',()=>{
 assert.equal(aimTurnStep(25),weaponTurnStep);assert.equal(aimTurnStep(100),weaponTurnStep);assert.equal(aimTurnStep(NaN),weaponTurnStep);eq(aimTurnStep(24.999),weaponTurnStep*.7)
 const from=Math.PI-.13,target=-Math.PI+.13
 eq(turnToward(from,target,aimTurnStep(25)),target);assert.ok(arc(turnToward(from,target,aimTurnStep(24)),target)>0)
 const scene=buildScene('training'),w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic'),q=w.players.q=spawnHero(w,'mechanic')
 // Same actual native initial pose and traversable fixture, no zombie,
 // no shot, two separately tracked player state objects.
 for(const a of [p,q])Object.assign(a,{x:930,y:910,aiming:true,weaponYaw:0,aimYaw:Math.PI});assert.ok(clear(w,p));assert.ok(clear(w,q))
 w.mobs=[];initialize(w,'fatigue-aim-test');const controls=new Map([['p',idle],['q',idle]])
 p.alertness=60;q.alertness=20;assert.ok(!activeMoodles(p).some(x=>x.key==='alertness'));assert.ok(activeMoodles(q).some(x=>x.key==='alertness'))
 const reached=[0,0],start=[p.x,p.y],points:number[][]=[]
 for(let t=1;t<=15;t++){
  tick(w,controls);eq(arc(p.weaponYaw,0),Math.min(Math.PI,t*weaponTurnStep));eq(arc(q.weaponYaw,0),Math.min(Math.PI,t*weaponTurnStep*.7));eq(p.motion.yaw,p.weaponYaw);eq(q.motion.yaw,q.weaponYaw)
  if(!reached[0]&&arc(p.weaponYaw,Math.PI)<1e-8)reached[0]=t;if(!reached[1]&&arc(q.weaponYaw,Math.PI)<1e-8)reached[1]=t
  assert.deepEqual([p.x,p.y],start);assert.deepEqual([q.x,q.y],start);points.push([p.weaponYaw,q.weaponYaw])
 }
 assert.deepEqual(reached,[10,15]);assert.equal(p.aimYaw,Math.PI);assert.equal(q.aimYaw,Math.PI)
 // Exact threshold on a real tick; metabolism is the old later phase.
 p.alertness=25;q.alertness=24.999;for(const a of [p,q]){a.weaponYaw=0;a.aimYaw=.8}
 tick(w,controls);eq(p.weaponYaw,weaponTurnStep);eq(q.weaponYaw,weaponTurnStep*.7)
 // Same ordinary on-foot displacement and pace; no input freeze or cursor
 // rules, independent of the fictional aiming orientation.
 p.alertness=60;q.alertness=20;const walk={...idle,x:1};controls.set('p',walk);controls.set('q',walk)
 for(let t=0;t<6;t++){tick(w,controls);eq(p.x,q.x);eq(p.y,q.y);eq(p.motion.pace,q.motion.pace)}
 const walked=Math.hypot(p.x-start[0],p.y-start[1]);assert.ok(walked>.1);assert.equal(accuracy(p,1.6),accuracy(q,1.6))
 console.log('ROTLINE_REAL_FATIGUE_AIM '+JSON.stringify({threshold:25,wholeTurnTicks:reached,tickMs:50,normalMax:weaponTurnStep,tiredMax:weaponTurnStep*.7,ordinaryMovement:walked,samePace:p.motion.pace,unchangedSpread:accuracy(p,1.6),aimTargetIdentical:true,moodleExisting:true,points:points.slice(0,3)}))
})
