/** Detachable magazines and their compatible, fungible cartridge types. */
const magazines:Record<string,{round:string,capacity:number}>={
 ammo_08:{round:'ammo_01',capacity:12},
 ammo_09:{round:'ammo_01',capacity:24},
 ammo_10:{round:'ammo_05',capacity:20}
}
export const magazineSpec=(id:string)=>magazines[id]
