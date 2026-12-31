import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,move,type Input,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {carFits,onMap,traversable,change,type Position,type Scene} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {cells,around} from '../worldgen/spatial.ts'
import {streamState,canAdvance,type RegionStream} from '../worldgen/sync.ts'
import {moveInScene,movementHz,ordinaryWalk} from '../worldgen/locomotion.ts'
import {localMotionGrant} from '../network/local-motion-grant.ts'
import {readyActor} from '../inventory/state.ts'
import {commonFrame,worldFrame} from '../inventory/public.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'

/** Exact old geospatial branch from c48184e8, independent test reference. */
function previousMove(scene:Scene,w:World,p:Position,d:{x:number,y:number},speed:number,car=false,tiles?:RegionStream,cart=false){
 if(!d.x&&!d.y)return
 const k=speed/20/(Math.hypot(d.x,d.y)||1),x=p.x+d.x*k,y=p.y+d.y*k
 if(tiles&&!canAdvance(tiles,{x,y},car?2.7:.41))return
 const attempt=(x:number,y:number)=>{
  const next={x,y,level:p.level},track=nextSurface(scene,w,p,next,car)
  if(track===null)return false
  if(track){if(!onMap(scene,next,car?2.7:.41))return false}
  else if(car?!carFits(scene,next,{x:1,y:0}):!traversable(scene,w,p.track?next:p,next,cart?'cart':'walk'))return false
  p.track=track;p.x=x;p.y=y;return true
 }
 if(!attempt(x,y)){attempt(x,p.y);attempt(p.x,y)}
}
test('extracted movement kernel equals original for real scene, diagonal/axis fallback, tiles and vehicle/cart',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 assert.equal(movementHz,20);assert.equal(ordinaryWalk,3.6)
 const spawn=scene.map.spawn[0],points:Position[]=[{...spawn},{...w.sites[1],level:0},{...w.sites[0],level:0},...w.sites.slice(2,5).map(q=>({...((q.outside??q)),level:0}))]
 for(const p of points)for(const d of [{x:0,y:0},{x:1,y:0},{x:1,y:-1},{x:-1,y:1}])for(const kind of ['walk','cart','car'])for(const blocked of [false,true]){
  const old:Position={x:p.x,y:p.y,level:p.level??0},next={...old},a=streamState(),b=streamState()
  if(!blocked){a.ready=new Set(cells(around(old,8)));b.ready=new Set(a.ready)}
  const car=kind==='car',cart=kind==='cart',speed=car?12:cart?2.45:3.6
  previousMove(scene,w,old,d,speed,car,a,cart);move(w,next,d,speed,car,b,cart)
  assert.deepEqual(next,old);assert.equal(a.warning,b.warning)
 }
})
test('server grant is narrow, tile-certified, per recipient and disappears for unsafe state',()=>{
 const scene=buildScene('training'),w=district('training',scene),id='predict-test',p=w.players[id]=spawnHero(w,'medic',0)
 readyActor(w,id);p.online=true;p.hp=100;p.bag={};p.carry.massG=0;p.carry.comfortG=20000;p.carry.cart=undefined as any
 p.water=p.food=p.energy=100;p.motion.crouch=0
 const tiles=streamState(),input:Input={x:0,y:0,run:false,slow:false,tiles}
 let grant
 search:for(let y=960;y<=982;y++)for(let x=998;x<=1028;x++){
  Object.assign(p,{x,y,level:0});tiles.ready=new Set(cells(around(p,4)));tiles.warm=new Set(tiles.ready);tiles.serial=1
  grant=localMotionGrant(w,id,input,1,new Set())
  if(grant)break search
 }
 assert(grant,'ordinary outdoor mode must be granted')
 assert.equal(grant.ack,1);assert.equal(grant.serial,1)
 // The outdoor certification only sees immutable road/wall/plan geometry.
 // An unrelated stock metadata patch must not revoke the movement grant.
 change(w,w.sites[0].plan!,{empty:true})
 assert.deepEqual(localMotionGrant(w,id,input,1,new Set()),grant)
 assert.equal(JSON.parse(commonFrame(w)+'}').motionGrant,undefined)
 assert.deepEqual(JSON.parse(worldFrame(w,id,undefined,1,0,grant)).motionGrant,grant)
 assert.equal(JSON.parse(worldFrame(w,id,undefined,1,0)).motionGrant,undefined)
 const snapshots=roomSnapshots(),read=snapshotReader()
 const first=snapshots.capture(commonFrame(w),w.t,true)!
 assert.deepEqual(read.read(JSON.parse(worldFrame(w,id,first.full,1,0,grant)))!.motionGrant,grant)
 w.t++
 const second=snapshots.capture(commonFrame(w),w.t,true)!
 assert.equal(read.read(JSON.parse(worldFrame(w,id,second.compact??second.full,1,0)))!.motionGrant,undefined)
 assert.equal(localMotionGrant(w,id,input,1,new Set([id])),undefined)
 assert.equal(localMotionGrant(w,id,{...input,run:true},1,new Set()),undefined)
 const oldLevel=p.level;p.level=1;assert.equal(localMotionGrant(w,id,input,1,new Set()),undefined);p.level=oldLevel
 const ready=tiles.ready;tiles.ready=new Set();assert.equal(localMotionGrant(w,id,input,1,new Set()),undefined);tiles.ready=ready
 p.aiming=true;assert.equal(localMotionGrant(w,id,input,1,new Set()),undefined)
})

