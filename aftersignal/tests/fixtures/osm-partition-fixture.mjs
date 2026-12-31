// TEST ONLY: emulate bbox object selection and recursive reference closure
// over a deliberately artificial OSM-format fixture. Never use as actual geography.
export function queryBoxes(query){
 const found=[...query.matchAll(/\((-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+)\)/g)]
 return [...new Map(found.map(m=>[m[0],m.slice(1).map(Number)])).values()]
}
export function sliceFixture(fixture,boxes){
 const key=(type,id)=>type+':'+id,all=new Map(fixture.elements.map(e=>[key(e.type,e.id),e])),selected=new Map()
 const inside=e=>boxes.some(([s,w,n,r])=>e.lat>=s&&e.lat<=n&&e.lon>=w&&e.lon<=r)
 const refs=e=>e.type==='way'?e.nodes.map(id=>key('node',id)):e.type==='relation'?e.members.map(m=>key(m.type,m.ref)):[]
 function intersects(e,seen=new Set()){
  const id=key(e.type,e.id);if(seen.has(id))return false;seen.add(id)
  return e.type==='node'?inside(e):refs(e).some(id=>intersects(all.get(id),seen))
 }
 function add(e){const id=key(e.type,e.id);if(selected.has(id))return;selected.set(id,e);for(const r of refs(e))add(all.get(r))}
 for(const e of fixture.elements)if(e.tags&&Object.keys(e.tags).length&&intersects(e))add(e)
 return {...fixture,elements:[...selected.values()]}
}
