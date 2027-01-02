import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {defaultLook,outfit} from '../characters/catalog.ts'
import {figure,paintPerson,heldCrateGrip} from '../characters/rig.ts'
import {figure as oldFigure,paintPerson as oldPaint} from '../characters/rig-baseline-solo.ts'
import {paintStorage} from '../inventory/storage-art.ts'
import {paintStorage as oldStorage} from '../inventory/storage-art-baseline-solo.ts'
import {convoyReliefFixture} from '../tests/convoy-relief-fixture.ts'
import {grant,personal,refresh} from '../inventory/actors.ts'
import {move,verify} from '../inventory/ledger.ts'
import {worldFrame} from '../inventory/public.ts'
globalThis.Path2D=Path2D
const size=208,views=[createCanvas(size,size),createCanvas(size,size)].map(c=>c.getContext('2d'))
const buffer=c=>Buffer.from(c.getImageData(0,0,size,size).data)
function equal(label,a,b){assert.ok(a.equals(b),label)}
function raster(painter,look,gear,pose,i=0){const c=views[i];c.clearRect(0,0,size,size);painter(c,104,181,132,look,gear,pose);return buffer(c)}
const looks=[{...defaultLook,hand:0,build:0},{...defaultLook,hand:1,build:2,hair:2,topColor:5}]
let previousPixels=0,newPoses=0,groundPixels=0,filledChanged=0
for(let turn=0;turn<8;turn++)for(const [i,look] of looks.entries()){
 const kit={...outfit(look),...(i?{coat:'wear_09',gloves:'guard_09'}:{})}
 const base={turn,time:.5,step:turn/8,walk:i,crouch:i*.65}
 // Every old standing/working/crouched/living object family stays bit exact.
 for(const extra of [{},{hold:'power_05'},{hold:'auto_01'},{hold:'clinic_05'},{hold:'ranged_01'},{hold:'melee_01',swing:.65},{vehicleSeat:'driver',vehicleSteer:1},{vehicleSeat:'passenger'},{down:true,walk:1}]){
  const pose={...base,...extra};assert.deepEqual(figure(look,kit,pose),oldFigure(look,kit,pose));equal('previous native rig '+turn+' '+JSON.stringify(extra),raster(oldPaint,look,kit,pose,0),raster(paintPerson,look,kit,pose,1));previousPixels+=size*size
 }
 const pose={...base,hold:'home_05'},old=oldFigure(look,kit,pose),current=figure(look,kit,pose),crate=current.find(p=>p.id==='heldCrate'),wrist=look.hand===0?-1:1,hand=current.find(p=>(p.id==='hand'||p.id==='glove')&&Math.sign(p.sx)===wrist),other=current.find(p=>(p.id==='hand'||p.id==='glove')&&Math.sign(p.sx)!==wrist),oldOther=old.find(p=>(p.id==='hand'||p.id==='glove')&&Math.sign(p.sx)!==wrist)
 assert.ok(crate&&hand&&other&&oldOther);assert.equal(current.filter(p=>p.id==='heldCrate').length,1);const [x,y]=heldCrateGrip(turn,wrist);assert.ok(Math.hypot(hand.x-crate.x-x,hand.y-crate.y-y)<.003,'dominant hand exact projected rim '+turn);assert.deepEqual(other,oldOther,'free hand unchanged '+turn)
 const front=Math.cos(turn*Math.PI/4)*12-Math.sin(turn*Math.PI/4)*wrist*20*[.86,1,1.16][look.build]>=0
 assert.equal(current.indexOf(crate)>current.findIndex(p=>p.id==='torso'),front,'real far/near layer '+turn)
 const empty=raster(paintPerson,look,kit,pose,0),filled=raster(paintPerson,look,kit,{...pose,crateFilled:true},1);const different=!empty.equals(filled);if(front)assert.ok(different,'real visible filled well differs '+turn);if(different)filledChanged++
 assert.ok(!empty.equals(raster(oldPaint,look,kit,pose,1)),'real solo object now visible '+turn);newPoses++
 assert.ok(!figure(look,kit,{...pose,down:true}).some(v=>v.id==='heldCrate'));assert.ok(!figure(look,kit,{...pose,vehicleSeat:'passenger'}).some(v=>v.id==='heldCrate'))
}
// Native placed and two-person raised crates reuse EXACT previous geometry,
// palette, well and ground shadow at every camera yaw and real filled state.
for(let turn=0;turn<8;turn++)for(const filled of [false,true])for(const raised of [false,true]){
 const drop={id:'crate-diagnostic',definitionId:'home_05',count:1,x:0,y:0,level:0,storage:{kind:'crate',yaw:turn*Math.PI/4,filled},...(raised?{crate:{grips:['one','two']}}:{})}
 const project=(x,y,z=0)=>[104+32*(x+y),132+16*(x-y)-z*32]
 for(const [i,painter] of [oldStorage,paintStorage].entries()){const c=views[i];c.clearRect(0,0,size,size);painter(c,drop,project)}equal('old placed/joint RGBA '+turn+'/'+filled+'/'+raised,buffer(views[0]),buffer(views[1]));groundPixels+=size*size
}
// Real authoritative coarse positive field only for the actual first-held
// filled crate. No metadata or IDs exposed and no physical state changes.
const f=convoyReliefFixture(['owner','peer']),w=f.world,s=w.store,p=w.players.owner,hands=personal(s,'owner','hands'),row=f.c.rows[0],source=s.items[row.crate],payload=s.items[row.payload]
const beforeMass=p.carry.massG;assert.equal(move(s,source,hands,1).code,'');refresh(w,'owner');assert.equal(p.carry.held,'home_05');assert.equal(p.carry.heldCrateFilled,true);assert.equal(p.carry.hands,1);assert.ok(p.carry.massG>beforeMass);assert.equal(payload.parent,source.id);assert.equal(payload.rev,row.payloadRev);const carry=JSON.parse(worldFrame(w,'peer')).players.owner.carry;assert.equal(carry.heldCrateFilled,true);assert.equal(JSON.stringify(carry).includes(row.crate),false);assert.equal(JSON.stringify(carry).includes(row.payload),false)
assert.equal(move(s,source,f.root,1).code,'');refresh(w,'owner');assert.equal(p.carry.heldCrateFilled,undefined);assert.equal(p.carry.massG,beforeMass);const empty=grant(w,'owner','home_05');if(empty.parent!==hands.id)assert.equal(move(s,empty,hands,1).code,'');refresh(w,'owner');assert.equal(p.carry.held,'home_05');assert.equal(p.carry.heldCrateFilled,undefined);assert.equal(p.carry.hands,1);assert.ok(verify(s))
console.log('ROTLINE_SOLO_CRATE_ART '+JSON.stringify({previousRigPixels:previousPixels,placedJointPixels:groundPixels,actualDirections:8,newPoses,filledDifferences:filledChanged,wristExact:true,otherHandExact:true,coarseActual:true,samePayload:true,oneHand:true}))
