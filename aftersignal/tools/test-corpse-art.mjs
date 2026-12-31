/** Actual raster test using the project's existing @napi-rs/canvas dependency.
 * Not a full game benchmark; use test-infected-corpses.mjs for real Chromium. */
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {infectedRenderer} from '../infected/art.ts'
globalThis.OffscreenCanvas=class {constructor(w,h){return createCanvas(w,h)}}
const art=infectedRenderer(),canvas=createCanvas(1280,720),ctx=canvas.getContext('2d')
const forms=['ordinary','fresh','limping','heavy','crawling','caller'],roles=['resident','medical','technician','officer']
const bodies=Array.from({length:120},(_,i)=>({uid:'z'+i.toString(36),at:0,yaw:(i%8)*Math.PI/4,x:i%15,y:Math.floor(i/15),
 form:forms[Math.floor(i/8)%6],origin:roles[Math.floor(i/48)],arms:[i%3*15,0],legs:[0,i%4*10]}))
function paint(t=100,angle=0,privacy=false){
 ctx.fillStyle='#41504a';ctx.fillRect(0,0,canvas.width,canvas.height)
 for(const [i,m] of bodies.entries())art.paintCorpse(ctx,m,42+i%15*84,45+Math.floor(i/15)*90,26,t,angle,privacy)
}
let start=performance.now();paint();const cold=performance.now()-start,first=art.corpseStats()
assert.ok(first.cached>60&&first.cached<=128);assert.equal(first.collapsing,0)
const times=[]
for(let i=0;i<60;i++){start=performance.now();paint(100+i);times.push(performance.now()-start)}
assert.equal(art.corpseStats().created,first.created,'settled render should reuse tiles, not rebuild paths')
times.sort((a,b)=>a-b)
if(process.env.MAP_OUT)writeFileSync(join(process.env.MAP_OUT,'corpse-120-raster.png'),canvas.toBuffer('image/png'))
for(let angle=1;angle<4;angle++){paint(200,angle);assert.ok(art.corpseStats().cached<=128)}
paint(200,0,true);assert.ok(art.corpseStats().cached<=128)
// No disappearance inferred. Actual confirmation permits only a short collapse
// for an observed live body; old/re-entered corpses directly use settled art.
const before={...bodies[0],hp:100,cool:0}
art.reset();art.observe([before],200);art.observeCorpses([],201);art.observe([],201)
assert.equal(art.corpseStats().collapsing,0)
art.observe([before],202);art.observeCorpses([{...bodies[0],at:203}],203);art.observe([],203)
assert.equal(art.corpseStats().collapsing,1)
art.observeCorpses([{...bodies[0],at:203}],212);assert.equal(art.corpseStats().collapsing,0)
art.reset();art.observeCorpses([{...bodies[0],at:203}],204);assert.equal(art.corpseStats().collapsing,0)
console.log(JSON.stringify({bodies:120,cache:first.cached,coldMs:cold,warmMedianMs:times[30],warmP95Ms:times[56],maxCached:128}))
