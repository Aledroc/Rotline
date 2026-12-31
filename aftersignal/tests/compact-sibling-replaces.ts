import type {compare} from '../vendor/json-patch/index.mjs'
type Operations=ReturnType<typeof compare>
type Op=Operations[number]
type State=Record<string,any>
type Parent={path:string,value:unknown,children:number,blocked:boolean}
// Deliberately narrow direct children of known stable small public objects.
// UUID paths are literal (no JSON Pointer escapes); all unfamiliar paths or
// structural array changes conservatively preserve the original RFC ops.
const motion=/^\/players\/([0-9a-f-]{36})\/motion(?:\/([^/]+))?$/
const player=/^\/players\/([0-9a-f-]{36})$/
const entity=/^\/(mobs|roadVehicles)\/(0|[1-9]\d*)(?:\/([^/]+))?$/
const encoder=new TextEncoder()
const bytes=(s:string)=>typeof Buffer==='undefined'?encoder.encode(s).byteLength:Buffer.byteLength(s)
/** Representation only. Coalesce consecutive direct sibling replacements
 * if a shallow copy of the exact old parent with those direct replacements
 * is cheaper in serialized UTF-8 bytes (retains key order and unchanged nested fields).
 * Do not change any other operation, reorder barriers, or merge across a
 * sibling/ancestor structural edit. Uses unchanged RFC6902 compare/apply. */
export function compactSiblingReplacements(operations:Operations,previous:State):Operations{
 if(operations.length<2)return operations
 const parents=new Map<string,Parent>(),parentAt=new Array<string|undefined>(operations.length),blockedPlayers=new Set<string>(),blockedArrays=new Set<string>();let blockedRoster=false
 const motionParent=(id:string)=>'/players/'+id+'/motion'
 function add(k:string,value:unknown,direct:boolean,i:number){
  let p=parents.get(k);if(!p){p={path:k,value,children:0,blocked:false};parents.set(k,p)}
  if(direct&&operations[i].op==='replace'){p.children++;parentAt[i]=k}else p.blocked=true
 }
 for(const [i,op] of operations.entries()){
  if(op.op!=='replace'&&op.op!=='add'&&op.op!=='remove')return operations
  const path=op.path;if(!path)return operations
  if(path==='/players'){blockedRoster=true;continue}
  const actor=player.exec(path);if(actor){blockedPlayers.add(actor[1]);continue}
  const m=motion.exec(path)
  if(m){add(motionParent(m[1]),previous.players?.[m[1]]?.motion,!!m[2],i);continue}
  // Deeper motion descendants may move a child outside the adjacent run.
  const inner=/^\/players\/([0-9a-f-]{36})\/motion\//.exec(path);if(inner){blockedPlayers.add(inner[1]);continue}
  if(path==='/mobs'||path==='/roadVehicles'){blockedArrays.add(path.slice(1));continue}
  const e=entity.exec(path)
  if(e){const kind=e[1],idx=Number(e[2]);if(!e[3]){if(op.op!=='replace')blockedArrays.add(kind);add('/'+kind+'/'+idx,previous[kind]?.[idx],false,i)}else add('/'+kind+'/'+idx,previous[kind]?.[idx],true,i);continue}
  const deeper=/^\/(mobs|roadVehicles)\/(0|[1-9]\d*)\//.exec(path);if(deeper){add('/'+deeper[1]+'/'+deeper[2],previous[deeper[1]]?.[Number(deeper[2])],false,i);continue}
  if(path.startsWith('/mobs/'))blockedArrays.add('mobs');else if(path.startsWith('/roadVehicles/'))blockedArrays.add('roadVehicles')
 }
 let changed=false
 const result:Op[]=[]
 for(let i=0;i<operations.length;){
  const k=parentAt[i],p=k?parents.get(k):undefined
  if(!p||p.blocked||!p.value||typeof p.value!=='object'||Array.isArray(p.value)||p.children<2||p.path.startsWith('/players/')&&(blockedRoster||blockedPlayers.has(p.path.split('/')[2]))||(!p.path.startsWith('/players/')&&blockedArrays.has(p.path.split('/')[1]))){result.push(operations[i++]);continue}
  let end=i+1;while(parentAt[end]===k)end++
  // Require every direct replacement affecting the parent to be in this one
  // adjacent run. Any nested/structural sibling above blocked the parent.
  if(end-i!==p.children){result.push(operations[i++]);continue}
  const replaced=operations.slice(i,end),value={...p.value as State};let valid=true
  for(const op of replaced){
   const key=op.path.slice(op.path.lastIndexOf('/')+1).replace(/~1/g,'/').replace(/~0/g,'~')
   if(op.op!=='replace'||!Object.hasOwn(value,key)||['__proto__','constructor','prototype'].includes(key)){valid=false;break}
   value[key]=op.value
  }
  if(!valid){result.push(...replaced);i=end;continue}
  const group={op:'replace',path:k!,value} as Op
  const old=replaced.reduce((n,op)=>n+bytes(JSON.stringify(op)),replaced.length-1)
  if(bytes(JSON.stringify(group))<old){result.push(group);changed=true}else result.push(...replaced)
  i=end
 }
 return changed?result:operations
}
