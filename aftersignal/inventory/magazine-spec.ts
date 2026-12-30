/** Ammunition carriers and their compatible, fungible cartridge types. */
const magazines:Record<string,{round:string,capacity:number,clip?:boolean}>={
 ammo_08:{round:'ammo_01',capacity:12},
 ammo_09:{round:'ammo_01',capacity:24},
 ammo_10:{round:'ammo_05',capacity:20},
 ammo_11:{round:'ammo_03',capacity:5,clip:true}
}
export const magazineSpec=(id:string)=>magazines[id]
