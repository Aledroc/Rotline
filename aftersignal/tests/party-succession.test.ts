import assert from 'node:assert/strict'
import test from 'node:test'
import {randomBytes,randomUUID} from 'node:crypto'
import type {WebSocket} from 'ws'
import {Parties,leaderGraceMs,type PartyState,type PartyPreview} from '../network/party.ts'
import {proofDigest} from '../network/profile-auth.ts'
const region='training',valid=(r:string)=>r===region
const identity=()=>({id:randomUUID(),proof:randomBytes(32).toString('hex')})
const socket=()=>{const packets:{party?:PartyState,partyNotice?:string}[]=[],ws={readyState:1,send:(line:string)=>packets.push(JSON.parse(line))} as unknown as WebSocket;return {ws,packets}}
function fixture(){let time=100000;const groups=new Parties(()=>time),advance=(ms:number)=>{time+=ms};return {groups,advance,now:()=>time,request:(who:ReturnType<typeof identity>,action:string,extra:Record<string,string>={})=>groups.request({...who,action,region,...extra},valid),admit:(who:ReturnType<typeof identity>)=>groups.admission(who.id,proofDigest(who.proof),region)!}}
function connect(f:ReturnType<typeof fixture>,who:ReturnType<typeof identity>,call:string){const a=f.admit(who),s=socket();assert.ok(a&&f.groups.activate(a,s.ws,{name:call,call}));return {a,...s}}
function accept(f:ReturnType<typeof fixture>,leader:ReturnType<typeof identity>,who:ReturnType<typeof identity>){const renewed=f.request(leader,'invite');assert.equal(renewed.status,200);const code=(renewed.body as PartyState).code,p=f.request(who,'resolve',{code});assert.equal(p.status,200);assert.equal(f.request(who,'accept',{ticket:(p.body as PartyPreview).ticket}).status,200)}
const state=(f:ReturnType<typeof fixture>,who:ReturnType<typeof identity>)=>f.request(who,'status').body as PartyState

test('Actual current leader disconnect alone arms one 30s timer; early same proof reconnect cancels; overdue transfer is oldest joined online, old pending and code revoked, founder remains member',()=>{
 const f=fixture(),{groups,advance,request,admit}=f,[host,oldest,second,reserved,pending]=Array.from({length:5},identity)
 assert.equal(leaderGraceMs,30000);assert.equal(request(host,'create').status,200);const main=admit(host);assert.equal(main.party.leaderOfflineUntil,undefined);advance(60000);assert.equal(request(host,'invite').status,200,'never-entered menu creator retains ordinary invitation authority')
 accept(f,host,reserved);accept(f,host,oldest);accept(f,host,second);const h=connect(f,host,'founder'),o=connect(f,oldest,'oldest'),b=connect(f,second,'second');assert.equal(main.party, h.a.party);assert.equal(state(f,host).members.length,4);assert.equal(main.party.members.get(admit(reserved).member.key)?.joined,false)
 const savedCode=(request(host,'invite').body as PartyState).code
 const preview=request(pending,'resolve',{code:savedCode}).body as PartyPreview;assert.equal(preview.preview,true);assert.equal(admit(pending),undefined)
 groups.disconnect(h.ws);const deadline=main.party.leaderOfflineUntil!,timer=main.party.handoverTimer!;assert.equal(deadline,f.now()+30000);assert.ok(timer&&!timer.hasRef());assert.equal(state(f,oldest).leader,host.id);assert.match(o.packets.at(-1)?.partyNotice??'',/30 секунд/)
 // Duplicate/stale close notifications cannot extend or replace the timer.
 groups.disconnect(h.ws);assert.equal(main.party.handoverTimer,timer);assert.equal(main.party.leaderOfflineUntil,deadline);advance(29999);assert.equal(state(f,second).leader,host.id);const r=connect(f,host,'founder');assert.equal(main.party.handoverTimer,undefined);assert.equal(main.party.leaderOfflineUntil,undefined);assert.equal(state(f,host).code,savedCode);assert.equal((request(pending,'status').body as PartyPreview).ticket,preview.ticket)
 groups.disconnect(h.ws);advance(1);assert.equal(state(f,oldest).leader,host.id);assert.equal(main.party.leaderOfflineUntil,undefined)
 // Start a distinct live disconnection and retain an actual outstanding
 // invitation with a fresh one-minute explicit acceptance ticket.
 const oldCode=(request(host,'invite').body as PartyState).code,held=request(pending,'resolve',{code:oldCode}).body as PartyPreview
 groups.disconnect(r.ws);const realDeadline=main.party.leaderOfflineUntil!;advance(29999);assert.equal(state(f,oldest).leader,host.id);assert.equal(main.party.leaderOfflineUntil,realDeadline)
 advance(1);assert.equal(state(f,second).leader,oldest.id);assert.equal(main.party.leaderOfflineUntil,undefined);assert.equal(main.party.handoverTimer,undefined);assert.equal(main.party,admit(oldest).party);assert.equal(state(f,host).members.length,4);assert.equal(state(f,oldest).code,'');assert.equal(request(pending,'accept',{ticket:held.ticket}).status,404);assert.equal(request(pending,'resolve',{code:oldCode}).status,404);assert.equal(request(host,'invite').status,403);assert.equal(admit(pending),undefined);assert.match(b.packets.at(-1)?.partyNotice??'',/Лидер группы сменился/)
 const returned=connect(f,host,'founder');assert.equal(state(f,host).leader,oldest.id);assert.equal(state(f,host).code,'');assert.equal(groups.isLeader(returned.a),false);assert.equal(request(reserved,'invite').status,403);const fresh=(request(oldest,'invite').body as PartyState).code;assert.ok(fresh&&fresh!==oldCode);assert.equal(state(f,second).code,'');assert.equal(state(f,host).code,'');assert.equal(JSON.stringify(o.packets).includes(host.proof),false)
 console.log('ROTLINE_PARTY_SUCCESSION_EXACT '+JSON.stringify({grace:leaderGraceMs,neverJoinedCreator:true,earlyReturn:true,staleClose:true,unjoinedSkipped:true,oldestAcceptedOnline:true,oldCodeAndPendingRevoked:true,founderOrdinary:true,sameParty:true,privateCode:true}))
})
test('If nobody is actually online, deadline retains no timer and no premature promotion; due returning actual member activates as successor, explicit leave cancels old timer',()=>{
 const f=fixture(),{groups,advance,request,admit}=f,[host,one,two,other]=Array.from({length:4},identity);request(host,'create');accept(f,host,one);accept(f,host,two);const h=connect(f,host,'host'),a=connect(f,one,'first'),b=connect(f,two,'second');const p=h.a.party;const code=(request(host,'invite').body as PartyState).code,held=request(other,'resolve',{code}).body as PartyPreview
 groups.disconnect(a.ws);groups.disconnect(b.ws);groups.disconnect(h.ws);advance(30000);assert.equal(state(f,one).leader,host.id);assert.equal(p.handoverTimer,undefined);assert.ok(p.leaderOfflineUntil);assert.equal(request(host,'invite').status,409,'offline expired former cannot issue further invitations');assert.equal(admit(other),undefined)
 const resumed=connect(f,two,'second');assert.equal(state(f,two).leader,two.id);assert.equal(p.leaderOfflineUntil,undefined);assert.equal(request(other,'accept',{ticket:held.ticket}).status,404);assert.equal(state(f,one).leader,two.id);const r=connect(f,host,'host');assert.equal(groups.isLeader(r.a),false)
 groups.disconnect(resumed.ws);assert.ok(p.handoverTimer);assert.equal(request(two,'leave').status,200);assert.equal(p.handoverTimer,undefined);assert.equal(p.leaderOfflineUntil,undefined);assert.equal(state(f,host).leader,host.id);advance(30000);assert.equal(state(f,host).leader,host.id,'explicit leave discarded old timer');assert.equal(admit(two),undefined);assert.equal(new Parties(()=>f.now()).admission(host.id,proofDigest(host.proof),region),undefined,'no durable group on process restart')
 // A sole actual founder who returns after the deadline keeps the group
 // only after reconnecting an actual protected socket, no reserved proxy.
 const g=fixture(),only=identity(),ghost=identity();g.request(only,'create');accept(g,only,ghost);const o=connect(g,only,'sole');g.groups.disconnect(o.ws);g.advance(30000);assert.equal(g.request(only,'invite').status,409);assert.equal(state(g,ghost).leader,only.id);connect(g,only,'sole');assert.equal(g.request(only,'invite').status,200);assert.equal(state(g,ghost).leader,only.id)
 console.log('ROTLINE_PARTY_SUCCESSION_EMPTY '+JSON.stringify({offlineExpiredInviteDenied:true,unjoinedNotPromoted:true,lateActualActivation:true,explicitLeaveClears:true,soleFounderActualReturn:true,ephemeralRestart:true}))
})
