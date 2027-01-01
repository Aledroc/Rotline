import test from 'node:test'
import assert from 'node:assert/strict'
import {cells,SpatialIndex,touches,type Bounds} from '../worldgen/spatial.ts'

test('Static broad-phase cache · exact ordered identity union, add, mutation and eviction',()=>{
 type V={id:string,bounds:Bounds}
 const box=(left:number,bottom:number,width=0,height=0):Bounds=>({left,bottom,right:left+width,top:bottom+height})
 const values:V[]=[
  {id:'a',bounds:box(-16,-16,16,16)},{id:'b',bounds:box(0,0,16,16)},
  {id:'c',bounds:box(15,-1,2,2)},{id:'d',bounds:box(-2,4,36,16)}
 ]
 const index=new SpatialIndex(values,16,128)
 index.add(values[0]);index.add(values[2])
 const reference=(q:Bounds)=>{
  const found=new Set<V>()
  for(const key of cells(q,index.size))for(const v of index.buckets.get(key)??[])
   if(touches(q,v.bounds))found.add(v)
  return [...found]
 }
 const equal=(q:Bounds)=>{
  const expected=reference(q),actual=index.query(q)
  assert.equal(actual.length,expected.length)
  for(const [i,v] of expected.entries())assert.equal(actual[i],v)
  // Verify short-circuit order, not merely boolean equality. Empty results
  // must not invoke the predicate and a caller may mutate its query result.
  const calls:V[]=[]
  const result=index.some(q,v=>{calls.push(v);return v.id==='c'})
  const hit=expected.findIndex(v=>v.id==='c')
  assert.equal(result,hit!==-1)
  assert.deepEqual(calls,expected.slice(0,hit<0?undefined:hit+1))
  actual.reverse()
  assert.deepEqual(index.query(q),expected)
 }
 // Repeated windows straddle negative cells, zero-area points, exact touching
 // edges, and half-open upper boundaries.
 const points=[-16,-.001,0,.001,8,15.999,16,32]
 for(const x of points)for(const y of points)for(const width of [0,.001,16,33]){
  const q=box(x,y,width,16);equal(q);equal(q)
 }
 const q=box(0,0,15,15)
 equal(q)
 // Cache does not remember a hit: an existing object's bounds may be mutated
 // or replaced, while the original index membership remains unchanged.
 values[1].bounds.right=.25;values[1].bounds.top=.25
 equal(q);equal(box(10,10))
 values[1].bounds=box(600,600,4,4)
 equal(q);equal(box(600,600,4,4))
 index.add(values[1]) // existing object now indexed at a new position, old membership retained
 equal(q);equal(box(600,600,4,4))
 const added={id:'c',bounds:box(1,1,1,1)} // same id, different object
 index.add(added);index.add(added)
 equal(q);assert.ok(index.query(q).includes(added))
 // Large map window and 130 unique cached windows exercise bounded fallback.
 equal(box(-128,-128,1024,1024))
 for(let i=0;i<145;i++)equal(box(i*16,0,15,15))
 equal(q);assert.ok(index.query(q).includes(added))
 // Heavily stacked imported floors: references above 512 are processed
 // exactly but never retained as a large candidate cache entry.
 const dense=new SpatialIndex(Array.from({length:520},(_,i)=>({id:String(i),bounds:box(1,1,1,1)})),16,128)
 assert.equal(dense.query(q).length,520)
 assert.equal(dense.some(q,v=>v.id==='519'),true)
 assert.equal(dense.query(q).length,520)
})

test('static exact level views keep ordered broad-phase membership, mutable bounds, cap and add invalidation',()=>{
 const rows=Array.from({length:40},(_,i)=>({id:'s'+i,level:i%12,bounds:{left:i%3,bottom:0,right:i%3+4,top:4}}))
 const index=new SpatialIndex(rows,12,16),area={left:0,bottom:0,right:10,top:10}
 function witness(level:number,bounds=area){
  const ordinary:string[]=[],filtered:string[]=[]
  const a=index.some(bounds,v=>{if(v.level!==level)return false;ordinary.push(v.id);return v.id==='s'+(level+24)})
  const b=index.someStaticLevel(bounds,level,v=>{filtered.push(v.id);return v.id==='s'+(level+24)})
  assert.equal(b,a);assert.deepEqual(filtered,ordinary)
 }
 // More than eight actual levels exercises bounded cache fallback while
 // preserving exact original order. Repeat the same query window.
 for(let pass=0;pass<3;pass++)for(let level=0;level<12;level++)witness(level)
 // Same indexed union, changed bounds still checked on every ray.
 rows[2].bounds={left:8,bottom:8,right:9,top:9};witness(2,{left:0,bottom:0,right:6,top:6})
 index.add({id:'added',level:2,bounds:{left:1,bottom:1,right:2,top:2}});witness(2)
 witness(90);witness(0,{left:100,bottom:100,right:101,top:101})
 const dense=Array.from({length:600},(_,i)=>({id:'d'+i,level:i%2,bounds:{left:0,bottom:0,right:1,top:1}})),huge=new SpatialIndex(dense,12,16)
 assert.deepEqual(dense.filter(v=>v.level===1).map(v=>v.id),(()=>{const found:string[]=[];huge.someStaticLevel(area,1,v=>{found.push(v.id);return false});return found})())
})
