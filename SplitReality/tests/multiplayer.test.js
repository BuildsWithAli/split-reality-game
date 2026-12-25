'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createGameServer}=require('../server/index');
const e=require('../server/engine');
async function start(){
  const server=createGameServer();
  await new Promise(resolve=>server.httpServer.listen(0,'127.0.0.1',resolve));
  return {server,url:`ws://127.0.0.1:${server.httpServer.address().port}/ws`};
}
function client(url){
  return new Promise((resolve,reject)=>{
    const ws=new WebSocket(url),messages=[],watchers=[];
    ws.onmessage=ev=>{
      const msg=JSON.parse(ev.data);messages.push(msg);
      for(let i=watchers.length-1;i>=0;i--)if(watchers[i].test(msg)){clearTimeout(watchers[i].timer);watchers[i].resolve(msg);watchers.splice(i,1)}
    };
    ws.onerror=reject;
    ws.onopen=()=>resolve({ws,messages,wait(test,ms=2500){
      const existing=messages.find(test);if(existing)return Promise.resolve(existing);
      return new Promise((res,rej)=>{
        const watcher={test,resolve:res,timer:null};
        watcher.timer=setTimeout(()=>{const i=watchers.indexOf(watcher);if(i>=0)watchers.splice(i,1);rej(new Error('Timed out waiting for event'))},ms);
        watchers.push(watcher);
      });
    },ask(event,payload={}){
      const id=++client.nextId;
      const match=m=>m.event==='ack'&&m.id===id;
      const awaited=this.wait(match);
      ws.send(JSON.stringify({event,id,payload}));
      return awaited.then(r=>r.data);
    }});
  });
}
client.nextId=0;
const close=c=>{try{c.ws.close()}catch{}};
test('Two real WebSocket clients: room create/join, chat, callout, ready and stage synchronization',async()=>{
  const {server,url}=await start();let a,b;
  try{
    a=await client(url);b=await client(url);
    const created=await a.ask('room:create',{mode:'recruit'});assert.equal(created.ok,true);
    const joined=await b.ask('room:join',{code:created.code});assert.equal(joined.ok,true);
    const snapshotA=a.messages.filter(m=>m.event==='room:state').at(-1).data;
    const snapshotB=b.messages.filter(m=>m.event==='room:state').at(-1).data;
    assert.equal(snapshotA.mode,'recruit');assert.ok(snapshotA.data.rules&&!snapshotA.data.lamps);
    assert.ok(snapshotB.data.lamps&&!snapshotB.data.rules);
    assert.equal((await a.ask('chat:send',{text:'<img src=x onerror=alert(1)>'})).ok,true);
    await b.wait(m=>m.event==='chat:message'&&m.data.text==='<img src=x onerror=alert(1)>');
    assert.equal((await a.ask('chat:send',{text:'\u0000\u0001'})).ok,false);
    assert.equal((await a.ask('chat:send',{text:'Z'.repeat(201)})).ok,false);
    const authorChat=a.messages.filter(m=>m.event==='chat:message').at(-1);
    assert.equal(authorChat.data.role,'observer');
    assert.equal((await a.ask('room:ready',{ready:true})).ok,true);
    assert.equal((await b.ask('room:ready',{ready:true})).ok,true);
    assert.equal((await a.ask('room:start')).ok,true);
    const room=server.rooms.get(created.code);
    assert.equal(room.status,'playing');
    const answer=room.puzzles.signal.rules[room.puzzles.signal.lamps.join('')];
    for(const symbol of answer)assert.equal((await b.ask('game:action',{type:'signal:press',symbol})).ok,true);
    assert.equal(room.stage,0);
    assert.equal((await b.ask('game:action',{type:'confirm:accept'})).ok,false);
    assert.equal((await a.ask('game:action',{type:'confirm:accept'})).ok,true);
    assert.equal(room.stage,1);
    const aF=e.getPublicState(room,'observer'),bF=e.getPublicState(room,'operator');
    assert.ok(aF.data.noise&&!aF.data.offsets);assert.ok(bF.data.offsets&&!bF.data.noise);
  }finally{if(a)close(a);if(b)close(b);await server.stop();}
});
test('Chat rate limit, room isolation, history and resume token',async()=>{
  const {server,url}=await start();let a,b,c;
  try{
    a=await client(url);b=await client(url);c=await client(url);
    const first=await a.ask('room:create');
    await b.ask('room:join',{code:first.code});
    const second=await c.ask('room:create');
    assert.equal(second.ok,true);
    for(let i=0;i<5;i++)assert.equal((await a.ask('chat:send',{text:`message-${i}`})).ok,true);
    assert.equal((await a.ask('chat:send',{text:'sixth'})).ok,false);
    assert.equal(c.messages.some(x=>x.event==='chat:message'),false);
    const token=first.token;const resumed=await a.ask('room:resume',{code:first.code,token});
    assert.equal(resumed.ok,true);
    const histories=a.messages.filter(m=>m.event==='chat:history');
    assert.ok(histories.length>=2);assert.equal(histories.at(-1).data.messages.length,5);
  }finally{if(a)close(a);if(b)close(b);if(c)close(c);await server.stop();}
});
