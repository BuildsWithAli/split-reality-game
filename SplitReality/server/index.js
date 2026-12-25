'use strict';

const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./engine');
const {installWebSocket} = require('./websocket');

const PUBLIC_DIR = path.resolve(__dirname,'../public');
const MIME = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.ico':'image/x-icon'};
function getDuration() {
  const minutes=Number(process.env.MISSION_MINUTES||15);
  return Number.isFinite(minutes)&&minutes>=1&&minutes<=120 ? Math.round(minutes*60_000) : 15*60_000;
}

function createGameServer(options={}) {
  const rooms=new Map(), peers=new Set();
  const durationMs=options.durationMs; // Normally each mode supplies its own duration; test harness may override.
  const MAX_ROOMS=150;
  const httpServer=http.createServer((req,res)=>{
    if(req.method!=='GET') {res.writeHead(405);res.end('Method not allowed');return;}
    let pathname;
    try {pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);} catch {res.writeHead(400);res.end('Bad URL');return;}
    if(pathname==='/health') {res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({status:'ok',app:'SplitReality'}));return;}
    if(pathname==='/') pathname='/index.html';
    const fullPath=path.resolve(PUBLIC_DIR,'.'+pathname);
    if(!fullPath.startsWith(PUBLIC_DIR+path.sep)) {res.writeHead(403);res.end('Forbidden');return;}
    const type=MIME[path.extname(fullPath)];
    if(!type) {res.writeHead(404);res.end('Not found');return;}
    fs.readFile(fullPath,(err,content)=>{
      if(err) {res.writeHead(404);res.end('Not found');return;}
      res.writeHead(200,{
        'content-type':type,'cache-control':'no-store',
        'x-content-type-options':'nosniff',
        'content-security-policy':"default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'self'; object-src 'none'"
      });
      res.end(content);
    });
  });
  function respond(peer,id,data) {peer.send('ack',data,id);}
  function snapshot(room) {
    engine.syncTimeout(room);
    for(const role of ['observer','operator']) {
      const client=room.players[role]?.peer;
      if(client&&!client.ended&&room.players[role].connected) client.send('room:state',engine.getPublicState(room,role));
    }
  }
  function broadcast(room,event,data) {
    for(const role of ['observer','operator']) {
      const peer=room.players[role]?.peer;
      if(peer&&!peer.ended&&room.players[role].connected) peer.send(event,data);
    }
  }
  function feedback(room,message,kind='info') {broadcast(room,'game:feedback',{message,kind});}
  function sendHistory(peer,room) {
    // Custom websocket frame max is 16 KiB, so send only 12 messages per packet (handles multi-byte Unicode).
    const messages=room.chat;
    if(!messages.length){peer.send('chat:history',{messages:[],reset:true});return;}
    for(let i=0;i<messages.length;i+=12)peer.send('chat:history',{messages:messages.slice(i,i+12),reset:i===0});
  }
  function tellPartner(room,role,event,data){
    const other=role==='observer'?'operator':'observer';
    const target=room.players[other]?.peer;
    if(target&&!target.ended&&room.players[other].connected)target.send(event,data);
  }
  function membership(peer) {
    const code=peer.session?.code,role=peer.session?.role;
    const room=rooms.get(code);
    return room&&role&&room.players[role]?.peer===peer ? {room,role}:null;
  }
  function attach(peer,room,role) {
    const seat=room.players[role];
    if(seat.peer&&seat.peer!==peer) {
      const previous=seat.peer; previous.session=null;
      previous.send('room:closed',{reason:'This player session was opened in another connection.'});
      previous.close();
    }
    seat.peer=peer; seat.connected=true;
    peer.session={code:room.code,role};
    room.lastActivity=Date.now();
    engine.resumeMission(room);
  }
  function closeRoom(room,reason) {
    broadcast(room,'room:closed',{reason});
    for(const role of ['observer','operator']) {
      const peer=room.players[role]?.peer;
      if(peer) peer.session=null;
    }
    rooms.delete(room.code);
  }
  function processEvent(peer,msg) {
    if(!msg||typeof msg!=='object'||Array.isArray(msg)||typeof msg.event!=='string') return;
    const {event,payload,id}=msg;
    const ack=(data)=>respond(peer,id,data);
    const member=membership(peer);
    if(event==='room:create') {
      if(member) return ack({ok:false,error:'Leave your current room first.'});
      if(rooms.size>=MAX_ROOMS) return ack({ok:false,error:'Room limit reached on this server.'});
      let code;do {code=engine.makeCode();}while(rooms.has(code));
      const mode=typeof payload?.mode==='string'&&Object.hasOwn(engine.MODES,payload.mode)?payload.mode:'operative';
      const room=engine.createRoom({code,mode,durationMs}),token=engine.makeToken();
      room.players.observer={token,peer:null,connected:false,ready:false};
      rooms.set(code,room);attach(peer,room,'observer');
      ack({ok:true,code,role:'observer',token});snapshot(room);sendHistory(peer,room);return;
    }
    if(event==='room:join') {
      if(member) return ack({ok:false,error:'Leave your current room first.'});
      const code=typeof payload?.code==='string'?payload.code.trim().toUpperCase():'';
      if(!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return ack({ok:false,error:'Enter a valid six-character room code.'});
      const room=rooms.get(code);
      if(!room) return ack({ok:false,error:'Room not found. Check the code and try again.'});
      if(room.status!=='lobby') return ack({ok:false,error:'This mission has already started.'});
      if(room.players.operator) return ack({ok:false,error:'This room is full (two players maximum).'});
      const token=engine.makeToken();
      room.players.operator={token,peer:null,connected:false,ready:false};
      attach(peer,room,'operator');
      ack({ok:true,code,role:'operator',token});snapshot(room);sendHistory(peer,room);return;
    }
    if(event==='room:resume') {
      const code=typeof payload?.code==='string'?payload.code.trim().toUpperCase():'';
      const token=typeof payload?.token==='string'?payload.token:'';
      const room=rooms.get(code);
      if(!room||!/^[a-f0-9]{48}$/.test(token)) return ack({ok:false,error:'Saved session is unavailable. Create or join a new room.'});
      const role=['observer','operator'].find(r=>room.players[r]?.token===token);
      if(!role) return ack({ok:false,error:'Saved player session expired. Create or join again.'});
      if(member&&(member.room!==room||member.role!==role)) return ack({ok:false,error:'Already connected to a different room.'});
      attach(peer,room,role);ack({ok:true,code,role,token});snapshot(room);sendHistory(peer,room);return;
    }
    if(!member) return ack({ok:false,error:'You must join a room first.'});
    const {room,role}=member;
    if(event==='chat:send') {
      if(!['lobby','playing','paused'].includes(room.status))return ack({ok:false,error:'Chat is closed for this mission.'});
      if(typeof payload?.text!=='string')return ack({ok:false,error:'Send a text message.'});
      const message=payload.text.replace(/[\x00-\x1f\x7f-\x9f]/g,'').trim();
      if(!message||[...message].length>200)return ack({ok:false,error:'Chat message must contain 1–200 characters.'});
      const now=Date.now();
      peer.chatTimes=peer.chatTimes.filter(t=>now-t<10_000);
      if(peer.chatTimes.length>=5)return ack({ok:false,error:'Chat rate limit: maximum 5 messages per 10 seconds.'});
      peer.chatTimes.push(now);
      const entry={id:++room.chatSequence,role,text:message,timestamp:now};
      room.chat.push(entry);
      if(room.chat.length>100)room.chat.shift();
      room.lastActivity=now;room.lastRoleAction[role]=now;
      ack({ok:true});broadcast(room,'chat:message',entry);return;
    }
    if(event==='chat:typing') {
      const now=Date.now();
      if(now-peer.lastTypingAt<1000)return ack({ok:true});
      peer.lastTypingAt=now;
      tellPartner(room,role,'chat:typing',{role});
      return ack({ok:true});
    }
    if(event==='room:ready') {
      if(room.status!=='lobby') return ack({ok:false,error:'Ready status can only change in the lobby.'});
      room.players[role].ready=payload?.ready===true;
      room.lastActivity=Date.now();ack({ok:true});snapshot(room);return;
    }
    if(event==='room:start') {
      if(role!=='observer') return ack({ok:false,error:'Only the Observer can start the mission.'});
      const result=engine.startMission(room);
      ack(result);
      if(result.ok) {feedback(room,'Mission started. Restore all five sectors!','success');snapshot(room);}
      return;
    }
    if(event==='game:action') {
      const now=Date.now();
      if(now-peer.actionWindow>1000) {peer.actionWindow=now;peer.actionCount=0;}
      if(++peer.actionCount>70) return ack({ok:false,error:'Too many inputs. Slow down.'});
      const result=engine.applyAction(room,role,payload,now);
      ack({ok:result.ok,error:result.error,dryRun:result.dryRun});
      if(result.changed) {
        room.lastActivity=now;
        if(result.message&&!result.private) feedback(room,result.message,result.kind);
        snapshot(room);
      } else if(result.message) peer.send('game:feedback',{message:result.message,kind:result.kind||'info'});
      return;
    }
    if(event==='room:restart') {
      if(role!=='observer') return ack({ok:false,error:'Only the Observer can restart the mission.'});
      if(!['won','lost'].includes(room.status)) return ack({ok:false,error:'Restart is available after the mission ends.'});
      engine.restartMission(room);ack({ok:true});snapshot(room);broadcast(room,'chat:history',{messages:[],reset:true});return;
    }
    if(event==='room:leave') {
      closeRoom(room,'A player left the room. Create another room to play again.');
      ack({ok:true});return;
    }
    ack({ok:false,error:'Unknown command.'});
  }
  installWebSocket(httpServer,peer=>{
    peers.add(peer);peer.session=null;peer.actionCount=0;peer.actionWindow=Date.now();peer.chatTimes=[];peer.lastTypingAt=0;
    peer.on('message',msg=>processEvent(peer,msg));
    peer.on('disconnect',()=>{
      peers.delete(peer);
      const member=membership(peer);
      if(!member)return;
      const {room,role}=member;
      room.players[role].connected=false;room.players[role].peer=null;
      engine.pauseMission(room);snapshot(room);
    });
  });
  const ticker=setInterval(()=>{
    for(const room of rooms.values()) {
      if(room.status!=='playing')continue;
      const beforeStatus=room.status;
      const changed=engine.syncTimeout(room);
      if(changed) {
        if(beforeStatus==='playing'&&room.status==='lost')feedback(room,'Time expired. Mission terminated.','error');
        snapshot(room);
      } else {
        broadcast(room,'mission:tick',{timeLeftMs:engine.getRemainingMs(room)});
        // Black Vault's final fragments must disappear from both clients after 25 seconds.
        if(room.mode==='black'&&room.stage===4&&room.stageStartedAt!==null){
          const age=Date.now()-room.stageStartedAt;
          if(age>=25_000&&age<26_000)snapshot(room);
        }
      }
    }
  },1000);ticker.unref();
  const janitor=setInterval(()=>{
    const now=Date.now();
    for(const room of rooms.values()) {
      if(now-room.lastActivity>2*60*60_000||
       (!room.players.observer?.connected&&!room.players.operator?.connected&&now-room.lastActivity>20*60_000))
        closeRoom(room,'Inactive room expired. Create a new room.');
    }
  },60_000);janitor.unref();
  async function stop() {
    clearInterval(ticker);clearInterval(janitor);
    for(const peer of [...peers])peer.close();
    if(httpServer.listening)await new Promise(resolve=>httpServer.close(resolve));
  }
  return {httpServer,rooms,stop};
}
function networkInfo(port) {
  console.log('\n ╔══════════════════════════════════════════╗');
  console.log(' ║  SPLITREALITY  /  THE SIGNAL VAULT       ║');
  console.log(' ╚══════════════════════════════════════════╝');
  console.log(`\n This laptop: http://localhost:${port}`);
  const urls=new Set();
  for(const list of Object.values(os.networkInterfaces())) for(const entry of list||[])
    if(entry.family==='IPv4'&&!entry.internal) urls.add(entry.address);
  for(const ip of urls)console.log(` Other devices: http://${ip}:${port}`);
  console.log('\n Connect both devices to the same Wi-Fi/hotspot.');
  console.log(' No installation or domain needed. Ctrl+C to stop.\n');
}
if(require.main===module) {
  const port=Number(process.env.PORT)||3000;
  const server=createGameServer();
  server.httpServer.listen(port,'0.0.0.0',()=>networkInfo(port));
  process.on('SIGINT',async()=>{await server.stop();process.exit(0);});
  process.on('SIGTERM',async()=>{await server.stop();process.exit(0);});
}
module.exports={createGameServer};
