import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultRules,parseRules,modes,spreadModes} from '../survival/model.ts'
test('clear rescue and infection labels preserve saved protocol IDs and defaults',()=>{
 assert.deepEqual(Object.keys(modes),['first','common','silence'])
 assert.deepEqual(Object.keys(spreadModes),['normal','strict','none'])
 for(const mode of Object.keys(modes))for(const spread of Object.keys(spreadModes))assert.deepEqual(parseRules(mode,spread),{mode,spread})
 assert.deepEqual(defaultRules('training'),{mode:'first',spread:'normal'})
 assert.deepEqual(defaultRules('osm-47.141,9.521~map'),{mode:'common',spread:'normal'})
})
