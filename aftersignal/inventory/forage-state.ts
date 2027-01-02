export const forageLimit=256
export function forageKey(key:string){
 if(!/^-?\d{1,6},-?\d{1,6}$/.test(key))return
 const [x,y]=key.split(',').map(Number)
 if(key!==x+','+y)return
 return [x,y] as const
}
export function validForageRows(value:unknown){
 if(value===undefined)return true
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const rows=Object.entries(value)
 return rows.length>0&&rows.length<=forageLimit&&rows.every(([key,until])=>!!forageKey(key)&&Number.isSafeInteger(until)&&until>0)
}
