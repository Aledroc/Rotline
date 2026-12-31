import test from 'node:test'
import assert from 'node:assert/strict'
import {fieldRoomOptions,type Option} from '../interiors/actions.ts'
test('field menu leaves ordinary storage searching to inventory, independent physical actions remain',()=>{
 const make=(op:string,label:string)=>({subject:'fixture',op,label,rev:0} as Option)
 const records=[make('take','Обыскать · шкаф'),make('shut','Открыть · шкаф'),make('shut','Закрыть · шкаф'),make('open','Открыть дверь'),make('force','Вскрыть'),make('up','Подняться'),make('wash','Умыться')]
 assert.deepEqual(fieldRoomOptions(records),records.slice(2))
})
