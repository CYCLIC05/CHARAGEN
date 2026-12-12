type Character={position:number[];moves?:{at:number;over:number;to:number[]}[];id:string;pose?:string};
type Flat={characters?:Character[];direction?:{view:string;move:string;on:string[];duration:number;yaw?:number}};
export function positionAt(character:Character,time:number):number[];
export function cameraForShot(flat:Flat,time:number):{position:[number,number,number];target:[number,number,number];fov:number};
