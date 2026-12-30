import assert from 'node:assert/strict'
import test from 'node:test'
import {cells,SpatialIndex,touches,type Bounds} from '../worldgen/spatial.ts'

test('Пространственный индекс · границы, порядок и повторное добавление',()=>{
 const values=[
  {id:'a',bounds:{left:-16,bottom:-16,right:0,top:0}},
  {id:'b',bounds:{left:0,bottom:0,right:16,top:16}},
  {id:'c',bounds:{left:15,bottom:-1,right:17,top:1}},
  {id:'d',bounds:{left:-2,bottom:4,right:34,top:20}}
 ]
 const index=new SpatialIndex(values,16)
 index.add(values[0]);index.add(values[2])
 // Compare against the original broad phase, including half-open query cells,
 // touching object bounds, negative coordinates, and duplicate references.
 const reference=(box:Bounds)=>{
  const found=new Set<typeof values[number]>()
  for(const key of cells(box,index.size))for(const value of index.buckets.get(key)??[])
   if(touches(box,value.bounds))found.add(value)
  return [...found]
 }
 const ends=[-32,-16,-15.99,-1,0,.01,1,15.99,16,16.01,32,48]
 for(const left of ends)for(const bottom of ends)for(const width of [0,.01,1,16,32])
  for(const height of [0,1,16]){
   const box={left,bottom,right:left+width,top:bottom+height}
   assert.deepEqual(index.query(box),reference(box),JSON.stringify(box))
  }
})
