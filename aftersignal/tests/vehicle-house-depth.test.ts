import {test} from 'node:test'
import assert from 'node:assert/strict'
import {frontDepthPoint,nearDepthRing} from '../district-cut.ts'
import {rect,orientedBox} from '../worldgen/shape.ts'
import {buildScene} from '../worldgen/loader.ts'
import {carFits} from '../worldgen/scene.ts'
test('Same roof and oriented vehicle painter depth rotates with camera; actual hull cannot overlap a building corner',()=>{
 const house=rect(0,0,8,7)
 for(let angle=0;angle<4;angle++){
  const a=angle*Math.PI/2,cs=Math.cos(a),sn=Math.sin(a)
  const project=(x:number,y:number,h=0)=>[(cs+sn)*x+(cs-sn)*y,((cs-sn)*x-(cs+sn)*y)/2-h]
  const front=frontDepthPoint(house,project)
  assert.equal(project(front.x,front.y)[1],Math.max(...house[0].map(([x,y])=>project(x,y)[1])))
  const p={x:Math.sign(cs-sn)*9,y:-Math.sign(cs+sn)*9}
  const van=orientedBox(p,{x:1,y:0},2.4,1.04),vp=frontDepthPoint(van,project)
  assert.ok(project(vp.x,vp.y)[1]>project(front.x,front.y)[1])
  const behind=orientedBox({x:-p.x,y:-p.y},{x:0,y:1},2.4,1.04),bp=frontDepthPoint(behind,project)
  assert.ok(project(bp.x,bp.y)[1]<project(front.x,front.y)[1])
 }
 assert.deepEqual(nearDepthRing([[0,0],[4,0],[4,4],[0,4]],2),[[0,2],[4,2],[4,4],[0,4]])
 const scene=buildScene('training'),plan=scene.plans.get(scene.map.places[0].plan!)!
 const b=plan.bounds,edge={x:b.right+.92,y:(b.top+b.bottom)/2}
 assert.equal(carFits(scene,edge,{x:1,y:0}),false)
 assert.equal(carFits(scene,plan.anchor,{x:1,y:0}),false)
})
