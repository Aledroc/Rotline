import assert from 'node:assert/strict'
import test from 'node:test'
import {crateCarryFixture} from './crate-carry-fixture.ts'
import {tick,action,clear,visible,type Input} from '../sim.ts'
import {crateDoorwayFree,crateDrop,crateGripReason,crateReserved,gripCrate,releaseCrateGrip} from '../inventory/crate-carry.ts'
import {roomOptions,useRoom,exactIntentOf,portalOptions} from '../interiors/actions.ts'
import {freeHands} from '../survival/model.ts'
import {rollDrops,refresh,limit,stow} from '../inventory/actors.ts'
import {used,mass,verify,rootOf} from '../inventory/ledger.ts'
import {view} from '../inventory/access.ts'
import {beginInventory,ref} from '../inventory/commands.ts'
import {commonState} from '../inventory/public.ts'
import {publicFootEligible} from '../network/preview-foot.ts'
import {collapse,disconnect} from '../survival/lifecycle.ts'
import {restore} from '../persistence.ts'
import {distance} from '../worldgen/spatial.ts'
import {traversable,localWalls,setOpen,isOpen,doorwayFree} from '../worldgen/scene.ts'
import type {World} from '../sim.ts'
const idle:Input={x:0,y:0,run:false,slow:false}
const choice=(w:World,id:string)=>roomOptions(w,id).find(x=>x.op==='crate-grip')!
function grip(w:World,id:string){const o=choice(w,id);assert.ok(o&&!o.reason,o?.reason);assert.ok(useRoom(w,id,exactIntentOf(o)));assert.ok(w.players[id].vital.crateGrip)}
test('Actual heavy crate, independent two grips, own input only, physical wall sweep, exact ledger, no saved grip/recovery and release on disconnect',()=>{
 const {world:w,scene,root,crate,stock,grams,route,initial,wall}=crateCarryFixture(['a','b','c']),s=w.store!,a=w.players.a,b=w.players.b,c=w.players.c,oldA=a.carry.massG,oldB=b.carry.massG
 const drop=()=>crateDrop(w,root.id)!,where=()=>root.where!,contents=crate.contents.slice(),allIDs=Object.keys(s.items).sort()
 assert.equal(stow(s,'a',crate,1,limit(a),true,a).code,'OVERLOAD');assert.ok(view(w,'c').roots.some(x=>x.id===root.id))
 const stale=exactIntentOf(choice(w,'b'));grip(w,'a');assert.equal(a.carry.hands,2);assert.equal(freeHands(a),0);assert.equal(a.carry.massG,oldA);assert.ok(crateReserved(w,root.id));assert.equal(a.vital.crateGrip?.paired,false);assert.deepEqual(drop().crate?.grips,[true,false]);assert.ok(!view(w,'c').roots.some(x=>x.id===root.id));assert.ok(!view(w,'a').roots.some(x=>x.id===root.id))
 const third=beginInventory(w,'c',{v:1,type:'Retrieve',commandId:'third-crate',inputSeq:1,from:ref(root),itemId:crate.id,itemRev:crate.rev,count:1});assert.equal(third?.code,'NO_ACCESS')
 for(let i=0;i<5;i++)tick(w,new Map([['a',idle],['b',idle],['c',idle]]));assert.equal(distance(where(),initial),0);assert.ok(!useRoom(w,'b',stale));assert.ok(!b.vital.crateGrip);grip(w,'b')
 assert.deepEqual(drop().crate?.grips,[true,true]);assert.equal(a.carry.massG,oldA+grams/2);assert.equal(b.carry.massG,oldB+grams/2);assert.equal(a.carry.hands,2);assert.equal(b.carry.hands,2);assert.equal(freeHands(b),0)
 refresh(w,'a');refresh(w,'b');rollDrops(w);assert.equal(a.carry.massG,oldA+grams/2);assert.equal(b.carry.hands,2);assert.deepEqual(drop().crate?.grips,[true,true]);assert.ok(!publicFootEligible(commonState(w) as World,'a'))
 const malicious=beginInventory(w,'a',{v:1,type:'TakeAll',commandId:'held-crate',inputSeq:2,from:ref(root)});assert.equal(malicious?.code,'BUSY')
 const beforeA={x:a.x,y:a.y},beforeB={x:b.x,y:b.y},real:Input={x:route.x,y:route.y,run:true,slow:false}
 for(let i=0;i<40;i++)tick(w,new Map([['a',real],['b',idle],['c',idle]]))
 assert.equal(distance(b,beforeB),0);const single=distance(a,beforeA);assert.ok(single>.05&&single<.68);assert.ok(distance(where(),initial)<.34)
 const bothStart={...where()};let terminal={...where()},stable=0
 for(let i=0;i<260;i++){const prior={...where()};tick(w,new Map([['a',real],['b',real],['c',idle]]));assert.ok(a.vital.crateGrip&&b.vital.crateGrip);assert.ok(a.motion.pace<=.9+.0001&&b.motion.pace<=.9+.0001)
  if(distance(prior,where())<1e-7)stable++;else stable=0
  terminal={...where()};if(stable>=12)break}
 assert.ok(distance(bothStart,terminal)>3,'real cooperative travel');assert.ok(stable>=12,'actual obstruction eventually stops joint path')
 assert.ok(!traversable(scene,w,where(),{x:where().x+route.x*.8,y:where().y+route.y*.8,level:0},'cart'),'real wall ahead');assert.deepEqual(crate.contents,contents);assert.equal(rootOf(s,crate).id,root.id);assert.equal(used(s,crate),22000);assert.deepEqual(Object.keys(s.items).sort(),allIDs);assert.ok(verify(s))
 const physical=JSON.parse(JSON.stringify(w));assert.ok(!Object.hasOwn(physical.players.a.vital,'crateGrip')&&!Object.hasOwn(physical.players.b.vital,'crateGrip'));const loaded=restore(physical,w.region,scene);assert.deepEqual(loaded.store!.roots[root.id].where,terminal);assert.deepEqual(loaded.store!.items[crate.id].contents,stock);assert.ok(!loaded.players.a.vital.crateGrip&&!loaded.players.b.vital.crateGrip&&loaded.players.a.carry.hands===0&&loaded.players.b.carry.hands===0);assert.ok(!crateReserved(loaded,root.id));assert.deepEqual(crateDrop(loaded,root.id)?.crate?.grips,[false,false])
 action(w,'a','Escape',{x:0,y:0});assert.ok(!a.vital.crateGrip&&!b.vital.crateGrip);assert.equal(a.carry.massG,oldA);assert.equal(b.carry.massG,oldB);assert.equal(a.carry.hands,0);assert.equal(b.carry.hands,0);assert.ok(!crateReserved(w,root.id));assert.deepEqual(drop().crate?.grips,[false,false]);assert.deepEqual(where(),terminal);assert.ok(view(w,'a').roots.some(x=>x.id===root.id))
 grip(w,'a');grip(w,'b');disconnect(w,'b');assert.ok(!crateReserved(w,root.id)&&!a.vital.crateGrip&&!b.vital.crateGrip);assert.deepEqual(where(),terminal);assert.deepEqual(crate.contents,stock);assert.ok(verify(s))
 grip(w,'a');grip(w,'b');collapse(w,'a');assert.ok(a.vital.down&&!a.vital.crateGrip&&!b.vital.crateGrip&&!crateReserved(w,root.id));assert.deepEqual(where(),terminal);assert.deepEqual(crate.contents,stock);assert.ok(verify(s))
 console.log('ROTLINE_REAL_CRATE_CARRY '+JSON.stringify({root:root.id,crate:crate.id,stock,grams,share:grams/2,singleActorMovement:single,partnerForcedMotion:0,jointDistance:distance(bothStart,terminal),wall,stableTicks:stable,blockedThird:true,oldIDsExact:true,carryAfterRefresh:true,transientNotSaved:true,restart:true,disconnectRelease:true,collapseRelease:true}))
})

test('Actual local mapped door refuses closing through a physical placed crate',()=>{
 const {world:w,scene,root,crate,stock}=crateCarryFixture(['a','b','c']),c=w.players.c,s=w.store!
 const doors=w.sites.filter((_,i)=>i!==1).flatMap(site=>localWalls(w,{x:site.x,y:site.y,level:0},24)).filter(e=>e.kind==='door'&&e.level===0&&!w.geo!.changes[e.id]?.broken)
 let checked=false
 for(const door of doors){if(checked)break;const mid={x:(door.a.x+door.b.x)/2,y:(door.a.y+door.b.y)/2,level:0},L=distance(door.a,door.b),nx=(door.b.y-door.a.y)/L,ny=(door.a.x-door.b.x)/L
  if(!doorwayFree(door,[w.players.a,w.players.b]))continue
  const was=isOpen(w,door);if(!was)setOpen(w,door,true)
  if(!traversable(scene,w,mid,mid,'cart')){if(!was)setOpen(w,door,false);continue}
  for(const sign of [-1,1]){const at={x:mid.x+nx*sign*.95,y:mid.y+ny*sign*.95,level:0},away={x:mid.x-nx*sign*.9,y:mid.y-ny*sign*.9,level:0}
   if(!clear(w,at)||!visible(w,at,mid,false)||!traversable(scene,w,away,away,'cart'))continue
   // Isolated fixture of an already transported real crate occupying a real
   // open door; no claim that this particular doorway was crossed live.
   Object.assign(c,at);root.where=away;rollDrops(w)
   const prior=portalOptions(w,'c',door).find(o=>o.op==='close');if(!prior||prior.reason)continue
   root.where=mid;rollDrops(w)
   const denied=portalOptions(w,'c',door).find(o=>o.op==='close');if(!denied||denied.reason!=='Проход занят')continue
   assert.equal(crateDoorwayFree(w,door),false);assert.ok(useRoom(w,'c',exactIntentOf(denied)));assert.ok(isOpen(w,door));assert.deepEqual(crate.contents,stock)
   root.where=away;rollDrops(w);assert.ok(crateDoorwayFree(w,door));const allowed=portalOptions(w,'c',door).find(o=>o.op==='close')!;assert.ok(allowed&&!allowed.reason);assert.ok(useRoom(w,'c',exactIntentOf(allowed)));assert.ok(!isOpen(w,door));assert.deepEqual(crate.contents,stock);assert.ok(verify(s));checked=true;console.log('ROTLINE_REAL_CRATE_DOOR '+JSON.stringify({door:door.id,blocked:true,clearClosed:true,stockPreserved:true}));break
  }
  if(!checked&&!was)setOpen(w,door,false)
 }
 assert.ok(checked,'actual mapped ground door with adequate crate clearance')
})
