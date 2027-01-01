
// Experimental representation ONLY, not a negotiated runtime protocol.
// Actual IEEE numbers are stored as ordinary JSON values, no rounding,
// quantization, guessed actors, dropped poses, or changed private fields.
const localKeys=new Set(['projectiles','events','fires','blood','insights','drops','inputAck','roomCapacity','motionGrant','fourthBed'])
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
export {poseSnapshotReader as poseReader} from '../network/pose-snapshots.ts'
