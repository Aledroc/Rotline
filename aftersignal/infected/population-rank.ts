import {CELL,distance,type XY} from '../worldgen/spatial.ts'
/** Exact population ordering. Compute the original nearest Euclidean distance
 * once per candidate group rather than in every sort comparison.
 * Original tie-break and input entity identity are retained. */
export function rankPopulationGroups<T extends {id:string,cell:string}>(groups:T[],players:XY[]):T[]{
 if(groups.length<2)return groups
 return groups.map(group=>{
  const [x,y]=group.cell.split(',').map(Number),center={x:x*CELL+32,y:y*CELL+32}
  let nearest=Infinity
  for(const p of players)nearest=Math.min(nearest,distance(p,center))
  return {group,nearest}
 }).sort((a,b)=>a.nearest-b.nearest||a.group.id.localeCompare(b.group.id)).map(g=>g.group)
}

