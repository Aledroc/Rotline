import test from 'node:test'
import assert from 'node:assert/strict'
import {stairMotionFixture} from './stair-motion-fixture.ts'
import {exactIntentOf,roomOptions,useRoom,workRoom} from '../interiors/actions.ts'
import {continuousPrediction,type FootControl} from '../network/continuous-prediction.ts'
import {visualHistory,type VisualEntity} from '../network/visual-history.ts'
import {localFootKinematics,previewFoot,footCorrectionSafe,publicFootEligible} from '../network/preview-foot.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {moveInScene,slowWalk} from '../worldgen/locomotion.ts'
import type {MotionPoint} from '../network/local-prediction.ts'
import type {Position} from '../worldgen/scene.ts'
const idle:FootControl={x:0,y:0,run:false,slow:false,quiet:false}
test('actual reciprocal authored stairs: timed authoritative completion, held movement cancels; local and peer visual histories fence physical floor',()=>{
 const {world:w,scene,route}=stairMotionFixture(['a','b']),p=w.players.a,client={...scene,warm:new Set(cells(around(p,128)))},motion={yaw:0,step:0,pace:0,crouch:0},r=continuousPrediction(),h=visualHistory()
 const ctrl:FootControl={...idle,x:route.dir.x,y:route.dir.y,slow:true},authority=(tick:number,ack:number,point:Position,eligible:boolean)=>({point,tick,ack,serial:1,life:p.vital.life,topology:'same geometry',eligible,motion})
 const advance=(from:MotionPoint,input:FootControl,ms:number)=>{const k=localFootKinematics(w,'a',input);return k&&previewFoot(client,w,p,from,input,ms,k.speed)}
 const guard=(a:MotionPoint,b:MotionPoint)=>footCorrectionSafe(client,w,p,a,b)
 const visual=(point:Position):VisualEntity=>({key:'actual-a',entity:point,kind:'walk',identity:'life1',maxSpeed:6,motion})
 const at={...route.start};assert(publicFootEligible(w,'a',client));r.record(1,idle,0);r.accept(authority(1,1,p,true),0);assert(r.pose(0,advance,guard));h.capture([visual(at)],0,'geometry')
 r.record(2,ctrl,0);const shown=r.pose(180,advance,guard)!;assert(shown.level===0&&distance(shown,at)>.1)
 // The actual server uses the same floor until the job finishes. No crossed
 // stair implied by a local pose or by a held key.
 for(let i=0;i<5;i++)moveInScene(scene,w,p,ctrl,slowWalk)
 const pick=(op:string,subject:string)=>{const option=roomOptions(w,'a').find(o=>o.op===op&&o.subject===subject&&!o.reason);assert(option);return exactIntentOf(option)}
 const up=pick('up',route.ground.id),ground={x:p.x,y:p.y,level:p.level};assert(useRoom(w,'a',up));assert.equal(p.job?.until,w.t+24);assert.equal(p.level,0)
 assert(workRoom(w,'a',true)&&!p.job&&p.level===0,'real non-neutral movement cancels before any floor switch')
 // Actual neutral menu control precedes discrete job. Rejected frame and
 // old control cannot be replayed as a cross-floor preview.
 r.record(3,idle,190);r.suspend(200);assert(useRoom(w,'a',up));assert(!publicFootEligible(w,'a',client));r.accept(authority(2,3,p,false),210);assert.equal(r.pose(211,advance,guard),undefined)
 for(let n=0;n<23;n++){w.t++;assert.equal(workRoom(w,'a',false),false);assert.equal(p.level,0)}
 w.t++;assert(workRoom(w,'a',false));assert.equal(p.level,1);assert(!p.job&&distance(p,route.upper.stand)<1e-8)
 const upper={x:p.x,y:p.y,level:p.level};r.record(4,idle,1400);r.accept(authority(26,4,p,true),1410);const painted=r.pose(1410,advance,guard)!;assert.equal(painted.level,1);assert(distance(painted,p)<1e-8&&painted.motion.pace===0)
 h.capture([visual(ground)],1350,'geometry');h.capture([visual(upper)],1410,'geometry');assert(distance(h.pose(upper,1411),upper)<1e-8,'same actual reciprocal stair immediately selects destination history')
 assert(!guard(ground,upper),'visual collision correction cannot cross floors')
 const down=pick('down',route.upper.id);assert(useRoom(w,'a',down));for(let n=0;n<24;n++){w.t++;workRoom(w,'a',false)}assert.equal(p.level,0);assert(distance(p,route.ground.stand)<1e-8&&!p.job)
 r.reset();assert.equal(r.pose(2600,advance,guard),undefined)
 console.log('ROTLINE_STAIR_FOCUSED '+JSON.stringify({region:w.region,ground:route.ground.id,upper:route.upper.id,approachMeters:route.approachMeters,groundBefore:ground,upperAfter:upper,upTicks:24,downTicks:24}))
})
