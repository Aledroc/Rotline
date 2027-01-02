import assert from 'node:assert/strict'
import test from 'node:test'
import {bridgeFixture} from './infected-bridge-fixture.ts'
import {crowdGrid,crowdHeading,crowdDeckSpacing} from '../infected/crowd.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {trackedLane,nextSurface} from '../worldgen/transport.ts'
import {onMap} from '../worldgen/scene.ts'

test('Actual existing 1.6m bridge: bounded tie separation, valid lane rails, exact ground/single/connector/wrong deck/closure',()=>{
 const {w,scene,bridge,bodies}=bridgeFixture(['p','q'],4),[a,b,g,h]=bodies
 const dir=axis(bridge.entry,bridge.exit),normal=leftNormal(dir),yaw=Math.atan2(dir.y,dir.x),heading={x:dir.x*10,y:dir.y*10}
 assert.ok(bridge.lane.bridge&&bridge.lane.foot&&!bridge.lane.vehicle&&bridge.lane.width>=1.5)
 // Explicit focused already-on-native-lane sample. The actual mid receipt
 // was produced by the real dry-bank walking preflight, not a made-up deck.
 Object.assign(a,bridge.mid,{sight:{yaw,progress:{}}});Object.assign(b,bridge.mid,{sight:{yaw,progress:{}}})
 assert.equal(trackedLane(scene,a),bridge.lane);assert.equal(trackedLane(scene,b),bridge.lane)
 assert.equal(crowdDeckSpacing(w,crowdGrid([a]),a,heading),undefined,'single actor exact')
 const mixed=crowdGrid([g,h,a,b]),ground=crowdGrid([g,h]);assert.deepEqual([...mixed.cells.keys()],[...ground.cells.keys()]);assert.deepEqual(crowdHeading(w,mixed,g,heading),crowdHeading(w,ground,g,heading),'ground exact despite deck rows')
 assert.equal(crowdDeckSpacing(w,mixed,g,heading),undefined)
 const x=crowdDeckSpacing(w,mixed,a,heading)!,y=crowdDeckSpacing(w,mixed,b,heading)!
 assert.ok(x&&y&&x.speed===1&&y.speed>=.55&&y.speed<1,'same-direction exact stable front tie')
 assert.ok((x.heading.x*normal.x+x.heading.y*normal.y)*(y.heading.x*normal.x+y.heading.y*normal.y)<0,'coincident bodies choose opposite physical sides')
 for(const [m,v] of [[a,x],[b,y]] as const){const length=Math.hypot(v.heading.x,v.heading.y),probe={x:m.x+v.heading.x/length*.24,y:m.y+v.heading.y/length*.24,level:0};assert.ok(onMap(scene,probe,.41));assert.deepEqual(nextSurface(scene,w,m,probe),m.track)}
 const original=b.track!;b.track={...original,deck:original.deck+1};assert.equal(crowdDeckSpacing(w,crowdGrid([a,b]),a,heading),undefined,'different deck cannot exert pressure');b.track=original
 const priorYaw=b.sight!.yaw;b.sight!.yaw=undefined as unknown as number;const noYaw=crowdDeckSpacing(w,crowdGrid([b,a]),a,heading)!;assert.ok(noYaw&&noYaw.speed===1,'unknown neighbor direction never slows');b.sight!.yaw=priorYaw
 for(const closed of [bridge.lane.id,bridge.lane.way]){w.geo!.blocked.push(closed);assert.equal(crowdDeckSpacing(w,crowdGrid([a,b]),a,heading),undefined,'actual closed lane/way does not change original route');w.geo!.blocked.pop()}
 const near={...offset(bridge.entry,dir,.5),level:0,track:{...bridge.mid.track!}};assert.equal(trackedLane(scene,near),bridge.lane)
 Object.assign(a,near);Object.assign(b,near);assert.equal(crowdDeckSpacing(w,crowdGrid([a,b]),a,heading),undefined,'real connector zone untouched')
 console.log('ROTLINE_REAL_DECK_SPACING_GUARDS '+JSON.stringify({lane:bridge.lane.id,width:bridge.lane.width,tie:[x,y],singleExact:true,groundExact:true,unknownPace:true,closed:true,connector:true}))
})
