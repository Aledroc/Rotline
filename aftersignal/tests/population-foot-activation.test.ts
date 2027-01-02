import test from 'node:test'
import assert from 'node:assert/strict'
import {populationFootActivationFixture} from './population-foot-activation-fixture.ts'
import {populationStep} from '../infected/population.ts'
import {populate} from '../infected/origin.ts'
import {visible,type Input,type Mob} from '../sim.ts'
import {inLivingView,livingViewCone} from '../infected/view-cone.ts'
import {distance} from '../worldgen/spatial.ts'
import {restore} from '../persistence.ts'
import {commonFrame} from '../inventory/public.ts'
import {boardPassenger,leaveVan} from '../worldgen/van-control.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {carFits} from '../worldgen/scene.ts'
const idle=(native=false):Input=>({x:0,y:0,run:false,slow:false,viewRadius:256,...(native?{nativeLivingView:true}:{})})
const pass=(w:ReturnType<typeof populationFootActivationFixture>['world'],input:Map<string,Input>)=>{for(let n=0;n<5;n++){w.t++;populationStep(w,input)}}
const noPrivate=(w:ReturnType<typeof populationFootActivationFixture>['world'])=>assert(!/"(?:population|populationSlot|populationGroup|nativeLivingView|lootRoot|remoteGoal)"/.test(commonFrame(w)))
test('current foot activation is outside true calm/aim view; any same-world near or legacy observer still denies',()=>{
 const {world:w,scene,route,group}=populationFootActivationFixture(['a','b']),a=w.players.a,b=w.players.b,controls=new Map<string,Input>([['a',idle(true)],['b',idle(true)]])
 const roots=Object.keys(w.store!.roots).length
 assert(visible(w,a,route.point)&&visible(w,b,route.point));assert(!inLivingView(livingViewCone(a,route.yaw,true),route.point));assert(inLivingView(livingViewCone(b,route.yaw,false),route.point))
 pass(w,controls);assert.deepEqual(group.pending,[0]);assert.equal(w.mobs.length,0);assert.equal(Object.keys(w.store!.roots).length,roots)
 // Choose exact two points on the preflighted physical walk line. Before
 // crossing the circular margin the second real observer still blocks,
 // regardless of current facing, aim or claimed zoom/radius.
 const point=(d:number)=>{const n=Math.hypot(route.dir.x,route.dir.y);return {x:route.point.x-route.dir.x/n*d,y:route.point.y-route.dir.y/n*d,level:0}}
 Object.assign(b,point(63.9));b.motion.yaw=route.yaw+Math.PI;b.aiming=true;controls.get('b')!.viewRadius=2048
 pass(w,controls);assert.deepEqual(group.pending,[0]);assert.equal(w.mobs.length,0)
 Object.assign(b,point(64.1));controls.set('a',idle(false));pass(w,controls)
 assert.deepEqual(group.pending,[0]);assert.equal(w.mobs.length,0,'legacy peer with actual open LOS remains protected')
 controls.set('a',idle(true));pass(w,controls)
 assert.equal(w.mobs.length,1);const m=w.mobs[0],root=m.lootRoot!;assert.equal(m.populationSlot,0);assert.deepEqual(group.pending,[])
 assert(distance(m,a)>64&&distance(m,b)>64&&visible(w,a,m)&&visible(w,b,m));assert(!inLivingView(livingViewCone(a,route.yaw,true),m)&&!inLivingView(livingViewCone(b,route.yaw,true),m))
 assert.ok(w.store!.roots[root].unavailable);assert.equal(Object.keys(w.store!.roots).length,roots+1);const items=[...w.store!.roots[root].contents]
 noPrivate(w);pass(w,controls);assert.equal(w.mobs.length,1);assert.equal(w.mobs[0].uid,m.uid)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),body=saved.mobs[0];assert.equal(body.uid,m.uid);assert.equal(body.lootRoot,root);assert.deepEqual(saved.store!.roots[root].contents,items);noPrivate(saved)
 console.log('ROTLINE_Q04_ACTIVATION_FOCUS '+JSON.stringify({legacyBlocked:true,actualNearBlocked:true,margin63_9:'blocked',margin64_1:'activated',uid:m.uid,rootPreserved:true,actualDistanceA:distance(a,m),actualDistanceB:distance(b,m)}))
})
test('a real cold van passenger retains the old observation guard until a legal exit; no stale foot capability',()=>{
 const {world:w,scene,route,group}=populationFootActivationFixture(['a','b']),a=w.players.a,b=w.players.b,controls=new Map<string,Input>([['a',idle(true)],['b',idle(true)]])
 const van=w.sites[1],u={x:Math.cos(route.yaw),y:Math.sin(route.yaw)}
 // The existing unique native van can physically park on this real clear
 // prior-save path; use its actual right front door and real boarding API.
 Object.assign(van,route.far,{yaw:route.yaw,speed:0,track:undefined});assert(carFits(scene,van,u))
 Object.assign(a,{x:route.far.x-u.x*4,y:route.far.y-u.y*4,level:0})
 Object.assign(b,{x:van.x+.72*u.x+1.55*u.y,y:van.y+.72*u.y-1.55*u.x,level:0})
 assert(boardPassenger(w,'b',1)&&inAnyVehicle(w,'b'));assert(distance(b,route.point)>64&&visible(w,b,route.point))
 pass(w,controls);assert.deepEqual(group.pending,[0]);assert.equal(w.mobs.length,0)
 assert(leaveVan(w,'b')&&!inAnyVehicle(w,'b'));assert(distance(b,route.point)>64)
 pass(w,controls);assert.equal(w.mobs.length,1);assert.deepEqual(group.pending,[]);assert(distance(w.mobs[0],a)>64&&distance(w.mobs[0],b)>64)
})
test('known dormant individual activates outside current native foot view with identical injury, UID, loot root and items',()=>{
 const {world:w,scene,route,group}=populationFootActivationFixture(['a','b']);w.players.b.online=false;group.pending=[];group.pendingMembers={}
 const body:Mob={...route.point,hp:73,cool:0,arms:[12,0],legs:[0,14],populationGroup:group.id,populationSlot:0};populate(w,body,'resident');group.dormant.push(body)
 const root=body.lootRoot!,items=[...w.store!.roots[root].contents],controls=new Map<string,Input>([['a',idle(false)]])
 pass(w,controls);assert.deepEqual(group.dormant,[body]);assert.equal(w.mobs.length,0)
 controls.set('a',idle(true));pass(w,controls);assert.deepEqual(w.mobs,[body]);assert.deepEqual(group.dormant,[]);assert.equal(body.hp,73);assert.deepEqual(body.arms,[12,0]);assert.deepEqual(body.legs,[0,14]);assert.deepEqual(w.store!.roots[root].contents,items)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(saved.mobs.filter(m=>m.uid===body.uid).length,1);assert.equal(saved.mobs[0].lootRoot,root);assert.deepEqual(saved.store!.roots[root].contents,items);noPrivate(saved)
})
