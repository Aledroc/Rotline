import test from 'node:test'
import assert from 'node:assert/strict'
import {inputBindings,defaultLayout,bindingsKey,keyLabel} from '../input/bindings.ts'
function storage(){const data=new Map<string,string>();return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}}
test('physical remapping preserves canonical gameplay, reserved input and explicit conflict swaps',()=>{
 const s=storage(),a=inputBindings('a',s)
 assert.deepEqual(a.snapshot(),defaultLayout())
 for(const key of ['Escape','F1','F2','F4','KeyQ','KeyR','Space','Tab','ControlLeft','AltLeft','Digit1'])assert.equal(a.assign('KeyE',key).kind,'invalid')
 assert.equal(a.assign('KeyI','KeyD').kind,'invalid','inventory D split is fixed inside its panel')
 assert.equal(a.assign('KeyE','ArrowUp').kind,'invalid')
 assert.equal(a.assign('KeyC','ShiftRight').kind,'invalid')
 assert.equal(a.assign('KeyE','KeyI').kind,'conflict')
 assert.equal(a.physical('KeyE'),'KeyE');assert.equal(a.physical('KeyI'),'KeyI')
 assert.equal(a.assign('KeyE','KeyI',true).kind,'ok')
 assert.equal(a.canonical('KeyI'),'KeyE');assert.equal(a.canonical('KeyE'),'KeyI')
 assert.equal(a.assign('KeyW','ArrowUp').kind,'ok')
 assert.equal(a.canonical('ArrowUp'),'KeyW');assert.equal(a.canonical('KeyW'),undefined)
 assert.equal(a.assign('KeyW','KeyI').kind,'conflict')
 assert.equal(a.assign('KeyW','KeyI',true).kind,'conflict','swapping arrow onto interaction is not allowed')
 assert.equal(a.canonical('ArrowUp'),'KeyW')
 assert.equal(a.assign('KeyE','KeyK').kind,'ok')
 assert.equal(a.canonical('KeyK'),'KeyE');assert.equal(a.canonical('KeyI'),undefined)
 assert.equal(a.canonical('Escape'),'Escape');assert.equal(a.canonical('F4'),'F4')
 assert.equal(a.assign('ShiftLeft','ShiftRight').kind,'ok')
 assert.equal(a.canonical('ShiftRight'),'ShiftLeft');assert.equal(a.canonical('ShiftLeft'),undefined)
 assert.equal(keyLabel('Numpad8'),'Num 8')
 const reloaded=inputBindings('a',s);assert.deepEqual(reloaded.snapshot(),a.snapshot())
 assert.deepEqual(inputBindings('b',s).snapshot(),defaultLayout())
 reloaded.reset();assert.deepEqual(inputBindings('a',s).snapshot(),defaultLayout())
})
test('untrusted malformed/duplicate local preferences fall back; all authored hints reflect live mapping',()=>{
 const s=storage(),a=inputBindings('a',s)
 for(const [action,key] of [['KeyW','ArrowUp'],['KeyA','ArrowLeft'],['KeyS','ArrowDown'],['KeyD','ArrowRight'],
  ['KeyE','KeyK'],['KeyI','KeyO'],['KeyH','KeyU'],['KeyJ','Digit8'],['KeyM','Digit9']] as const)assert.equal(a.assign(action,key).kind,'ok')
 assert.equal(a.movementLabel(),'↑ ← ↓ →')
 assert.equal(a.hints('H  Помощь · WASD ползти · E оставить\nЗаперто · удерживайте E\nОткройте I рядом. · J выбрать бонус'),
 'U  Помощь · ↑ ← ↓ → ползти · K оставить\nЗаперто · удерживайте K\nОткройте O рядом. · 8 выбрать бонус')
 assert.equal(a.hints('Размер шины M, модель JE, 18:20'), 'Размер шины M, модель JE, 18:20')
 s.setItem(bindingsKey('bad'),JSON.stringify({v:1,keys:{...defaultLayout(),KeyE:'F1'}}))
 assert.deepEqual(inputBindings('bad',s).snapshot(),defaultLayout())
 s.setItem(bindingsKey('dup'),JSON.stringify({v:1,keys:{...defaultLayout(),KeyE:'KeyI'}}))
 assert.deepEqual(inputBindings('dup',s).snapshot(),defaultLayout())
 s.setItem(bindingsKey('broken'),'{oops')
 assert.deepEqual(inputBindings('broken',s).snapshot(),defaultLayout())
})

