import test from 'node:test'
import assert from 'node:assert/strict'
import {mappedLevels} from '../worldgen/osm.ts'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {landingPreview} from '../worldgen/landing.ts'
test('OSM explicit non-roof floors, skipped levels, height estimates and honest unknowns',()=>{
 assert.deepEqual(mappedLevels({'building:levels':'7',height:'42'}),{level:0,end:7,source:'tag'})
 assert.deepEqual(mappedLevels({'building:min_level':'2','building:levels':'5'}),{level:2,end:5,source:'tag'})
 assert.deepEqual(mappedLevels({height:'15','roof:height':'3'}),{level:0,end:4,source:'height'})
 assert.deepEqual(mappedLevels({height:'30',building:'church'}),{level:0,end:1,source:'default'})
 assert.deepEqual(mappedLevels({building:'yes'}),{level:0,end:1,source:'default'})
 assert.deepEqual(mappedLevels({'building:levels':'1.5'}),{level:0,end:1,source:'default'})
 assert.equal(mappedLevels({'building:levels':'0','building:levels:underground':'2'}),undefined)
 const scene=buildScene(OSM[0].map.id),row=landingPreview(scene).landings.find(v=>v.label==='Больница')!
 assert.ok(row.levels>=2);assert.equal(row.levelSource,'snapshot','legacy no source-level provenance')
})
