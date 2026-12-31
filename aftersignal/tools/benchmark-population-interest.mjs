import {performance} from 'node:perf_hooks'
import {interest} from '../worldgen/spatial.ts'
import {rankPopulationGroups} from '../infected/population-rank.ts'
import {referenceInterest,referenceRank,players,groups} from '../tests/population-interest-exact.test.ts'
const measure=(fn,n)=>{let r=0;const t=performance.now();for(let i=0;i<n;i++)r+=fn();return {ms:performance.now()-t,r}}
for(const size of [4,64]){
 const p=players(size,false),g=groups(64)
 const a=measure(()=>referenceInterest(p).active.size,500),b=measure(()=>interest(p,undefined,false).active.size,500)
 const c=measure(()=>referenceRank(g,p).length,100),d=measure(()=>rankPopulationGroups(g,p).length,100)
 if(a.r!==b.r||c.r!==d.r)throw Error('count changed')
 console.log(JSON.stringify({synthetic:true,players:size,groups:g.length,interestMsEachBefore:a.ms/500,interestMsEachAfter:b.ms/500,rankMsEachBefore:c.ms/100,rankMsEachAfter:d.ms/100}))
}
// Isolate the exact idle guard's eliminated scan. This counts calls, not
// game performance: all zero controls and no locked grasp in the stress fixture.
let scans=0
const mobs=Array.from({length:120},()=>({grasp:undefined}))
for(let i=0;i<64;i++){mobs.some(m=>{scans++;return !!m.grasp})}
console.log(JSON.stringify({synthetic:true,idleProfiles:64,mobs:120,baselineIdleGraspChecks:scans,candidateIdleGraspChecks:0}))

