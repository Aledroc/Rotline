import assert from 'node:assert/strict'
import test from 'node:test'
import {CELL,contains,interest,worldBounds,type Bounds,type Traveller,distance} from '../worldgen/spatial.ts'
import {rankPopulationGroups} from '../infected/population-rank.ts'

/** Exact reference from 81b0e2a: active/warm insertion order is part of tile priority. */
function referenceInterest(players:Traveller[],bounds:Bounds=worldBounds){
 const active=new Set<string>(),warm=new Set<string>()
 const add=(p:Traveller,r:number,target:Set<string>)=>{
  const x=Math.floor(p.x/CELL),y=Math.floor(p.y/CELL)
  for(let i=x-r;i<=x+r;i++)for(let j=y-r;j<=y+r;j++)
   if(contains(bounds,{x:i*CELL,y:j*CELL}))target.add(i+','+j)
 }
 for(const p of players){
  add(p,2,active)
  add(p,4,warm)
  const speed=Math.hypot(p.vx||0,p.vy||0)
  if(p.driving&&speed>0){
   const lead=Math.max(128,speed*6)
   for(let d=0;d<=lead;d+=CELL/2)add({x:p.x+d*(p.vx||0)/speed,y:p.y+d*(p.vy||0)/speed},4,warm)
  }
 }
 return {active,warm}
}
type Group={id:string,cell:string}
function referenceRank(groups:Group[],players:Traveller[]){
 const center=(g:Group)=>{const [x,y]=g.cell.split(',').map(Number);return{x:x*CELL+32,y:y*CELL+32}}
 const nearest=(g:Group)=>Math.min(...players.map(p=>distance(p,center(g))))
 return groups.slice().sort((a,b)=>nearest(a)-nearest(b)||a.id.localeCompare(b.id))
}
const players=(n:number,spread:boolean):Traveller[]=>Array.from({length:n},(_,i)=>({x:spread?(i%16)*126+31:1013+(i%8)*.8,y:spread?Math.floor(i/16)*214+14:971+Math.floor(i/8)*.8,driving:i%5===0,vx:i%2?12:-12,vy:i%3===0?2:0}))
const groups=(n:number)=>Array.from({length:n},(_,i)=>({id:'group'+i,cell:(i%16-4)+','+(Math.floor(i/16)-2)}))
test('exact ordered cell interest, 4/64 clustered/scattered, boundary and driving leads',()=>{
 for(const size of [0,1,4,64])for(const spread of [false,true])for(const bounds of [worldBounds,{left:-128,right:128,bottom:-128,top:128}]){
  const paths=players(size,spread),before=referenceInterest(paths,bounds),after=interest(paths,bounds)
  assert.deepEqual([...after.active],[...before.active]);assert.deepEqual([...after.warm],[...before.warm])
  assert.deepEqual([...interest(paths,bounds,false).active],[...before.active]);assert.equal(interest(paths,bounds,false).warm.size,0)
 }
 const edge=[{x:-1,y:-1,driving:true,vx:12,vy:0},{x:64,y:64,driving:true,vx:0,vy:-12}]
 assert.deepEqual([...interest(edge).warm],[...referenceInterest(edge).warm])
})
test('exact population priority order and identity, equal-distance tie and 64 profiles',()=>{
 for(const count of [1,4,64])for(const size of [0,1,25,128])for(const spread of [false,true]){
  const list=groups(size),p=players(count,spread)
  const before=referenceRank(list,p),after=rankPopulationGroups(list,p)
  assert.deepEqual(after,before);for(let i=0;i<before.length;i++)assert.equal(before[i],after[i])
 }
 const equal=[{id:'b',cell:'0,0'},{id:'a',cell:'1,0'}]
 assert.deepEqual(rankPopulationGroups(equal,[{x:64,y:32}]).map(x=>x.id),['a','b'])
})
export {referenceInterest,referenceRank,players,groups}

