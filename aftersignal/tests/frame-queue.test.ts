import test from 'node:test'
import assert from 'node:assert/strict'
import {frameQueue} from '../frame-queue.ts'

test('Кадр · три обновления дают одну отрисовку последнего состояния, выход отменяет очередь',()=>{
 const pending=new Map<number,FrameRequestCallback>(),seen:number[]=[]
 let state=0,serial=0
 const queue=frameQueue(()=>seen.push(state),cb=>{
  const id=serial++
  pending.set(id,cb)
  return id
 },id=>pending.delete(id))
 for(let join=0;join<10;join++){
  for(let n=0;n<3;n++){state++;queue.invalidate()}
  assert.equal(pending.size,1)
  queue.reset()
  assert.equal(pending.size,0)
 }
 for(let n=0;n<3;n++){state++;queue.invalidate()}
 assert.equal(pending.size,1)
 for(const cb of pending.values())cb(500)
 assert.deepEqual(seen,[33])
})
