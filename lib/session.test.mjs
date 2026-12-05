import test from "node:test";
import assert from "node:assert/strict";
import {recoverSession} from "./session.mjs";
const cards=[{id:"one",question:"Q",answer:"A",version:1},{id:"two",question:"Q2",answer:"A2",version:1}];
test("refresh keeps the original queue, progress, pause and uncertain request",()=>{
 const original={...recoverSession(null,cards),index:1,results:["remembered"],paused:true,request:"stable-request",pendingResult:"forgot",last:{request:"previous-request",index:0}};
 const recovered=recoverSession(JSON.stringify(original),[]);
 assert.deepEqual(recovered,original);
 assert.equal(recovered.cards[recovered.index].id,"two");
 assert.equal(recovered.request,"stable-request");
});
test("new session starts at first card; corrupt progress is rejected",()=>{
 assert.equal(recoverSession(null,cards).index,0);
 assert.throws(()=>recoverSession(JSON.stringify({...recoverSession(null,cards),index:4}),cards));
 assert.throws(()=>recoverSession("broken",cards));
});
