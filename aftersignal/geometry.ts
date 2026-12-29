export type Rect={left:number,right:number,bottom:number,top:number}
export type Footprint={id:string,floor:number,priority:number,bounds:Rect,courts?:Rect[]}
export const area=(r:Rect)=>(r.right-r.left)*(r.top-r.bottom)
export function intersection(a:Rect,b:Rect){
 const left=Math.max(a.left,b.left),right=Math.min(a.right,b.right)
 const bottom=Math.max(a.bottom,b.bottom),top=Math.min(a.top,b.top)
 return left<right&&bottom<top?{left,right,bottom,top}:null
}
function subtract(a:Rect,b:Rect){
 const cut=intersection(a,b)
 if(!cut)return [a]
 return [{...a,right:cut.left},{...a,left:cut.right},
 {...cut,bottom:a.bottom,top:cut.bottom},{...cut,bottom:cut.top,top:a.top}].filter(r=>area(r)>0)
}
function normalize(r:Rect){
 const [left,right,bottom,top]=[r.left,r.right,r.bottom,r.top].map(v=>Math.round(v*100)/100)
 if(!Number.isFinite(left+right+bottom+top)||left>=right||bottom>=top)throw Error('Неверные границы')
 return {left,right,bottom,top}
}
export function resolveBuildings(input:Footprint[]){
 const occupied=new Map<number,Rect[]>()
 const seen=new Set<string>()
 return [...input].sort((a,b)=>b.priority-a.priority||a.floor-b.floor||(a.id<b.id?-1:a.id>b.id?1:0)).map(s=>{
 const key=JSON.stringify([s.id,s.floor])
 if(!s.id||seen.has(key)||!Number.isInteger(s.floor)||!Number.isFinite(s.priority))throw Error('Неверный или повторный корпус '+key)
 seen.add(key)
 const reserved=occupied.get(s.floor)??[]
 let parts=[normalize(s.bounds)]
 for(const cut of [...(s.courts??[]).map(normalize),...reserved])parts=parts.flatMap(p=>subtract(p,cut))
 occupied.set(s.floor,reserved.concat(parts))
 return {id:s.id,floor:s.floor,parts,area:parts.reduce((sum,p)=>sum+area(p),0)}
 })
}
