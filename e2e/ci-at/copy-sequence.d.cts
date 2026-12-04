import type { Copy } from "./flex-speech";
interface Projected{tokens:string[];whole:boolean;overflow:boolean}
interface Entry extends Projected{ordinal:number;phase:string;ms:number;copyStartMs:number|null;onTime:boolean;identity:string;freshGeneration:boolean;firstEqual:number}
export function project(s:string):Projected;
export function form(s:Projected):"name"|"name-role"|null;
export function liveForm(s:string):"name"|"name-role"|null;
export function createSequence(now?:()=>number):{data:{entries:Entry[];overflow:boolean;downReturnedMs:number|null;lastCopyStartMs:number|null};down():void;copy():void;baseline(c:Copy,stop:number):void;sample(c:Copy,stop:number,selected:string|undefined,ctx:{heading:boolean;role:boolean}):boolean};
