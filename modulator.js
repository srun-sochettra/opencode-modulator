// SPDX-License-Identifier: MIT
// OpenCode 2.6.7 V2; original, disabled-by-default, ephemeral intervention.
const TARGET='opencode/deepseek-v4.1-flash-free';
const GUIDANCE='The previous file edits failed. Re-read the relevant file and error details, identify why the edit did not match, then make one targeted correction. Avoid repeating the same unsuccessful edit.';
const EDIT=new Set(['edit','write','apply_patch','patch']);
const PENDING_TTL_MS=5*60*1000;
// Conservative error classifier: inspect only in memory; never retain or log error text.
export function isEditMismatch(error){
 const text=typeof error==='string'?error:typeof error?.message==='string'?error.message:typeof error?.error==='string'?error.error:'';
 if(!text||text.length>4096)return false;
 // Only verified OpenCode 2.6.7 edit-anchor errors; never log or persist text.
 if(/^Could not find oldString in .+\. It must match exactly, including whitespace and indentation\./i.test(text))return true;
 if(/^Found (?:[2-9]|[1-9]\d+) matches for oldString, but expected exactly one\./i.test(text))return true;
 return false;
}
const pair=(a,b)=>JSON.stringify([a,b]);
export function createController({enabled=false,now=()=>Date.now()}={}){
 const steps=new Map(), sessions=new Map();
 function session(id){if(!sessions.has(id)){if(sessions.size>=128)sessions.delete(sessions.keys().next().value);sessions.set(id,{seen:new Set(),failures:0,last:-Infinity,pending:false,agent:null,pendingAt:0});}return sessions.get(id);}
 function stepStarted(ev){const e=ev?.properties??ev?.data??ev;if(typeof e?.sessionID!=='string'||typeof e?.assistantMessageID!=='string'||typeof e?.agent!=='string'||typeof e?.model?.providerID!=='string'||typeof e?.model?.id!=='string')return;const k=pair(e.sessionID,e.assistantMessageID);steps.delete(k);steps.set(k,{agent:e.agent,model:`${e.model.providerID}/${e.model.id}`,at:now()});if(steps.size>512)steps.delete(steps.keys().next().value);}
 function after(e){if(!enabled||typeof e?.sessionID!=='string'||typeof e?.messageID!=='string'||typeof e?.agent!=='string'||typeof e?.id!=='string')return;const step=steps.get(pair(e.sessionID,e.messageID));if(!step||step.agent!==e.agent||step.model!==TARGET||now()<step.at||now()-step.at>1800000||!EDIT.has(e.tool)||e.codemode===true)return;const s=session(e.sessionID),call=pair(e.messageID,e.id);if(s.seen.has(call))return;s.seen.add(call);if(s.seen.size>256)s.seen.delete(s.seen.values().next().value);if(e.status==='completed'){s.failures=0;s.pending=false;s.agent=null;s.pendingAt=0;return;}if(e.status!=='error'||!isEditMismatch(e.error))return;s.failures=Math.min(100,s.failures+1);if(s.failures<2||s.pending||now()-s.last<60000)return;s.pending=true;s.agent=e.agent;s.pendingAt=now();s.last=now();}
 function context(e){if(!enabled||typeof e?.sessionID!=='string')return;const s=sessions.get(e.sessionID);if(!s?.pending)return;const eligible=now()-s.pendingAt<=PENDING_TTL_MS&&now()>=s.pendingAt&&e?.model?.providerID==='opencode'&&e?.model?.id==='deepseek-v4.1-flash-free'&&e.agent===s.agent&&Array.isArray(e.system);s.pending=false;s.agent=null;s.pendingAt=0;if(eligible)e.system.push({type:'text',text:GUIDANCE});}
 return{stepStarted,after,context,getState:id=>({...sessions.get(id)})};
}
export default {id:'opencode-modulator',async setup(ctx){const controller=createController({enabled:process.env.OPENCODE_MODULATOR_ENABLE==='1'}),regs=[];let iterator;try{regs.push(await ctx.tool.hook('execute.before',()=>{}));regs.push(await ctx.tool.hook('execute.after',e=>{try{controller.after(e);}catch{}}));regs.push(await ctx.session.hook('context',e=>{try{controller.context(e);}catch{}}));const stream=await ctx.event.subscribe({types:['session.step.started']});if(typeof stream?.[Symbol.asyncIterator]!=='function')throw Error('step stream unavailable');iterator=stream[Symbol.asyncIterator]();void(async()=>{try{while(true){const n=await iterator.next();if(n.done)break;if(n.value?.type==='session.step.started')controller.stepStarted(n.value);}}catch{}})();}catch(error){try{await iterator?.return?.();}catch{}for(const r of regs.reverse()){try{await r?.dispose?.();}catch{}}throw error;}return async()=>{try{await iterator?.return?.();}catch{}for(const r of regs.reverse()){try{await r?.dispose?.();}catch{}}};}};
