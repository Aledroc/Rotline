import test from 'node:test'
import assert from 'node:assert/strict'
import {objectiveDefault} from '../hud/objective.ts'
test('free mapped survival has optional goals, tutorial retains guidance, local setting wins',()=>{
 assert.equal(objectiveDefault('training','first',null),true)
 assert.equal(objectiveDefault('osm-47.141,9.521~map','common',null),false)
 assert.equal(objectiveDefault('osm-47.141,9.521~map','common','on'),true)
 assert.equal(objectiveDefault('training','first','off'),false)
})
