/** Browser-local layout only. World/character saves and network state are independent. */
export type WindowPosition={x:number,y:number}
export type InventoryWindowLayout={version:1,positions:[WindowPosition|null,WindowPosition|null],pins:[boolean,boolean]}
export const layoutKey='rotline.inventory-layout.v1'
export function parseWindowLayout(raw:string|null):InventoryWindowLayout{
 const fallback:InventoryWindowLayout={version:1,positions:[null,null],pins:[false,false]}
 try{
  const v=JSON.parse(raw??'null')
  if(v?.version!==1||!Array.isArray(v.positions)||!Array.isArray(v.pins))return fallback
  for(const i of [0,1] as const){
   const p=v.positions[i]
   if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)fallback.positions[i]={x:p.x,y:p.y}
   fallback.pins[i]=v.pins[i]===true
  }
 }catch{}
 return fallback
}
/** A saved anchor references the viewport, not a particular resolution. The
 * entire expanded pane remains accessible even if the last window was larger. */
export function clampWindowPosition(x:number,y:number,w:number,h:number,vw:number,vh:number){
 return {x:Math.round(Math.max(0,Math.min(x,Math.max(0,vw-w)))),y:Math.round(Math.max(0,Math.min(y,Math.max(0,vh-h))))}
}
