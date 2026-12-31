import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene,begin} from './ward.ts'
import {startAid,advanceAid,healthView} from '../survival/aid.ts'
import {wound} from '../survival/trauma.ts'
import {grant} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'

test('Actual two-person care: target can privately decline, moving or a new injury cancels exactly, normal ongoing status does not; persists',()=>{
 const {w,s,p,q,run}=ward(3)
 wound(w,'p',3,4,'cut')
 const dressing=grant(w,'q','med_01'),count=dressing.count
 function start(){return begin(w,'q','treat','p',3,dressing.id)}
 start()
 const got=healthView(w,'p').incoming[0]
 assert.ok(got)
 assert.equal(got.helper,'q')
 assert.equal(healthView(w,'r','p').incoming.length,0)
 assert.equal(healthView(w,'q','p').incoming.length,0)
 assert.ok(!JSON.stringify(got).includes(dressing.id))
 assert.equal(startAid(w,'r','r',3,got.key),false)
 assert.ok(q.vital.job)
 assert.equal(startAid(w,'p','p',3,got.key),true)
 assert.ok(!q.vital.job)
 assert.equal(s.items[dressing.id].count,count)
 assert.ok(p.body[3].loss)
 start()
 const next=healthView(w,'p').incoming[0]
 assert.notEqual(next.key,got.key)
 assert.equal(startAid(w,'p','p',3,got.key),false)
 const x=p.x;p.x+=.2
 advanceAid(w,'q',false)
 assert.ok(!q.vital.job);assert.equal(s.items[dressing.id].count,count)
 p.x=x
 start()
 wound(w,'p',6,1,'bruise') // in-game different body-zone event
 advanceAid(w,'q',false)
 assert.ok(!q.vital.job);assert.equal(s.items[dressing.id].count,count)
 const work=start(),before=p.hp
 run(Math.ceil(work.ms/50))
 assert.ok(!q.vital.job);assert.equal(p.body[3].loss,0)
 assert.equal(p.body[3].bandaged,true);assert.ok(p.hp<before)
 assert.equal(s.items[dressing.id]?.count??0,count-1)
 assert.equal(healthView(w,'p').incoming.length,0)
 assert.ok(verify(s))
 const nextWorld=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 assert.equal(nextWorld.players.p.body[3].bandaged,true)
 assert.equal(nextWorld.players.q.vital.job,undefined)
 assert.equal(nextWorld.store!.items[dressing.id]?.count??0,count-1)
 assert.ok(verify(nextWorld.store!))
})
