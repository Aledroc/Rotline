import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {limit,stow,refresh} from '../inventory/actors.ts'
import {children,rootOf,verify} from '../inventory/ledger.ts'
import {market,quote,exchange} from '../inventory/market.ts'
import {materialize,quickTake} from '../interiors/supplies.ts'
import {roomOptions} from '../interiors/actions.ts'
import {restore} from '../persistence.ts'
import {freightFixture} from './freight-fixture.ts'

test('Actual district: a finite shipped package becomes normal owned stock, sells by instance; second drawer and legacy repair persist',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 w.mobs=[]
 const p=w.players.p=spawnHero(w,'mechanic')
 p.online=true
 const s=initialize(w),{cargo,counter,pharmacy,expected}=freightFixture(w,scene)
 Object.assign(p,cargo.v.stand)
 const roots=materialize(w,cargo.f,cargo.v),root=roots[0]
 assert.equal(root.tableVersion,2)
 const box=children(s,root).find(v=>v.definitionId===expected[0]&&children(s,v).map(x=>x.definitionId+'='+x.count).join('|')===expected.slice(1).join('|'))!
 assert.ok(box?.contents.length)
 const originalIds=box.contents.slice()
 assert.equal(stow(s,'p',box,1,limit(p),false,p).code,'')
 refresh(w,'p')
 assert.equal(rootOf(s,box).owner,'p')
 assert.deepEqual(box.contents,originalIds)
 assert.equal(materialize(w,cargo.f,cargo.v)[0],root)
 assert.ok(!root.contents.includes(box.id))
 Object.assign(p,{x:w.sites[2].x,y:w.sites[2].y,level:0})
 const good=children(s,box).find(v=>quote(s,v,v.count).value>0)!
 const oldCash=s.market!.cash,credit=p.marketCredit??0,price=quote(s,good,good.count).value
 assert.ok(price>0&&oldCash>=price)
 assert.equal(exchange(w,'p',good,price,good.count),'')
 assert.equal(p.marketCredit,credit+price)
 assert.equal(s.market!.cash,oldCash-price)
 assert.equal(good.parent,market)
 assert.equal(s.items[good.id],good)
 assert.ok(!box.contents.includes(good.id))
 const c=materialize(w,counter.f,counter.v)
 assert.ok(c.every(root=>root.contents.length===1))
 Object.assign(p,counter.v.stand)
 quickTake(w,'p',counter.f,counter.v)
 assert.equal(c[0].contents.length,0);assert.equal(c[1].opened,false)
 assert.equal(w.geo!.changes[counter.v.id].empty,false)
 assert.equal(w.geo!.changes[counter.v.id].stockSection,1)
 const next=roomOptions(w,'p').find(v=>v.subject===counter.v.id&&v.op==='take')
 assert.ok(next?.label.includes('Ящик'))
 assert.equal(next?.seconds,2.4)
 const pr=materialize(w,pharmacy.f,pharmacy.v)
 assert.ok(pr.every(root=>root.profile==='pharmacy_counter'))
 // Emulate old first-only persisted public flag (does not change physical items).
 w.geo!.changes[counter.v.id].empty=true
 delete w.geo!.changes[counter.v.id].stockSection
 const snapshot=JSON.parse(JSON.stringify(w))
 const restored=restore(snapshot,w.region,scene),r=restored.players.p,rs=restored.store!
 assert.deepEqual(rs.items,snapshot.store.items)
 assert.deepEqual(rs.searched,snapshot.store.searched)
 assert.equal(restored.geo!.changes[counter.v.id].empty,false)
 assert.equal(restored.geo!.changes[counter.v.id].stockSection,1)
 Object.assign(r,{...counter.v.stand,online:true})
 quickTake(restored,'p',counter.f,counter.v,1)
 assert.equal(rs.roots[c[1].id].contents.length,0)
 assert.equal(restored.geo!.changes[counter.v.id].empty,true)
 assert.equal(restored.geo!.changes[counter.v.id].stockSection,0)
 assert.ok(verify(rs))
})
