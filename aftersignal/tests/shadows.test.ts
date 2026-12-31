import {test} from 'node:test'
import assert from 'node:assert/strict'
import {groundSun,shadowOffset,sweptShadow,canopyShadow} from '../worldgen/shadows.ts'
import {rect,signedArea,inRing} from '../worldgen/shape.ts'
const tick=(minutes:number)=>(minutes-1100+1440)%1440*50
test('world sun is shared, bounded, northward at noon, flips east/west and softens in rain/night',()=>{
 const morning=groundSun(tick(8*60),0), noon=groundSun(tick(12*60+30),0), evening=groundSun(tick(17*60),0)
 assert.ok(morning.x<0&&evening.x>0&&noon.y>0)
 assert.ok(Math.hypot(evening.x,evening.y)<=1.550001)
 assert.ok(groundSun(tick(1*60),0).alpha<.0001)
 assert.ok(groundSun(tick(12*60+30),1).alpha<noon.alpha)
 assert.deepEqual(groundSun(tick(12*60+31),0),noon)
})
test('building swept geometry bridges the original and shifted footprint; all side masks have positive winding',()=>{
 const shape=rect(1,2,4,4),offset={x:7,y:0},rings=sweptShadow(shape,offset)
 assert.ok(rings.every(r=>signedArea(r)>0))
 assert.ok(rings.some(r=>inRing({x:4,y:2},r)))
 assert.ok(rings.some(r=>inRing({x:8,y:2},r)))
 const sun=groundSun(tick(17*60),0),d=shadowOffset(sun,3.1)
 assert.ok(d.x>0&&Math.hypot(d.x,d.y)<=3.1*1.550001)
})
test('tree cast has a trunk from the tree pivot to projected canopy and same winding as building',()=>{
 const sun=groundSun(tick(17*60),0),p={x:0,y:0}
 const [trunk,crown]=canopyShadow(p,4.5,1.3,sun)
 assert.ok(trunk.every(v=>Number.isFinite(v[0])&&Number.isFinite(v[1])))
 assert.ok(signedArea(trunk)>0&&signedArea(crown)>0)
 assert.ok(trunk.some(([x,y])=>Math.hypot(x,y)<.14))
})
