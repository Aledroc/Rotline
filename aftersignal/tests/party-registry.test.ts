import assert from 'node:assert/strict'
import {test} from 'node:test'
import {randomBytes,randomUUID} from 'node:crypto'
import type {WebSocket} from 'ws'
import {Parties,type PartyState,type PartyPreview} from '../network/party.ts'
import {proofDigest} from '../network/profile-auth.ts'
import {partySpawn,partyThreatRadius,partyFallbackRadius} from '../network/party-spawn.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {partyDangerFixture} from './party-spawn-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {traversable} from '../worldgen/scene.ts'
const proof=()=>randomBytes(32).toString('hex'),valid=(q:string)=>q==='training'
const fake=()=>{const messages:unknown[]=[],socket={readyState:1,send:(value:string)=>messages.push(JSON.parse(value))} as unknown as WebSocket;return {messages,socket}}
test('party code, bound pending proof, live roster, explicit leave and expiry',()=>{
 let now=1000;const groups=new Parties(()=>now),a=randomUUID(),b=randomUUID(),x=proof(),y=proof(),bad=proof()
 const created=groups.request({action:'create',id:a,proof:x,region:'training'},valid);assert.equal(created.status,200);const group=created.body as PartyState;assert.match(group.code,/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/)
 assert.equal(groups.request({action:'resolve',code:group.code,id:b,proof:'notproof'},valid).status,403)
 const preview=groups.request({action:'resolve',code:group.code,id:b,proof:y},valid);assert.equal(preview.status,200);assert.equal(groups.admission(b,proofDigest(y),'training'),undefined);assert.equal(groups.request({action:'accept',ticket:(preview.body as PartyPreview).ticket,id:b,proof:y},valid).status,200)
 assert.equal(groups.admission(b,proofDigest(bad),'training'),undefined);assert.equal(groups.admission(b,proofDigest(y),'other'),undefined)
 const first=groups.admission(a,proofDigest(x),'training')!,second=groups.admission(b,proofDigest(y),'training')!,f=fake(),g=fake()
 assert.deepEqual(groups.friends(second),[]);groups.activate(first,f.socket,{name:'Хозяин',call:'Маяк'});assert.deepEqual(groups.friends(second),[a]);groups.activate(second,g.socket,{name:'Гость',call:'Ива'});assert.equal((f.messages.at(-1) as {party:PartyState}).party.members.length,2)
 assert.ok(!JSON.stringify(f.messages).includes(x));assert.ok(!JSON.stringify(f.messages).includes(proofDigest(x)!));groups.disconnect(g.socket);assert.equal((f.messages.at(-1) as {party:PartyState}).party.members.find(m=>m.id===b)?.online,false)
 groups.leaveSocket(f.socket);assert.equal(groups.admission(a,proofDigest(x),'training'),undefined);assert.equal(groups.isLeader(second),true)
 now+=2*60*60*1000+1;assert.equal(groups.request({action:'resolve',code:group.code,id:a,proof:x},valid).status,404)
})
test('safe party spawn is server-derived, only online living same-floor friend',()=>{
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];const p=spawnHero(w,'mechanic',0);Object.assign(p,{x:900,y:908,level:0,online:true});w.players.friend=p
 const q=partySpawn(w,scene,['unknown','friend']);assert.ok(q&&clear(w,q.position));assert.equal(q.position.level,p.level);assert.ok(q.distance>=.7&&q.distance<=5&&!q.fallback)
 p.online=false;assert.equal(partySpawn(w,scene,['friend']),undefined);p.online=true;p.hp=0;assert.equal(partySpawn(w,scene,['friend']),undefined)
})

test('native training friend danger20m, physically reachable same-floor reserve, safe alternate friend and exhausted reserve fail closed',()=>{
 const {scene,world:w,host:p,infected}=partyDangerFixture();const saved={x:p.x,y:p.y,level:p.level},mob={...w.mobs[0]};let q=partySpawn(w,scene,['host']);assert.ok(q?.fallback&&q.threatened);assert.ok(q.distance>5&&q.distance<=partyFallbackRadius);assert.ok(distance(q.position,infected)>partyThreatRadius);assert.ok(clear(w,q.position));assert.equal(q.position.level,p.level);assert.ok(traversable(scene,w,p,q.position,'walk'),'native fixture reserve has continuous actual ground path');assert.deepEqual({x:p.x,y:p.y,level:p.level},saved)
 const fallback=q.distance,clearance=distance(q.position,infected)
 // Dead bodies and a different-level body at identical XY do not count as a
 // physical same-floor threat (synthetic classification-only unit fixture).
 w.mobs=[{...mob,hp:0},{...mob,level:1}];q=partySpawn(w,scene,['host']);assert.ok(q&&!q.fallback&&q.distance<=5)
 w.mobs=[mob];const friend=spawnHero(w,'mechanic',1);Object.assign(friend,{x:932,y:906,level:0,online:true});assert.ok(clear(w,friend)&&distance(friend,mob)>partyThreatRadius);w.players.alternate=friend;q=partySpawn(w,scene,['host','alternate']);assert.ok(q&&!q.fallback&&distance(q.position,friend)<=5&&distance(q.position,mob)>partyThreatRadius)
 delete w.players.alternate
 // Explicit focused-only dense setup; all placed bodies are in actually
 // clear native cells. The reserve must not create an unsafe actor.
 w.mobs=[];for(let x=p.x-45;x<=p.x+45;x+=6)for(let y=p.y-45;y<=p.y+45;y+=6){const at={x,y,level:p.level};if(clear(w,at))w.mobs.push({...at,hp:100,cool:0})}
 assert.equal(partySpawn(w,scene,['host']),undefined);assert.deepEqual({x:p.x,y:p.y,level:p.level},saved)
 console.log('ROTLINE_PARTY_SPAWN '+JSON.stringify({dangerRadius:partyThreatRadius,reserveRadius:partyFallbackRadius,actualTrainingThreat:distance(p,infected),fallback,clearance,otherFloorIgnored:true,safeOtherFriend:true,exhaustedDenied:true,savedUnchanged:true}))
})
