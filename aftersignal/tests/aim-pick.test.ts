import test from 'node:test'
import assert from 'node:assert/strict'
import {infectedRenderer,proveNativePartBounds} from '../infected/art.ts'
import {nativePickBounds,pickHitZones,type PickStats} from '../infected/hit-pick.ts'
import type {World} from '../sim.ts'
import type {Form} from '../infected/forms.ts'
test('all legal native pose joints and radii fit the conservative exact pointer gate',()=>{
 const b=proveNativePartBounds()
 assert.equal(b.poses,46080)
 assert(b.left>nativePickBounds.left&&b.right<nativePickBounds.right&&b.top>nativePickBounds.top&&b.bottom<nativePickBounds.bottom)
 console.log('ROTLINE_HIT_BOUNDS '+JSON.stringify(b))
})
test('native six hit zones, strict equal ties, hidden bodies, real pose/camera changes and memoized geometry preserve the original pick',()=>{
 const forms:Form[]=['ordinary','fresh','limping','heavy','crawling','caller']
 const art=infectedRenderer(),p={x:1000,y:1000}
 let mobs:World['mobs']=Array.from({length:120},(_,i)=>({uid:'aim-pick-'+i,form:forms[i%6],appearanceForm:forms[i%6],x:p.x+(i%12-6)*1.3,y:p.y+(Math.floor(i/12)-5)*1.25,level:0,hp:100,cool:0}))
 // Two exact overlapping actor positions exercise strict stable input order.
 Object.assign(mobs[0],{x:mobs[1].x,y:mobs[1].y,form:mobs[1].form,appearanceForm:mobs[1].appearanceForm})
 art.observe(mobs,0)
 mobs=mobs.map((m,i)=>({...m,x:m.x+(i%3-1)*.18,y:m.y+.11,...(i%4===0?{fallUntil:12}:{}),...(i%3===0?{strike:{start:0,target:'test',x:1,y:0,hit:false}}:{}),...(i%5===0?{grab:{target:'test',locked:true}}:{})}))
 art.observe(mobs,2)
 let legacyQueries=0,broadQueries=0,rejected=0,matches=0,comparisons=0
 for(let camera=0;camera<4;camera++)for(const k of [12,22,44]){
  const a=Math.PI*camera/2,cs=Math.cos(a),sn=Math.sin(a)
  const project=(m:typeof mobs[number])=>{const x=m.x-p.x,y=m.y-p.y;return {pose:m,screen:{x:k*(cs+sn)*x+k*(cs-sn)*y,y:k*(cs-sn)/2*x-k*(cs+sn)/2*y}}}
  const visible=(m:typeof mobs[number])=>Number(m.uid!.split('-').at(-1))%5!==0
  for(const [i,m] of mobs.entries()){
   const old=art.parts(m,2,camera,false),memo=art.parts(m,2,camera)
   assert.deepEqual(memo,old);assert.equal(art.parts(m,2,camera),memo)
   if(i%3!==0)continue
   const {screen}=project(m),part=old[i%6],mouse={x:640+screen.x+(part.x+.07)*k,y:360+screen.y+(part.y-.03)*k}
   const x:PickStats={mobs:0,partQueries:0,broadRejected:0,zoneChecks:0},y={...x}
   const baseline=pickHitZones(mobs,p,mouse,1280,720,k,project,z=>art.parts(z,2,camera,false),visible,false,x)
   const result=pickHitZones(mobs,p,mouse,1280,720,k,project,z=>art.parts(z,2,camera),visible,true,y)
   assert.deepEqual(result,baseline);comparisons++;if(result)matches++
   legacyQueries+=x.partQueries;broadQueries+=y.partQueries;rejected+=y.broadRejected
  }
  // No actual nearby cursor target: zero expensive joint lookups is correct.
  const mouse={x:-4000,y:-4000}
  const counts:PickStats={mobs:0,partQueries:0,broadRejected:0,zoneChecks:0}
  assert.equal(pickHitZones(mobs,p,mouse,1280,720,k,project,z=>art.parts(z,2,camera),visible,true,counts),undefined)
  assert.equal(counts.partQueries,0)
 }
 assert(matches>200);assert(broadQueries<legacyQueries*.25)
 const m=mobs[5];const before=art.parts(m,2,0);art.observe(mobs,2);const after=art.parts(m,2,0);assert.notEqual(before,after);assert.deepEqual(after,art.parts(m,2,0,false))
 console.log('ROTLINE_HIT_PICK_EXACT '+JSON.stringify({comparisons,matches,legacyQueries,broadQueries,rejected}))
})
