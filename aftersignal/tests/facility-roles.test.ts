import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveSolids,type Feature} from '../worldgen/solids.ts'
import {rect} from '../worldgen/shape.ts'
import {attachFunctions} from '../worldgen/roles.ts'
import {classify,type Interest} from '../worldgen/osm.ts'
const feature=(id:string,x:number,y:number,kind:string,w=20,h=14):Feature=>({id,polygons:[rect(x,y,w,h)],kind,level:0,end:1,priority:1})
test('Actual campus tags select correct facilities across large grounds and never style an unrelated home as a station',()=>{
 const solids=resolveSolids([feature('station',20,10,'police'),feature('garage',52,12,'garage'),feature('work',74,10,'unknown'),feature('home',0,70,'house'),feature('school',130,30,'school'),feature('gym',162,30,'sports_centre')]).solids
 const pois:Interest[]=[
  {id:'police-grounds',kind:'police',active:true,source:'amenity',level:0,x:49,y:15,area:rect(49,15,96,35)},
  {id:'police-duplicate',kind:'police',active:true,source:'amenity',level:0,x:20,y:10},
  {id:'school-grounds',kind:'school',active:true,source:'amenity',level:0,x:144,y:30,area:rect(144,30,70,38)},
 ]
 const layer={roads:[],masks:[],entrances:[],pois}
 const result=attachFunctions(solids,layer),by=(id:string)=>result.uses[solids.find(s=>s.building===id)!.id][0]
 assert.equal(by('station').kind,'police');assert.equal(by('garage').kind,'garage');assert.equal(by('work').kind,'office');assert.equal(by('work').confidence,.7)
 assert.equal(by('home').kind,'house');assert.equal(by('school').kind,'school');assert.equal(by('gym').kind,'sports_centre')
 assert.equal(result.campuses.length,2);assert.equal(result.campuses.find(c=>c.kind==='police')!.sources.length,2)
 assert.deepEqual(result,attachFunctions([...solids].reverse(),{...layer,pois:[...pois].reverse()}))
 assert.equal(classify({building:'yes',amenity:'hospital'}).kind,'hospital')
 assert.equal(classify({building:'retail',amenity:'fuel'}).kind,'fuel')
})
