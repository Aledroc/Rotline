import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mapPanelWidth} from '../cartography.ts'
test('Native map sidebar leaves usable overview space at desktop and large compact sizes',()=>{
 for(const [w,large] of [[1280,false],[800,true],[800,false]] as const){
  const side=mapPanelWidth(w,large)
  assert.ok(side>=240&&side<=360)
  assert.ok(w-side-60>=380)
 }
})
