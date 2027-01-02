import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// Actual native Canvas, saved exact parent raster, and original rig anchors.
const id=randomUUID(),world=district('training',buildScene('training'));world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5487},async({open})=>{
 const page=(await open('grip-canvas-proof',id,{enter:false})).page
 const result=await page.evaluate(async()=>{
  const {infectedRenderer}=await import('/infected/art.ts'),{infectedRenderer:oldRenderer}=await import('/infected/art-baseline-q11grip.ts')
  const {nativeGripTargets,cameraTurn}=await import('/characters/rig.ts'),{defaultLook,outfit}=await import('/characters/catalog.ts')
  const old=oldRenderer(true,true,true),cur=infectedRenderer(true,true,true),forms=['ordinary','fresh','limping','heavy','crawling','caller'],origins=['resident','shopper','medical','patient','technician','officer','visitor']
  const a=new OffscreenCanvas(160,160).getContext('2d',{willReadFrequently:true}),b=new OffscreenCanvas(160,160).getContext('2d',{willReadFrequently:true})
  const clear=()=>{a.clearRect(0,0,160,160);b.clearRect(0,0,160,160)},bytes=c=>c.getImageData(0,0,160,160).data
  let exactPixels=0,exactParts=0,corpsePixels=0,checked=0,contact=0,improved=0,partial=0,maskPixels=0,maxLean=0,maxSlack=0,prior
  function equal(label){const x=bytes(a),y=bytes(b);for(let i=0;i<x.length;i++){if(x[i]!==y[i])throw Error(label+' '+i)}return x.length/4}
  for(const [f,form] of forms.entries())for(let d=0;d<8;d++){
   const yaw=d*Math.PI/4,m={uid:'q11-'+form+'-'+d,x:0,y:0,hp:100,cool:0,level:0,form,origin:origins[(f+d)%7],arms:[0,0],legs:[0,0]}
   for(const [n,t] of [10,12,14].entries()){
    m.x+=Math.cos(yaw)*.12;m.y+=Math.sin(yaw)*.12
    if(n===1){m.arms=[45,0];m.legs=[45,0]}else if(n===2){m.grab={target:'hero',locked:false,arm:1}}
    old.observe([m],t);cur.observe([m],t);clear();old.paint(a,m,80,110,24,t,0,false);cur.paint(b,m,80,110,24,t,0,false)
    exactPixels+=equal('old regular/wounded/pending '+form+' '+d+' '+n)
    if(JSON.stringify(old.parts(m,t,0))!==JSON.stringify(cur.parts(m,t,0)))throw Error('ordinary hit parts changed');exactParts++
   }
   const corpse={...m,at:0,yaw};clear();old.paintCorpse(a,corpse,80,80,24,100,0,false);cur.paintCorpse(b,corpse,80,80,24,100,0,false);corpsePixels+=equal('settled corpse '+form+' '+d)
   // Work on both actual selected arms and same native body/leg shape points.
   for(const [j,distance] of [.65,.95,1.2].entries()){
    const arm=(d+j+1)%2,mob={...m,x:0,y:0,arms:arm?[45,0]:[0,45],grab:{target:'hero',locked:true,arm},...(form==='crawling'?{appearanceForm:'ordinary'}:{})}
    const dx=Math.cos(yaw)*distance,dy=Math.sin(yaw)*distance,ground=[20*(dx+dy),10*(dx-dy)],direction=cameraTurn(yaw+Math.PI,0)
    const pts=nativeGripTargets(defaultLook,outfit(defaultLook),{turn:direction,time:1,step:0,walk:0,crouch:0}),add=values=>values.map(v=>[v[0]+ground[0],v[1]+ground[1]])
    const g={arm,yaw,ground,body:add(pts.body),legs:add(pts.legs)}
    // Observe actual discrete gait travel in the same direction as approach.
    cur.observe([{...mob,x:-Math.cos(yaw)*.05,y:-Math.sin(yaw)*.05}],19);cur.observe([mob],20)
    const proof=cur.gripGeometry(mob,20,0,g)
    if(!proof||proof.arm!==arm||proof.afterGap>proof.beforeGap+.001||proof.upper>proof.maxUpper+1e-8||proof.lower>proof.maxLower+1e-8||proof.lean>3||proof.slackError>1e-8||!proof.planted)throw Error('bounded selected native reach '+form+' '+d+' '+distance+' '+JSON.stringify(proof))
    checked++;contact+=Number(proof.contact);partial+=Number(!proof.contact);improved+=Number(proof.beforeGap-proof.afterGap>.1);maxLean=Math.max(maxLean,proof.lean);maxSlack=Math.max(maxSlack,proof.slackError)
    if(form==='crawling'&&d===0&&distance===1.2){prior=proof;if(proof.beforeGap-proof.afterGap<2)throw Error('known prior right-arm crawl gap not improved '+JSON.stringify(proof))}
    clear();cur.paint(a,mob,80,110,24,20,0,false,g);cur.paintMask(b,mob,80,110,24,20,0,false,g)
    // Every actual native mask pixel must be in the painted silhouette; its
    // separate ground shadow cannot manufacture new mask coverage.
    const x=bytes(a),y=bytes(b);for(let i=3;i<y.length;i+=4){if(y[i]>x[i])throw Error('mask diverged from native paint');if(y[i])maskPixels++}
    const part=cur.parts(mob,20,0,g)[arm+2]
    if(Math.hypot(part.x*20-(proof.elbow[0]*.75+proof.shoulder[0]*.25),part.y*20-(proof.elbow[1]*.75+proof.shoulder[1]*.25))>1e-8)throw Error('visible selected arm hit part mismatch')
    const pending={...mob,grab:{target:'hero',locked:false,arm}};cur.observe([pending],21);if(cur.gripGeometry(pending,21,0,g)!==undefined)throw Error('pending reach not rejected')
    const stale={...mob,grab:{target:'hero',locked:true}};cur.observe([stale],22);if(cur.gripGeometry(stale,21,0,g)!==undefined)throw Error('legacy unknown arm not rejected')
   }
  }
  return {checked,contact,partial,improved,maxLean,maxSlack,prior,maskPixels,exactPixels,exactParts,corpsePixels,active:cur.activeStats(),scratch:cur.gripStats()}
 })
 console.log('ROTLINE_Q11_GRIP_NATIVE_GEOMETRY '+JSON.stringify(result));assert.equal(result.checked,144);assert.equal(result.exactParts,144);assert(result.contact>40&&result.partial>0&&result.improved>70&&result.maskPixels>0);assert(result.exactPixels===144*160*160&&result.corpsePixels===48*160*160);assert.equal(result.scratch.scratch,1);assert(result.active.cached<=256)
})
