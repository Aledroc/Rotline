import test from 'node:test'
import assert from 'node:assert/strict'
import {buildLiveScene} from '../worldgen/loader.ts'
import {landingAnchor} from '../worldgen/landing.ts'
import {planAt} from '../worldgen/scene.ts'
import {exteriorFamilies,exteriorLayer} from '../district-stack.ts'
import {footHighriseCut,footLayerObstructs} from '../district-cut.ts'
import {around} from '../worldgen/spatial.ts'
import {partySlabs} from '../district-party.ts'
import {inShape,surface} from '../worldgen/shape.ts'
import {layoutMap} from '../interiors/layout.ts'
const region='osm-45.04,38.98~map',landing='osm/relation/13262376@0/0/0'
// Same real immutable provider-off snapshot/house chosen by accepted actual
// auto-district browser. Not the loopback artificial provider fixture.
const scene=await buildLiveScene(region,true),hero=landingAnchor(scene,landing)!
assert.ok(hero&&!planAt(scene,hero)&&scene.map.header.kind==='osm'&&!scene.map.header.testFixture)
const prepared=layoutMap(scene).results.size,signs=[{x:1,y:-1},{x:-1,y:-1},{x:-1,y:1},{x:1,y:1}]
const families=exteriorFamilies(scene,around(hero,110))
const nativeLayers=(family:typeof families[number])=>family.plans.map(p=>exteriorLayer(scene,family,p,0))
const previous=(p:typeof hero,layer:ReturnType<typeof exteriorLayer>,s:typeof signs[number])=>[layer.base,(layer.base+layer.top)/2,layer.top].some(h=>inShape({x:p.x+s.x*h,y:p.y+s.y*h},layer.plan.shape))
test('same real Krasnodar outdoor landing cuts only the upper obstructing tower, retains exact lower levels and genuine roof on alternate cameras',()=>{
 const s=signs[0],cases=families.flatMap(family=>{
  if(family.frontier-family.minimum+1<4)return []
  const native=nativeLayers(family),cut=footHighriseCut(family,native,hero,0,s)
  return cut&&cut.omitted>0?[{family,native,cut}]:[]
 });assert.ok(cases.length,'real old high-rise obstruction');const tall=cases.filter(x=>x.family.frontier-x.family.minimum+1===24);assert.ok(tall.length,'exact 24-storey actual source')
 let alternate=0;const receipts=[]
 for(const {family,native,cut} of cases){
  assert.ok(cut.layers.every(l=>native.some(n=>n.plan===l.plan&&n.roofs===l.roofs&&n.base===l.base&&n.top===l.top)))
  assert.equal(cut.omitted,native.length-cut.layers.length);assert.equal(cut.firstBlocked,native.find(l=>footLayerObstructs(l,hero,s))!.plan.level)
  assert.ok(cut.layers.every(l=>l.plan.level<=cut.cutAt));assert.equal(cut.local,cut.firstBlocked<=0)
  if(!cut.local)assert.ok(cut.layers.every(l=>!footLayerObstructs(l,hero,s)))
  assert.ok(cut.layers.filter(l=>l.cutCap).every(l=>l.plan.level===cut.cutAt&&family.plans.some(p=>p.level===l.plan.level+1)))
  assert.ok(native.every(l=>!l.cutCap),'source plan/roof layers unchanged')
  const cap=family.plans.filter(p=>p.level===family.frontier).reduce((n,p)=>n+native.find(l=>l.plan===p)!.roofs.reduce((a,r)=>a+surface(r),0),0);assert.ok(cap>0,'actual highest roof remains')
  const other=signs.slice(1).find(q=>!footHighriseCut(family,native,hero,0,q));if(other)alternate++
  receipts.push({family:family.id,storeys:family.frontier-family.minimum+1,previousGhost:native.some(l=>previous(hero,l,s)),firstBlocked:cut.firstBlocked,cutAt:cut.cutAt,local:cut.local,removed:cut.omitted,kept:cut.layers.length,trueRoofM2:cap,alternate:other})
 }
 assert.ok(tall.some(({native})=>native.some(l=>previous(hero,l,s))),'old full-stack alpha policy really selected the 24-storey family');assert.ok(alternate>0,'an alternate angle retains real upper storeys and roof')
 const {family,native,cut}=tall[0];assert.equal(family.id,'osm/relation/13262376');assert.equal(footHighriseCut(family,native,hero,1,s),undefined,'no upper-floor policy change');assert.equal(footHighriseCut(family,native,hero,0,signs[2]),undefined,'opposite genuine upper levels/roof exact');assert.ok(cut.local&&cut.firstBlocked===0&&cut.layers.some(l=>l.cutCap),'actual ground obstruction retains real lower shell and a cap')
 const cap=cut.layers.find(l=>l.cutCap)!;const genuine=native.find(l=>l.plan===cap.plan)!;assert.strictEqual(cap.roofs,genuine.roofs,'actual existing terrace/roof array is unchanged by a section cap');const walls:readonly import('../worldgen/scene.ts').Piece[]=[];const normal=partySlabs(scene,[{layer:genuine,walls}],s),section=partySlabs(scene,[{layer:cap,walls}],s);assert.equal(normal.flatMap(b=>b.roofs).length,genuine.roofs.length?1:0);assert.equal(section.flatMap(b=>b.roofs).length,1);assert.equal(section[0].roofs[0],cap);assert.notEqual(normal,section,'section cache may not alias real roofs');assert.strictEqual(partySlabs(scene,[{layer:cap,walls}],s),section)
 const short=families.find(f=>f.frontier===f.minimum)!;assert.ok(short);for(const q of signs)assert.equal(footHighriseCut(short,nativeLayers(short),hero,0,q),undefined,'single-storey path remains unchanged')
 assert.equal(layoutMap(scene).results.size,prepared,'no upstairs layout generation');assert.equal(planAt(scene,hero),undefined)
 console.log('ROTLINE_REAL_KRASNODAR_FOOT_CUT '+JSON.stringify({region,landing,hero,cases:receipts,alternate,prepared}))
})