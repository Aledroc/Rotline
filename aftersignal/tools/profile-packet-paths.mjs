/** Raw attribution of actual received JSON RFC6902 operations and ordinary
 * local suffix fields. No compression estimate/additivity claim. Sample only
 * a single actual peer per worker at sparse actual tick intervals. */
const localKeys=new Set(['projectiles','events','fires','blood','insights','drops','inputAck','roomCapacity','motionGrant','fourthBed'])
const metaKeys=new Set(['snapshotV1','snapshotTick','snapshotBase','snapshotPatch','interestV1','interestGroup','interestBase','interestPatch','interestMobs','columnsV1','columnDelta','columnFull','columnXorV1','columnXor'])
const needs=new Set(['food','water','energy','alertness','rest','winded','damage','panic','cleanliness','morale','fever'])
const poses=new Set(['x','y','level','track','yaw','speed'])
export function category(path){
 const [,root,,field,child]=path.split('/')
 if(root==='players'){
  if(field==='motion')return child==='distance'?'players.motion.distance':'players.motion.other'
  if(needs.has(field))return 'players.needs'
  if(field==='vital')return 'players.vital'
  if(field==='body')return 'players.body'
  if(poses.has(field))return 'players.pose'
  return 'players.other'
 }
 if(root==='mobs')return poses.has(field)?'mobs.pose':'mobs.other'
 if(root==='roadVehicles')return poses.has(field)?'roadVehicles.pose':'roadVehicles.other'
 if(root==='sites')return 'sites'
 if(root==='geo')return 'geo'
 return 'common.other'
}
export function packetPaths(packet){
 const compact=Array.isArray(packet.snapshotPatch),stats={}
 const add=(name,bytes,ops=0)=>{const a=stats[name]??={bytes:0,ops:0};a.bytes+=bytes;a.ops+=ops}
 if(compact)for(const op of packet.snapshotPatch)add(category(op.path),Buffer.byteLength(JSON.stringify(op)),1)
 else for(const [key,value] of Object.entries(packet))if(!localKeys.has(key)&&!metaKeys.has(key))add('full.'+(['players','mobs','roadVehicles','sites','geo'].includes(key)?key:'other'),Buffer.byteLength(JSON.stringify({[key]:value}))-2)
 for(const [key,value] of Object.entries(packet))if(localKeys.has(key))add('local.'+key,Buffer.byteLength(JSON.stringify({[key]:value}))-2)
 for(const key of ['columnFull','columnDelta','columnXor'])if(Object.hasOwn(packet,key))add(key==='columnXor'?'common.numericXor':'common.numericColumns',Buffer.byteLength(JSON.stringify({[key]:packet[key]}))-2)
 return {compact,stats}
}
