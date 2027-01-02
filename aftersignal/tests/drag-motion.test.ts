import test from 'node:test'
import assert from 'node:assert/strict'
import {dragMotionFixture} from './drag-motion-fixture.ts'
import {available,startAid,advanceAid} from '../survival/aid.ts'
import {attach,releaseDrag} from '../survival/lifecycle.ts'
import {commonState} from '../inventory/public.ts'
import {verify} from '../inventory/ledger.ts'
import {publicDragRemains,publicFootEligible,localFootKinematics,previewFoot,footCorrectionSafe} from '../network/preview-foot.ts'
import {continuousPrediction} from '../network/continuous-prediction.ts'
import {moveInScene} from '../worldgen/locomotion.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import type {World} from '../sim.ts'
const owner='drag-test-owner',peer='drag-test-peer',dead='drag-test-remains'
const publicWorld=(w:World)=>JSON.parse(JSON.stringify(commonState(w))) as World

test('real saved deceased remains, native timed drag, exact public identity/speed/collision and safe exclusions',()=>{
 const {world,scene,fixture,body,root,contents}=dragMotionFixture([owner,peer,dead]),p=world.players[owner]
 assert(publicFootEligible(world,owner))
 const choice=available(world,owner,owner,1).find(o=>o.op==='drag')
 assert(choice&&!choice.reason,'real physical drag access '+JSON.stringify(choice))
 assert(startAid(world,owner,owner,1,choice.key))
 assert(!publicFootEligible(world,owner),'uncompleted action is authority-only')
 world.t=p.vital.job!.until;advanceAid(world,owner,false)
 assert.equal(p.vital.drag,body.root);assert.equal(body.carrier,owner);assert(root.unavailable)
 assert(!publicDragRemains(world,owner),'before real server attachment body is still at its own position')
 attach(world,body,p)
 assert.equal(publicDragRemains(world,owner),body);assert(publicFootEligible(world,owner))
 const pub=publicWorld(world),actual=pub.dead.find(b=>b.root===body.root)!,a=pub.players[owner]
 assert.equal(publicDragRemains(pub,owner),actual);assert(publicFootEligible(pub,owner));assert(!publicDragRemains(pub,peer))
 const control={...fixture.direction,run:true,slow:false,quiet:false}
 const k=localFootKinematics(pub,owner,control)!
 assert(!k.sprint);assert.equal(k.speed,.7*(a.carry.massG>a.carry.comfortG?.85:1))
 assert.equal(localFootKinematics(pub,owner,{...control,run:false,slow:true,quiet:true})!.speed,k.speed)
 const base={...fixture.start};scene.warm=new Set(cells(around(base,12)))
 const before=JSON.stringify(pub),authority={...base},predicted=previewFoot(scene,pub,base,base,control,50,k.speed)!
 moveInScene(scene,world,authority,control,k.speed)
 assert.deepEqual(predicted,authority);assert(footCorrectionSafe(scene,pub,base,base,predicted))
 assert.equal(JSON.stringify(pub),before,'prediction does not move the actual root or public body')
 const wall={...fixture.wall},native={...wall};moveInScene(scene,world,native,control,k.speed)
 const atWall=previewFoot(scene,pub,wall,wall,control,50,k.speed)
 assert(atWall&&distance(atWall,native)<1e-9)
 const guard=()=>{assert.equal(publicDragRemains(pub,owner),undefined);assert(!publicFootEligible(pub,owner))}
 actual.carrier=peer;guard();actual.carrier=owner
 actual.down=dead;guard();delete actual.down
 actual.converted='missing';guard();delete actual.converted
 actual.record=undefined;guard();actual.record=body.record
 actual.x+=.1;guard();actual.x=a.x
 actual.level=(a.level??0)+1;guard();actual.level=a.level
 pub.dead.push({...actual});guard();pub.dead.pop()
 a.carry.cart=true;guard();a.carry.cart=undefined
 a.track={deck:1,lane:'test'};guard();a.track=undefined
 const geo=pub.geo;pub.geo=undefined;guard();pub.geo=geo
 assert(publicFootEligible(pub,owner))
 scene.warm.clear();assert.equal(previewFoot(scene,pub,base,base,control,50,k.speed),undefined)
 releaseDrag(world,p);assert(!body.carrier&&!p.vital.drag&&!root.unavailable)
 assert.deepEqual(root.contents,contents);assert(verify(world.store!))
})
test('real drag root mode boundaries fence prior held input and require fresh authority',()=>{
 const p=continuousPrediction(),motion={yaw:0,pace:0,step:0,crouch:0},at={x:0,y:0,level:0},held={x:1,y:0,run:false,slow:false,quiet:false}
 const auth=(topology:string,tick:number,ack:number)=>({point:at,tick,ack,serial:1,life:1,topology,eligible:true,motion})
 const step=(v:any,c:any,ms:number)=>({...v,x:v.x+c.x*ms*.7/1000}),safe=()=>true
 p.record(1,held,0);p.accept(auth('foot',1,1),10);assert(p.pose(80,step,safe)!.x>0)
 p.record(2,held,90);p.suspend(100);p.accept(auth('drag:body-a',2,1),100);assert.equal(p.pose(150,step,safe),undefined)
 p.record(3,held,210);p.accept(auth('drag:body-a',3,3),220);assert(p.pose(280,step,safe)!.x>0)
 p.suspend(300);p.accept(auth('drag:body-b',4,3),300);assert.equal(p.pose(350,step,safe),undefined)
 p.record(4,held,410);p.accept(auth('drag:body-b',5,4),420);assert(p.pose(480,step,safe)!.x>0)
 p.suspend(500);p.accept(auth('foot',6,4),500);assert.equal(p.pose(550,step,safe),undefined)
})
