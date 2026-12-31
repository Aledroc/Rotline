import test from 'node:test'
import assert from 'node:assert/strict'
import {PongLease,leaseOptions} from '../network/socket-lease.ts'
import {RecoveryPlan,ReceiveWatch,retryDelays} from '../network/recovery.ts'

test('Pong lease requires matching response, expires in time and grants a fresh probe after server stall',()=>{
 const timing=leaseOptions(250,750),lease=new PongLease(0,timing)
 assert.throws(()=>leaseOptions(249,750))
 assert.throws(()=>leaseOptions(500,750))
 assert.deepEqual(lease.sweep(249),{kind:'wait'})
 const first=lease.sweep(250);assert.equal(first.kind,'probe')
 if(first.kind!=='probe')throw Error('probe expected')
 assert.equal(lease.pong('stale',300),false)
 assert.deepEqual(lease.sweep(999),{kind:'wait'})
 assert.deepEqual(lease.sweep(1000),{kind:'expire'})
 const resumed=lease.sweep(6000,true);assert.equal(resumed.kind,'probe')
 if(resumed.kind!=='probe')throw Error('probe expected')
 assert.notEqual(resumed.payload,first.payload)
 assert.equal(lease.pong(first.payload,6100),false)
 assert.equal(lease.pong(resumed.payload,6150),true) // 150ms
 assert.equal(lease.sweep(6399).kind,'wait')
 assert.equal(lease.sweep(6400).kind,'probe')
})
test('Recovery is bounded to a previously confirmed session; manual exit cancels stale timer generations',()=>{
 const plan=new RecoveryPlan(),first=plan.begin()
 assert.equal(plan.lost(first,1006),undefined) // an initial unsuccessful enter is not retried
 const epoch=plan.begin()
 plan.confirm(epoch)
 for(const [i,delay] of retryDelays.entries())assert.deepEqual(plan.lost(epoch,i===0?1006:4001),{attempt:i+1,total:retryDelays.length,delay})
 assert.equal(plan.lost(epoch,1006),undefined);assert.equal(plan.active(epoch),false)
 const joined=plan.begin()
 plan.confirm(joined);assert.ok(plan.lost(joined,1012))
 plan.confirm(joined);assert.equal(plan.lost(joined,1006)!.attempt,1)
 plan.cancel();assert.equal(plan.active(joined),false)
 const newEpoch=plan.begin();assert.notEqual(newEpoch,joined)
 assert.equal(plan.lost(joined,1006),undefined)
 plan.confirm(newEpoch);assert.equal(plan.lost(newEpoch,4005),undefined)
 const manual=plan.begin();plan.confirm(manual)
 assert.equal(plan.lost(manual,1000),undefined)
 const watch=new ReceiveWatch(0)
 for(let t=100;t<12000;t+=100)assert.equal(watch.pulse(t,false,12000),false)
 assert.equal(watch.pulse(12000,false,12000),true)
 watch.received(12050)
 assert.equal(watch.pulse(12100,false,12000),false)
 assert.equal(watch.pulse(60000,true,12000),false) // background
 assert.equal(watch.pulse(60010,false,12000),false)
 assert.equal(watch.pulse(90000,false,12000),false) // suspended JS
})
