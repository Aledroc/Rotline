import test from 'node:test'
import assert from 'node:assert/strict'
import {replaceSave} from '../replace-save.ts'

test('Windows · повторить замену того же файла после временной блокировки',()=>{
 let calls=0
 replaceSave('world','world.checkpoint.tmp',(from,to)=>{
  assert.equal(from,'world.checkpoint.tmp')
  assert.equal(to,'world')
  if(++calls<3)throw Object.assign(new Error(),{code:'EPERM'})
 },true)
 assert.equal(calls,3)
})

test('Сохранение · постоянная ошибка не скрыта, повторы ограничены',()=>{
 for(const [code,windows,expected] of [['EPERM',true,5],['EPERM',false,1],['ENOENT',true,1]] as const){
  const error=Object.assign(new Error(),{code})
  let calls=0
  assert.throws(()=>replaceSave('world',undefined,()=>{calls++;throw error},windows),e=>e===error)
  assert.equal(calls,expected)
 }
})
