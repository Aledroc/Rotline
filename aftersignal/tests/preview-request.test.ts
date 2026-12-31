import test from 'node:test'
import assert from 'node:assert/strict'
import {previewRequests} from '../worldgen/preview-request.ts'
test('map preview deduplicates, cancels stale selection, and frees new requests',()=>{
 const gate=previewRequests()
 const first=gate.begin('a')!
 assert.equal(gate.begin('a'),undefined)
 const second=gate.begin('b')!
 assert.equal(first.signal.aborted,true)
 assert.equal(gate.current(first),false)
 gate.finish(first);assert.equal(gate.current(second),true)
 gate.cancel();assert.equal(second.signal.aborted,true)
 assert.ok(gate.begin('b'));gate.cancel()
})
test('timeout stops a stuck request and permits an explicit retry',async()=>{
 const gate=previewRequests(15),a=gate.begin('a')!
 await new Promise<void>(resolve=>a.signal.addEventListener('abort',()=>resolve(),{once:true}))
 assert.equal(a.timedOut,true)
 assert.equal(gate.current(a),true)
 const b=gate.begin('a')!;assert.equal(b.timedOut,false)
 gate.finish(a);assert.equal(gate.current(b),true)
 gate.finish(b)
})
