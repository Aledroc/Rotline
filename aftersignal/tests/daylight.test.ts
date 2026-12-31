import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ambientDarkness} from '../worldgen/daylight.ts'
const t=(n:number)=>(n-1100+1440)%1440*50
test('daylight uses authoritative clock, readable night and gradual dusk/dawn, weather is bounded',()=>{
 assert.equal(ambientDarkness(t(720)),0)
 assert.ok(ambientDarkness(t(60))>.5&&ambientDarkness(t(60))<.6)
 assert.ok(ambientDarkness(t(1140))<ambientDarkness(t(1230)))
 assert.ok(ambientDarkness(t(330))>ambientDarkness(t(420)))
 assert.ok(ambientDarkness(t(720),1)>0&&ambientDarkness(t(720),1)<.06)
})
