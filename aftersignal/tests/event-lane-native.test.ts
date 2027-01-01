import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,visible,dist} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {audible} from '../sound/propagation.ts'
import {emit,type Cue} from '../sound/events.ts'
import {prepareContact,texture} from '../sound/contact.ts'
import {groundStep} from '../sound/surface-sfx.ts'
import {commonFrame,recipientFrame,worldFrame} from '../inventory/public.ts'

test('actual native authorized first cue projection and existing recipient suffix byte contract',()=>{
 const w=district('training',buildScene('training')),a='a',b='b'
 const actor=w.players[a]=spawnHero(w,'mechanic'),peer=w.players[b]=spawnHero(w,'medic',1)
 Object.assign(actor,{x:930,y:910,level:0});Object.assign(peer,{x:932,y:910,level:0})
 w.mobs=[];initialize(w,'event-lane-native')
 const position={x:930.4,y:910.2,level:0,t:w.t}
 emit(w,{...position,type:'step',emitter:'concealed-source'});emit(w,{...position,type:'hurt',emitter:'concealed-source'})
 const cues=audible(w,a);assert.equal(cues.length,2)
 const expected=(cue:Cue)=>({distance:cue.cost??dist(actor,cue),radius:cue.radius??(cue.type==='shot'?110:40),dx:cue.x-actor.x,dy:cue.y-actor.y,kind:cue.type==='step'&&!cue.action?groundStep(w,cue):texture(cue),clear:!cue.indirect&&((cue.cost??dist(actor,cue))<.1||visible(w,actor,cue,false))})
 const before=cues.map(c=>prepareContact(w,a,c));assert.deepEqual(before,cues.map(expected));assert(cues.every(c=>!Object.hasOwn(c,'emitter')))
 const peerCues=audible(w,b);assert(peerCues.length===2);assert.notDeepEqual(peerCues.map(c=>prepareContact(w,b,c)),before)
 const prefix=commonFrame(w),ordinary=worldFrame(w,a,prefix,4,0),r=recipientFrame(w,a,[])
 const direct=worldFrame(w,a,prefix,4,0,undefined,r,true),native=JSON.parse(ordinary),experimental=JSON.parse(direct)
 assert.deepEqual(experimental,{...native,events:[],eventLaneV1:1})
 assert.deepEqual(native.events,cues)
 assert.equal(ordinary,worldFrame(w,a,prefix,4,0,undefined,recipientFrame(w,a,cues)))
 actor.x+=2;w.t+=5
 assert.deepEqual(audible(w,a),cues,'existing propagated first observation remains immutable')
 assert.notDeepEqual(cues.map(c=>prepareContact(w,a,c)),before,'delayed playback must not query the moved actor')
 assert.deepEqual(before.map(x=>x?.dx),cues.map(c=>c.x-930))
})
