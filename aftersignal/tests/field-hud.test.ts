import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activeMoodles} from '../hud/moodles.ts'
test('Moodles show only real active needs, sort severity and disappear after recovery',()=>{
 const good={hp:100,water:100,food:100,energy:100,alertness:100,vital:{cold:0,wet:0}}
 assert.deepEqual(activeMoodles(good),[])
 const rows=activeMoodles({...good,water:0,food:24,energy:38,bag:{drink_01:1},vital:{cold:85,wet:0}})
 assert.deepEqual(rows.map(v=>[v.key,v.level]),[['water',3],['food',2],['cold',2],['energy',1]])
 assert.match(rows[0].detail,/V/)
 assert.equal(activeMoodles({...good,carry:{massG:25000,comfortG:16000}})[0].level,3)
 assert.deepEqual(activeMoodles({...good,panic:70,morale:20,cleanliness:54,body:[{pain:50}]}).map(v=>v.key),['pain','panic','morale','dirt'])
})
