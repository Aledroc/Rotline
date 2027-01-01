import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {ground,updateCarry} from '../inventory/actors.ts'
import {issue,touch} from '../inventory/ledger.ts'
import {cartId,cartSpeedFactor} from '../inventory/cart-service.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'
import {moveInScene,ordinaryWalk} from '../worldgen/locomotion.ts'
import {distance} from '../worldgen/spatial.ts'
/** A real packaged OSM ground-floor route. Seed only existing actor and
 * physical item poses; no changes to native building or movement geometry. */
export function cartMotionFixture(ids:[string,string]){
 const region='osm-47.141,9.521~map',scene=buildScene(region),world=district(region,scene)
 world.mobs=[]
 const directions=[{key:'d',back:'a',x:1,y:1},{key:'a',back:'d',x:-1,y:-1},{key:'w',back:'s',x:-1,y:1},{key:'s',back:'w',x:1,y:-1}]
 const preferred=scene.plans.get('osm/way/1056616220@0/0/0')
 const plans=[...(preferred?[preferred]:[]),...scene.map.plans.filter(p=>p.level===0&&(p.uses.some(u=>u.kind==='home')||['house','residential','apartments'].includes(p.kind))&&p!==preferred).slice(0,8)]
 const condition=30,speed=2.45*cartSpeedFactor(condition)
 type Route={start:Position,wall:Position,direction:typeof directions[number],plan:string,travel:number,peer:Position,cartOnly:boolean,footAfter:Position,footGain:number}
 let preferredRoute:Route|undefined,fallback:Route|undefined
 outer:for(const plan of plans){
  for(let y=plan.bounds.bottom+.8;y<plan.bounds.top-.6;y+=.5)for(let x=plan.bounds.left+.8;x<plan.bounds.right-.6;x+=.5){
   const start={x,y,level:0}
   if(planAt(scene,start)?.id!==plan.id||!clear(world,start)||!traversable(scene,world,start,start,'cart'))continue
   for(const direction of directions){
    const len=Math.hypot(direction.x,direction.y),right={x:direction.x/len,y:direction.y/len},ahead={x:x+right.x*1.65,y:y+right.y*1.65,level:0}
    if(!traversable(scene,world,start,ahead,'cart'))continue
    const peer=Array.from({length:8},(_,i)=>({x:x+Math.cos(i*Math.PI/4)*1.25,y:y+Math.sin(i*Math.PI/4)*1.25,level:0})).find(p=>clear(world,p)&&planAt(scene,p)?.id===plan.id&&traversable(scene,world,start,p,'walk'))
    if(!peer)continue
    const probe:Position={...start};let meters=0,stops=0,inside=true
    for(let i=0;i<75;i++){
     const old={...probe};moveInScene(scene,world,probe,direction,speed,false,true);const step=distance(probe,old);meters+=step;stops=step<1e-6?stops+1:0
     if(probe.track||planAt(scene,probe)?.id!==plan.id){inside=false;break}
     if(stops>=5)break
    }
    if(!inside||stops<5||meters<1.65||meters>5.1||distance(start,probe)<1.4)continue
    const foot:Position={...probe}
    for(let i=0;i<20;i++)moveInScene(scene,world,foot,direction,ordinaryWalk)
    const footGain=distance(probe,foot),cartOnly=footGain>.6&&!foot.track&&traversable(scene,world,probe,foot,'walk')&&!traversable(scene,world,probe,foot,'cart')
    const result={start,wall:{...probe},direction,plan:plan.id,travel:meters,peer,cartOnly,footAfter:foot,footGain}
    fallback??=result
    if(cartOnly){preferredRoute=result;break outer}
   }
  }
 }
 const fixture=preferredRoute??fallback;assert(fixture,'actual packaged ground-floor cart route has a real obstruction')
 for(const [i,id] of ids.entries()){
  const p=world.players[id]=spawnHero(world,'medic',i);readyActor(world,id)
  Object.assign(p,i?fixture.peer:fixture.start,{hp:100,water:100,food:100,energy:100,alertness:100})
 }
 const s=world.store!,owner=world.players[ids[0]],bin=ground(s,owner,'Грузовая тележка'),cart=issue(s,bin,cartId),cargo=issue(s,cart,'pantry_07',2)
 cart.durability=condition;touch(s,cart);updateCarry(world)
 assert.equal(owner.carry.cart,undefined)
 return {world,scene,fixture,cart,cargo,condition,speed}
}
