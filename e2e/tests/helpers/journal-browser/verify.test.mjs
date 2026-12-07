import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyTrace} from './verify.mjs';
const readNever={get(){throw Error("shape must fail before request")}};
test("rejects an empty TRACE delivery before any HTTP reads",async()=>{await assert.rejects(verifyTrace(readNever,readNever,{version:1,chain:[],terminal:[]}),/number of fixture cases/)});
test("rejects a duplicated directional case without treating four rows as four behaviors",async()=>{
 const chain=Array.from({length:4},()=>({case:"correctionForward"}));
 await assert.rejects(verifyTrace(readNever,readNever,{version:1,chain,terminal:[1,2,3,4]}),/duplicate/);
});
test("rejects a duplicated neutral state before using any receipt",async()=>{
 const chain=["correctionForward","correctionReverse","compensationForward","compensationReverse"].map(c=>({case:c}));
 await assert.rejects(verifyTrace(readNever,readNever,{version:1,chain,terminal:Array.from({length:4},()=>({state:"RESTRICTED"}))}),/duplicate/);
});
