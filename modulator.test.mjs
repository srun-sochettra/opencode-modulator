import test from 'node:test';import assert from 'node:assert/strict';import plugin,{createController,isEditMismatch}from './modulator.js';
const step=(s,m,id='deepseek-v4.1-flash-free',agent='build')=>({sessionID:s,assistantMessageID:m,agent,model:{providerID:'opencode',id}});
const tool=(s,m,id,status='error',agent='build')=>({sessionID:s,messageID:m,id,status,agent,tool:'edit',codemode:false,input:{secret:'PRIVATE'},error:{message:'Could not find oldString in README.md. It must match exactly, including whitespace and indentation.'}});
const context=(s,id='deepseek-v4.1-flash-free',agent='build')=>({sessionID:s,agent,model:{providerID:'opencode',id},system:[{type:'text',text:'base'}]});
const trigger=(c,s='s',m='m')=>{c.stepStarted(step(s,m));c.after(tool(s,m,'1'));c.after(tool(s,m,'2'));};
test('disabled by default',()=>{const c=createController();trigger(c);const e=context('s');c.context(e);assert.equal(e.system.length,1);});
test('exactly one system part after two failures',()=>{const c=createController({enabled:true,now:()=>1000});c.stepStarted(step('s','m'));c.after(tool('s','m','1'));let e=context('s');c.context(e);assert.equal(e.system.length,1);c.after(tool('s','m','2'));e=context('s');c.context(e);assert.equal(e.system.length,2);assert.match(e.system[1].text,/Re-read/);e=context('s');c.context(e);assert.equal(e.system.length,1);});
test('switches and unknown correlation fail closed',()=>{const c=createController({enabled:true,now:()=>1000});trigger(c);const g=context('s','glm-5.3-flash-free');c.context(g);assert.equal(g.system.length,1);const d=context('s');c.context(d);assert.equal(d.system.length,1);trigger(c,'t','n');const a=context('t','deepseek-v4.1-flash-free','child');c.context(a);assert.equal(a.system.length,1);c.after(tool('u','missing','1'));});
test('sessions isolated, dedup, cooldown, success reset',()=>{let time=1000;const c=createController({enabled:true,now:()=>time});trigger(c,'s','a');trigger(c,'t','b');const a=context('s'),b=context('t');c.context(a);c.context(b);assert.equal(a.system.length,2);assert.equal(b.system.length,2);c.after(tool('s','a','2'));c.after(tool('s','a','3','completed'));c.after(tool('s','a','4'));assert.equal(c.getState('s').pending,false);time+=60000;c.after(tool('s','a','5'));assert.equal(c.getState('s').pending,true);});
test('V2 registration, inert tool, cleanup',async()=>{const hooks=new Map(),disposed=[];let resolve;const stream={[Symbol.asyncIterator](){return{next:()=>new Promise(r=>resolve=r),return:async()=>{resolve?.({done:true});return{done:true};}};}};const setup={tool:{async hook(n,f){hooks.set(n,f);return{async dispose(){disposed.push(n);}};}},session:{async hook(n,f){hooks.set(n,f);return{async dispose(){disposed.push(n);}};}},event:{async subscribe(){return stream;}}};const cleanup=await plugin.setup(setup);assert.deepEqual([...hooks.keys()],['execute.before','execute.after','context']);const e=tool('s','m','1'),copy=structuredClone(e);hooks.get('execute.after')(e);assert.deepEqual(e,copy);await cleanup();assert.deepEqual(disposed,['context','execute.after','execute.before']);});

test('error classification excludes permission, abort and unrelated failures',()=>{
 assert.equal(isEditMismatch({message:'Could not find oldString in README.md. It must match exactly, including whitespace and indentation.'}),true);
 assert.equal(isEditMismatch({message:'Found 2 matches for oldString, but expected exactly one. Add more surrounding context'}),true);
 assert.equal(isEditMismatch({message:'Found 9 matches for oldString, but expected exactly one.'}),true);
 assert.equal(isEditMismatch({message:'No changes to apply: oldString and newString are identical.'}),false);
 for(const message of ['Permission denied','Operation cancelled','Request timed out','Network unavailable','File not found'])assert.equal(isEditMismatch({message}),false,message);
 const c=createController({enabled:true,now:()=>1000});c.stepStarted(step('s','m'));
 c.after({...tool('s','m','1'),error:{message:'Permission denied'}});
 c.after({...tool('s','m','2'),error:{message:'Operation cancelled'}});
 const e=context('s');c.context(e);assert.equal(e.system.length,1);
});
test('pending reminder expires after five minutes',()=>{
 let clock=1000;const c=createController({enabled:true,now:()=>clock});trigger(c);
 clock+=300001;const e=context('s');c.context(e);assert.equal(e.system.length,1);
 clock+=1;const next=context('s');c.context(next);assert.equal(next.system.length,1);
});
