import assert from 'node:assert/strict'
import test from 'node:test'
import {coverFixture,actualCoverage} from './infected-cover-fixture.ts'
import {detect,partialCoverRange} from '../infected/perception.ts'
import {newVisionMemo,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {worldFrame} from '../inventory/public.ts'
const f=coverFixture(['p']),{w,scene,cover,body}=f,p=w.players.p,day=w.t
function observe(at:Position,crouch:number,night=false){Object.assign(p,at);p.motion.crouch=crouch;w.t=night?120*50:day;body.sight={yaw:Math.atan2(at.y-body.y,at.x-body.x),progress:{}};let detected=0;const actual=actualCoverage(w,body,p);let previous=0
 for(let n=1;n<=60;n++){w.t++;const who=detect(w,body,Object.entries(w.players),undefined,newVisionMemo(scene,[p],true));if(who&&!detected){assert.equal(who,'p');detected=n}if(!previous)previous=body.sight.progress.p??0}
 return {distance:distance(body,p),actual,crouch,night,detected,progress:body.sight.progress.p??0,initial:previous,last:body.sight.last}}
test('Actual OSM shoulder-only partial cover is 65% after existing stance and daylight/night range; full and fully blocked rays retain behavior',()=>{
 assert.equal(partialCoverRange,.65);const far=observe(cover.far,0),near=observe(cover.near,0),full=observe(cover.full,0),hidden=observe(cover.hidden,0),crouchedFar=observe(cover.near,1),crouchedNear=observe(cover.crouchNear,1),crouchedFull=observe(cover.full,1),nightPartial=observe(cover.nightPartial,0,true),nightFull=observe(cover.nightFull,0,true)
 assert.equal(far.actual,1);assert.equal(far.detected,0);assert.equal(far.progress,0);assert.equal(far.last,undefined)
 assert.equal(near.actual,1);assert.ok(near.distance<24*.65&&near.detected>0);assert.equal(near.initial,1/(20*(.2+1.4*Math.min(1,near.distance/24))))
 assert.equal(full.actual,2);assert.ok(full.detected>0);assert.equal(full.initial,1/(20*(.2+1.4*Math.min(1,full.distance/24))))
 assert.equal(hidden.actual,0);assert.equal(hidden.detected,0);assert.equal(hidden.progress,0);assert.equal(hidden.last,undefined)
 assert.ok(crouchedFar.actual===1&&crouchedFar.distance>24*.65*.7&&crouchedFar.detected===0);assert.ok(crouchedNear.actual===1&&crouchedNear.distance<24*.65*.7&&crouchedNear.detected>0)
 assert.equal(crouchedFull.detected,0);assert.ok(nightPartial.actual===1&&nightPartial.distance>8*.65&&nightPartial.detected===0);assert.ok(nightFull.actual===2&&nightFull.distance<8&&nightFull.detected>0)
 assert.equal(JSON.parse(worldFrame(w,'p')).mobs[0].sight,undefined)
 console.log('ROTLINE_REAL_SHOULDER_COVER '+JSON.stringify({plan:f.plan.id,corner:cover.corner,far,near,full,hidden,crouchedFar,crouchedNear,crouchedFull,nightPartial,nightFull}))
})
test('Stationary cache and real player position change: shoulder-only must not leak new target; actual exposure acquires, then full hiding decays',()=>{
 w.t=day;Object.assign(p,cover.far);p.motion.crouch=0;body.sight={yaw:Math.atan2(cover.u.y,cover.u.x),progress:{}};for(let i=0;i<60;i++){w.t++;assert.equal(detect(w,body),undefined)}const tracked=()=>body.sight?.last;assert.equal(tracked(),undefined)
 Object.assign(p,cover.full);let seen=false;for(let i=0;i<40;i++){w.t++;if(detect(w,body)==='p')seen=true}const last=tracked();assert.ok(seen&&last&&last.x===p.x);Object.assign(p,cover.hidden);for(let i=0;i<65;i++){w.t++;assert.equal(detect(w,body),undefined)}assert.equal(body.sight.progress.p,undefined);assert.deepEqual(tracked(),last)
})
