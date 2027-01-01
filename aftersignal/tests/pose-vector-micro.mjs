import {snapshotReader} from '../network/snapshots.ts'

// Experimental representation ONLY, not a negotiated runtime protocol.
// Actual IEEE numbers are stored as ordinary JSON values, no rounding,
// quantization, guessed actors, dropped poses, or changed private fields.
const localKeys=new Set(['projectiles','events','fires','blood','insights','drops','inputAck','roomCapacity','motionGrant','fourthBed'])
const has=(x,key)=>Object.hasOwn(x,key)
export function splitFrame(frame){
 const common={},local={}
 for(const [key,value] of Object.entries(frame))(localKeys.has(key)?local:common)[key]=value
 return {common,local}
}
export const localFields=packet=>Object.fromEntries(Object.entries(packet).filter(([key])=>localKeys.has(key)))
export const prefix=object=>JSON.stringify(object).slice(0,-1)
export function splitPose(common){
 const players={},mobs=[],playerXY=[],mobXY=[]
 const original=common.players
 for(const [id,p] of Object.entries(original)){
  const {x,y,...other}=p
  if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Nonfinite native actor position')
  players[id]=other
 }
 for(const id of Object.keys(original).sort()){const p=original[id];playerXY.push(p.x,p.y)}
 for(const m of common.mobs){const {x,y,...other}=m;if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Nonfinite native infected position');mobs.push(other);mobXY.push(x,y)}
 return {common:{...common,players,mobs},pose:{poseV1:1,playerXY,mobXY}}
}
export const packet=(base,local,pose)=>{const extra=JSON.stringify({...pose,...local});return extra==='{}'?base+'}':base+','+extra.slice(1)}
export function poseReader(requestRefresh=()=>{}){
 let waiting=false,projected=false,reader=snapshotReader(missing)
 function missing(){if(!waiting){waiting=true;requestRefresh()}return undefined}
 function invalidate(){reader=snapshotReader(missing);projected=false;return missing()}
 function read(raw){
  const packed=has(raw,'poseV1'),delta=has(raw,'snapshotPatch')
  if(!packed){
   if(has(raw,'playerXY')||has(raw,'mobXY')||projected&&raw.snapshotV1===1&&delta)return invalidate()
   const frame=reader.read(raw)
   if(frame){projected=false;waiting=false}
   return frame
  }
  if(raw.poseV1!==1||raw.snapshotV1!==1||delta&&!projected)return invalidate()
  const {poseV1,playerXY,mobXY,...base}=raw,frame=reader.read(base)
  if(!frame)return undefined
  if(has(frame,'poseV1')||has(frame,'playerXY')||has(frame,'mobXY')||!frame.players||Array.isArray(frame.players)||!Array.isArray(frame.mobs))return invalidate()
  const ids=Object.keys(frame.players).sort(),valid=(v,n)=>Array.isArray(v)&&v.length===2*n&&v.every(Number.isFinite)
  if(!valid(playerXY,ids.length)||!valid(mobXY,frame.mobs.length))return invalidate()
  if(ids.some(id=>!frame.players[id]||has(frame.players[id],'x')||has(frame.players[id],'y'))||frame.mobs.some(m=>!m||has(m,'x')||has(m,'y')))return invalidate()
  // A full native reader returns the packet's nested presentation objects;
  // never mutate a supplied full or reuse positions in its common baseline.
  const players={...frame.players}
  ids.forEach((id,i)=>players[id]={...players[id],x:playerXY[2*i],y:playerXY[2*i+1]})
  const mobs=frame.mobs.map((m,i)=>({...m,x:mobXY[2*i],y:mobXY[2*i+1]}))
  projected=true;waiting=false;return {...frame,players,mobs}
 }
 return {read}
}
