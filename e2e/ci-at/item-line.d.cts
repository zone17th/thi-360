import type { Copy } from "./flex-speech";
export function form(raw:string,index?:number):"name"|"name-role"|null;
export function classify(before:Copy,after:Copy):"name"|"name-role"|"different-option"|"unclassified"|"stale-status";
