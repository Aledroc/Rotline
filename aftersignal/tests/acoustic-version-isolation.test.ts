import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {district} from '../sim.ts'
import {planAt,sceneWithInteriors,type Scene} from '../worldgen/scene.ts'
import {propagate} from '../sound/propagation.ts'

const key=OSM[0].map.id
const from={x:1815.7851255431026,y:180.56875017323424,level:0},to={x:1808.3102721995585,y:170.96375925828104,level:0}
const house='osm/way/1056616220@0/0/0'
function sound(scene:Scene){
 const w=district(key,scene)
 w.settlement.day={rain:0,tempC:16}
 assert.equal(planAt(scene,from)?.id,house)
 assert.equal(planAt(scene,to)?.id,house)
 return propagate(w,from,to,80,undefined,true)
}
test('acoustic sections isolate actual v3/v4 interiors even when Scene variants share the same OSM Plan',()=>{
 const expectOld=sound(sceneWithInteriors(buildScene(key),3))
 const expectNew=sound(sceneWithInteriors(buildScene(key),4))
 assert.ok(expectOld&&expectNew)
 assert.notDeepEqual(expectOld,expectNew,'the two actual layouts have different acoustic paths')
 const familyA=buildScene(key),oldA=sceneWithInteriors(familyA,3),newA=sceneWithInteriors(familyA,4)
 assert.equal(oldA.plans.get(house),newA.plans.get(house),'shared immutable Plan')
 assert.deepEqual(sound(oldA),expectOld)
 assert.deepEqual(sound(newA),expectNew,'old acoustic section must not leak into v4')
 const familyB=buildScene(key),oldB=sceneWithInteriors(familyB,3),newB=sceneWithInteriors(familyB,4)
 assert.deepEqual(sound(newB),expectNew)
 assert.deepEqual(sound(oldB),expectOld,'new acoustic section must not leak into v3')
 console.log('actual Vaduz v3/v4 sound costs '+expectOld.cost.toFixed(3)+' / '+expectNew.cost.toFixed(3)+' · both shared-Plan orders')
})