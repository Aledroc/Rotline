import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameFlow,maxPendingFrames} from '../network/frame-flow.ts'
test('Application flow bound uses only parsed-frame acknowledgments, supports dropped ticks and explicit resync',()=>{
 const s=new FrameFlow();for(const t of [10,11,14,18])assert.ok(s.sent(t));assert.equal(s.pending(),maxPendingFrames);assert.ok(!s.canSend());assert.ok(!s.sent(19));assert.ok(!s.acknowledge(99));assert.ok(!s.acknowledge('18'));assert.ok(!s.acknowledge(9));assert.ok(s.acknowledge(14));assert.equal(s.pending(),1);assert.ok(!s.acknowledge(11));assert.ok(s.sent(20));assert.ok(!s.sent(20));assert.ok(s.acknowledge(20));assert.equal(s.pending(),0);assert.ok(s.canSend());s.sent(22);s.refresh();assert.equal(s.pending(),0);assert.ok(s.sent(23));assert.ok(!s.acknowledge(99))
})
