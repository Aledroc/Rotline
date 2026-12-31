/** Story tracking is a local presentation preference, never a world rule. */
export function objectiveDefault(region:string,mode:string,saved:string|null){
 return saved===null?mode==='first'||region==='training':saved==='on'
}
