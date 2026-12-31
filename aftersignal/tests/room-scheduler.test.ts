import test from 'node:test'
import assert from 'node:assert/strict'
import {roomScheduler} from '../network/room-scheduler.ts'
const fake=(key:string,trace:string[])=>({step(){trace.push(key)},load(){return {clients:1,mobs:2}}})
test('Multi-room batches yield, coalesce timer pulses, and never step a removed or replaced room',async()=>{
 const trace:string[]=[],reports:number[][]=[],unblock:Array<()=>void>=[]
 const a=fake('a',trace),b=fake('b',trace),fresh=fake('fresh',trace)
 const rooms=new Map([['a',a],['b',b]])
 let now=0
 const scheduler=roomScheduler(rooms,(...args)=>reports.push(args),()=>new Promise<void>(resolve=>unblock.push(resolve)),()=>now++)
 const first=scheduler.pulse();assert.deepEqual(trace,['a'])
 await scheduler.pulse();await scheduler.pulse();rooms.delete('b');rooms.set('b',fresh)
 unblock.shift()!();await Promise.resolve();assert.deepEqual(trace,['a']);assert.equal(unblock.length,1)
 unblock.shift()!();await Promise.resolve();assert.deepEqual(trace,['a','a']);assert.equal(unblock.length,1)
 unblock.shift()!();await first
 assert.deepEqual(trace,['a','a','fresh']);assert.deepEqual(reports.map(r=>r.slice(0,3)),[[1,1,2],[2,2,4]])
})
test('Single room runs synchronously without yielding; closing never steps queued rooms',async()=>{
 const trace:string[]=[],rooms=new Map([['a',fake('a',trace)]])
 let unblock:()=>void=()=>assert.fail('never yielded')
 const scheduler=roomScheduler(rooms,undefined,()=>new Promise<void>(resolve=>unblock=resolve))
 await scheduler.pulse();assert.deepEqual(trace,['a'])
 rooms.set('b',fake('b',trace));const job=scheduler.pulse();assert.deepEqual(trace,['a','a'])
 await scheduler.pulse();scheduler.close();unblock();await job;await scheduler.pulse();assert.deepEqual(trace,['a','a'])
})
