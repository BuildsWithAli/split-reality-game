'use strict';

// SplitReality V2 — server-authoritative, secret-partitioned, two-person puzzle engine.
// Zero third-party dependencies. This engine intentionally NEVER serializes the puzzle room.
const crypto = require('node:crypto');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SYMBOLS = ['TRIANGLE', 'CIRCLE', 'SQUARE', 'CROSS'];
const DIRECTIONS = [[0,-1],[1,0],[0,1],[-1,0]]; // north, east, south, west
const MODES = Object.freeze({
  recruit: {label:'Recruit',minutes:20,lockBaseMs:5000,dryRunPenaltyMs:0,hideFinalAfterMs:null,readback:false,showSignalProgress:true},
  operative: {label:'Operative',minutes:15,lockBaseMs:10000,dryRunPenaltyMs:5000,hideFinalAfterMs:null,readback:false,showSignalProgress:true},
  black: {label:'Black Vault',minutes:12,lockBaseMs:10000,dryRunPenaltyMs:5000,hideFinalAfterMs:25000,readback:true,showSignalProgress:false}
});
const PENALTY_MS = 12000;
const STAGES = [
  {id:'signal',title:'Signal Relay',eyebrow:'SECTOR 01',subtitle:'Read the lamps. Decode the correct four-symbol cascade.',analyst:'observer',executor:'operator'},
  {id:'frequency',title:'Frequency Lock',eyebrow:'SECTOR 02',subtitle:'Exchange the noise readings and calibrate three channels.',analyst:'operator',executor:'observer'},
  {id:'pressure',title:'Pressure Matrix',eyebrow:'SECTOR 03',subtitle:'Combine hidden drift gauges with classified equations.',analyst:'observer',executor:'operator'},
  {id:'maze',title:'Blind Corridor',eyebrow:'SECTOR 04',subtitle:'One player plans the route; the other pilots blind.',analyst:'operator',executor:'observer'},
  {id:'final',title:'Split Key',eyebrow:'SECTOR 05',subtitle:'Exchange the missing halves of two authorization keys.',analyst:null,executor:null}
];
const rand = (a,b) => crypto.randomInt(a,b+1);
const mod = value => ((value % 10)+10)%10;
const pick = list => list[rand(0,list.length-1)];
const makeCode = () => Array.from({length:6},()=>ALPHABET[rand(0,ALPHABET.length-1)]).join('');
const makeToken = () => crypto.randomBytes(24).toString('hex');
const digits = n => Array.from({length:n},()=>rand(0,9));
const fourDigits = () => String(rand(0,9999)).padStart(4,'0');
function shuffle(array) {
  const a=[...array];
  for(let i=a.length-1;i>0;i--){const j=rand(0,i);[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
const same = (a,b) => a.length===b.length&&a.every((v,i)=>v===b[i]);
function validTriple(values){return Array.isArray(values)&&values.length===3&&values.every(x=>Number.isInteger(x)&&x>=0&&x<=9);}
function validTripleString(value){return typeof value==='string'&&/^\d{3}$/.test(value);}
function signalPuzzle(){
  const rules={};for(let bits=0;bits<8;bits++) rules[bits.toString(2).padStart(3,'0')]=shuffle(SYMBOLS);
  return {lamps:Array.from({length:3},()=>rand(0,1)),rules,draft:[]};
}
function frequencyPuzzle(){
  const noise=digits(3),offsets=digits(3),ops=shuffle(['add','subtract','double-add']);
  return {noise,offsets,ops,target:noise.map((n,i)=>mod(ops[i]==='add'?n+offsets[i]:ops[i]==='subtract'?n-offsets[i]:2*n+offsets[i])),values:[0,0,0]};
}
function pressureClues(target,gauge){const [a,b,c]=target,[g1,g2,g3]=gauge;
  // A fourth checksum is essential: the first three equations over Z10 have determinant 2,
  // and therefore ALWAYS admit two solutions. The odd-coefficient checksum disambiguates them.
  return [mod(a+b+g1),mod(b+c+g2),mod(a+c+g3),mod(a+b+3*c+g1)];
}
function pressureSolutions(clues,gauges){
  const answers=[];
  for(let a=0;a<10;a++)for(let b=0;b<10;b++)for(let c=0;c<10;c++)
    if(same(pressureClues([a,b,c],gauges),clues))answers.push([a,b,c]);
  return answers;
}
function pressurePuzzle(){
  const target=digits(3),gauges=digits(3),clues=pressureClues(target,gauges);
  if(pressureSolutions(clues,gauges).length!==1)throw new Error('Pressure puzzle must have a unique answer');
  return {target,gauges,clues,values:[0,0,0]};
}
const key = (x,y,f) => `${x},${y},${f}`;
function routeSearch(hazards,facing,start=[0,0],goal=[4,4]){
  const blocked=new Set(hazards.map(([x,y])=>`${x},${y}`));
  const seen=new Set([key(start[0],start[1],facing)]);
  const queue=[{x:start[0],y:start[1],f:facing,path:''}];
  for(let head=0;head<queue.length;head++){
    const node=queue[head];
    if(node.x===goal[0]&&node.y===goal[1])return node.path;
    for(const command of ['F','L','R']){
      let {x,y,f}=node;
      if(command==='L')f=(f+3)%4;
      if(command==='R')f=(f+1)%4;
      if(command==='F'){
        x+=DIRECTIONS[f][0];y+=DIRECTIONS[f][1];
        if(x<0||x>4||y<0||y>4||blocked.has(`${x},${y}`))continue;
      }
      const id=key(x,y,f);
      if(!seen.has(id)){seen.add(id);queue.push({x,y,f,path:node.path+command});}
    }
  }
  return null;
}
function mazePuzzle(){
  for(let tries=0;tries<12000;tries++){
    const all=[];
    for(let y=0;y<5;y++)for(let x=0;x<5;x++)if((x!==0||y!==0)&&(x!==4||y!==4))all.push([x,y]);
    const hazards=shuffle(all).slice(0,8),facing=rand(0,3);
    const path=routeSearch(hazards,facing);
    if(path&&path.length>=8&&path.length<=24)return {hazards,startFacing:facing,facing,pos:[0,0],moves:0,shortestLength:path.length};
  }
  throw new Error('Unable to generate reachable maze');
}
function generatePuzzles(){
  return {signal:signalPuzzle(),frequency:frequencyPuzzle(),pressure:pressurePuzzle(),maze:mazePuzzle(),final:{observerCode:fourDigits(),operatorCode:fourDigits(),observerReady:false,operatorReady:false}};
}
function addLedger(room,message,now=Date.now()){
  room.ledger.push({message,time:now});
  if(room.ledger.length>6)room.ledger.shift();
}
function createRoom({code=makeCode(),mode='operative',durationMs}={}){
  if(!Object.hasOwn(MODES,mode))mode='operative';
  const duration=durationMs??MODES[mode].minutes*60000;
  return {code,mode,durationMs:duration,remainingMs:duration,endsAt:null,status:'lobby',stage:0,stageStartedAt:null,
    strikes:0,attempts:[0,0,0,0,0],lockUntil:null,pending:null,readbackVerified:false,pausedAt:null,
    ledger:[],chat:[],chatSequence:0,lastActivity:Date.now(),lastRoleAction:{observer:Date.now(),operator:Date.now()},
    puzzles:generatePuzzles(),players:{observer:null,operator:null}};
}
function getRemainingMs(room,now=Date.now()){
  return room.status==='playing'&&room.endsAt!==null?Math.max(0,room.endsAt-now):room.remainingMs;
}
function expirePending(room,now){
  if(room.pending&&room.status==='playing'&&now>=room.pending.expiresAt){
    if(room.pending.type==='signal')room.puzzles.signal.draft=[];
    room.pending=null;addLedger(room,'Partner confirmation window expired.',now);return true;
  }
  return false;
}
function syncTimeout(room,now=Date.now()){
  let changed=expirePending(room,now);
  if(room.status==='playing'&&getRemainingMs(room,now)===0){
    room.status='lost';room.remainingMs=0;room.endsAt=null;room.pending=null;room.lockUntil=null;
    addLedger(room,'MISSION FAILED — timer reached zero.',now);changed=true;
  }
  return changed;
}
const bothConnected = room => !!(room.players.observer?.connected&&room.players.operator?.connected);
const bothReady = room => !!(room.players.observer?.ready&&room.players.operator?.ready);
function startMission(room,now=Date.now()){
  if(room.status!=='lobby')return {ok:false,error:'The mission already started.'};
  if(!bothConnected(room)||!bothReady(room))return {ok:false,error:'Both players must connect and mark READY.'};
  room.status='playing';room.endsAt=now+room.remainingMs;room.stageStartedAt=now;room.lastActivity=now;
  room.lastRoleAction={observer:now,operator:now};
  addLedger(room,'Mission started. Sector 01 online.',now);return {ok:true};
}
function pauseMission(room,now=Date.now()){
  if(room.status==='playing'){
    room.remainingMs=getRemainingMs(room,now);room.endsAt=null;room.status=room.remainingMs>0?'paused':'lost';room.pausedAt=now;
    addLedger(room,'Mission paused: a player disconnected.',now);
  }
}
function resumeMission(room,now=Date.now()){
  if(room.status==='paused'&&bothConnected(room)){
    const pauseLength=now-(room.pausedAt??now);
    if(room.lockUntil)room.lockUntil+=pauseLength;
    if(room.pending)room.pending.expiresAt+=pauseLength;
    if(room.stageStartedAt!==null)room.stageStartedAt+=pauseLength;
    room.pausedAt=null;room.status='playing';room.endsAt=now+room.remainingMs;
    addLedger(room,'Both terminals online. Mission resumed.',now);return true;
  }
  return false;
}
function restartMission(room,now=Date.now()){
  room.status='lobby';room.stage=0;room.strikes=0;room.endsAt=null;room.remainingMs=room.durationMs;
  room.attempts=[0,0,0,0,0];room.lockUntil=null;room.pending=null;room.readbackVerified=false;
  room.stageStartedAt=null;room.pausedAt=null;room.puzzles=generatePuzzles();room.ledger=[];room.chat=[];room.chatSequence=0;
  for(const p of Object.values(room.players))if(p)p.ready=false;
  room.lastActivity=now;
}
function spendTime(room,amount,now=Date.now()){
  if(amount<=0)return;
  room.remainingMs=Math.max(0,getRemainingMs(room,now)-amount);
  if(room.remainingMs===0){room.status='lost';room.endsAt=null;room.pending=null;addLedger(room,'MISSION FAILED — time exhausted.',now);}
  else if(room.status==='playing')room.endsAt=now+room.remainingMs;
}
function penalize(room,now=Date.now(),reason='Incorrect attempt'){
  const index=room.stage;
  room.attempts[index]++;
  room.strikes++;
  spendTime(room,PENALTY_MS,now);
  if(room.status==='playing')room.lockUntil=now+MODES[room.mode].lockBaseMs*2**(room.attempts[index]-1);
  addLedger(room,`${reason}: −12 seconds${room.status==='playing'?' and lockout':''}.`,now);
}
function advance(room,now=Date.now()){
  room.pending=null;room.lockUntil=null;room.readbackVerified=false;
  if(room.stage===STAGES.length-1){
    room.remainingMs=getRemainingMs(room,now);room.status='won';room.endsAt=null;
    addLedger(room,'VAULT SECURED. Both terminals authorized.',now);
  }else{
    room.stage++;room.stageStartedAt=now;addLedger(room,`Sector ${String(room.stage+1).padStart(2,'0')} unlocked.`,now);
  }
}
const error = message => ({ok:false,error:message});
const update = (message,kind='info') => ({ok:true,changed:true,message,kind});
const forbidden = role => error(`That action belongs to the ${role==='observer'?'Observer':'Operator'} terminal.`);
function applyAction(room,role,action,now=Date.now()){
  if(!['observer','operator'].includes(role))return error('Invalid role.');
  if(syncTimeout(room,now)&&room.status==='lost')return {ok:false,error:'Time expired.',changed:true};
  if(room.status!=='playing')return error('Mission is not active.');
  if(!action||typeof action!=='object'||Array.isArray(action)||typeof action.type!=='string')return error('Malformed action.');
  // The Cartographer can continue privately dry-running routes during lockout.
  if(action.type!=='maze:dryrun'&&room.lockUntil&&now<room.lockUntil)return error(`Controls locked for ${Math.ceil((room.lockUntil-now)/1000)}s.`);
  if(room.pending&&now>=room.pending.expiresAt)expirePending(room,now);
  const stage=STAGES[room.stage];
  const puzzle=room.puzzles[stage.id];
  room.lastRoleAction[role]=now;
  const canExecute=()=>!stage.executor||role===stage.executor;
  const fail=(msg)=>{penalize(room,now,msg);return update(`${msg} — 12s penalty and escalating lockout.`,'error');};
  const done=(msg)=>{addLedger(room,msg,now);advance(room,now);return {...update(msg,'success'),advanced:true};};
  const queue=(type,draft)=>{
    room.pending={type,by:role,draft,expiresAt:now+15000,stage:room.stage};
    addLedger(room,`${role==='observer'?'Observer':'Operator'} requested partner confirmation.`,now);
    return update('Draft sent for partner confirmation (15 seconds).');
  };
  if(action.type==='confirm:reject'||action.type==='confirm:accept'){
    if(!room.pending)return error('No confirmation is pending.');
    if(room.pending.by===role)return error('You cannot confirm your own submission.');
    if(action.type==='confirm:reject'){
      if(room.pending.type==='signal')room.puzzles.signal.draft=[];
      room.pending=null;addLedger(room,'Partner declined the draft.',now);return update('Draft cancelled. No penalty.');
    }
    const {type,draft}=room.pending;
    room.pending=null;
    if(type==='signal'){
      if(same(draft,puzzle.rules[puzzle.lamps.join('')]))return done('Signal Relay calibrated.');
      puzzle.draft=[];return fail('Incorrect symbol cascade');
    }
    if(type==='frequency')return same(draft,puzzle.target)?done('Frequency receiver aligned.'):fail('Frequency mismatch');
    if(type==='pressure')return same(draft,puzzle.target)?done('Pressure matrix stabilized.'):fail('Pressure mismatch');
    return error('Unexpected pending draft.');
  }
  if(room.pending)return error('Wait for your partner to approve or reject the draft.');
  if(action.type==='readback:submit'){
    if(!MODES[room.mode].readback||!['frequency','pressure'].includes(stage.id))return error('Read-back is not required here.');
    if(role!==stage.analyst)return forbidden(stage.analyst);
    if(!validTripleString(action.value))return error('Type exactly three digits.');
    const actual=stage.id==='frequency'?puzzle.noise:puzzle.gauges;
    if(action.value===actual.join('')){room.readbackVerified=true;addLedger(room,'Black Vault read-back verified.',now);return update('Read-back verified.');}
    room.readbackVerified=false;spendTime(room,5000,now);
    addLedger(room,'Read-back mismatch: −5 seconds, no strike.',now);
    return update('Read-back mismatch. −5 seconds, no strike.','error');
  }
  if(action.type==='signal:press'){
    if(stage.id!=='signal')return error('Wrong sector.');
    if(!canExecute())return forbidden(stage.executor);
    if(!SYMBOLS.includes(action.symbol))return error('Unknown symbol.');
    if(puzzle.draft.length>=4)return error('Sequence is already complete.');
    puzzle.draft.push(action.symbol);
    addLedger(room,`Operator queued ${action.symbol}.`,now);
    if(puzzle.draft.length===4)return queue('signal',[...puzzle.draft]);
    return update(`Symbol ${puzzle.draft.length} of 4 queued. No correctness feedback yet.`);
  }
  if(action.type==='signal:clear'){
    if(stage.id!=='signal')return error('Wrong sector.');
    if(!canExecute())return forbidden(stage.executor);
    puzzle.draft=[];addLedger(room,'Operator cleared the symbol draft.',now);
    return update('Symbol draft cleared.');
  }
  if(['frequency:adjust','pressure:adjust'].includes(action.type)){
    const which=action.type.split(':')[0];
    if(stage.id!==which)return error('Wrong sector.');
    if(!canExecute())return forbidden(stage.executor);
    if(!Number.isInteger(action.index)||action.index<0||action.index>2||![1,-1].includes(action.delta))return error('Invalid dial adjustment.');
    puzzle.values[action.index]=mod(puzzle.values[action.index]+action.delta);
    return {ok:true,changed:true};
  }
  if(['frequency:submit','pressure:submit'].includes(action.type)){
    const which=action.type.split(':')[0];
    if(stage.id!==which)return error('Wrong sector.');
    if(!canExecute())return forbidden(stage.executor);
    if(MODES[room.mode].readback&&!room.readbackVerified)return error('Analyst must verify the three-digit read-back first.');
    return queue(which,[...puzzle.values]);
  }
  if(action.type==='maze:dryrun'){
    if(stage.id!=='maze')return error('Wrong sector.');
    if(role!=='operator')return forbidden('operator');
    if(typeof action.commands!=='string'||!(/^[FLR]{1,60}$/).test(action.commands))return error('Use 1–60 commands containing only F, L, or R.');
    let [x,y]=puzzle.pos,f=puzzle.facing,issue=null;
    for(let i=0;i<action.commands.length;i++){
      const cmd=action.commands[i];
      if(cmd==='L')f=(f+3)%4;
      else if(cmd==='R')f=(f+1)%4;
      else {
        x+=DIRECTIONS[f][0];y+=DIRECTIONS[f][1];
        if(x<0||x>4||y<0||y>4){issue={kind:'boundary',step:i+1};break;}
        if(puzzle.hazards.some(([hx,hy])=>hx===x&&hy===y)){issue={kind:'hazard',step:i+1};break;}
      }
    }
    spendTime(room,MODES[room.mode].dryRunPenaltyMs,now);
    // Intentionally sender-only. Never place this output in a broadcast snapshot/ledger.
    return {ok:true,changed:MODES[room.mode].dryRunPenaltyMs>0,private:true,dryRun:{safe:!issue,...issue},message:MODES[room.mode].dryRunPenaltyMs?'Dry-run charged 5 seconds.':'Free dry-run complete.'};
  }
  if(action.type==='maze:move'){
    if(stage.id!=='maze')return error('Wrong sector.');
    if(role!=='observer')return forbidden('observer');
    if(!['F','L','R'].includes(action.command))return error('Choose F, L or R.');
    if(action.command==='L')puzzle.facing=(puzzle.facing+3)%4;
    else if(action.command==='R')puzzle.facing=(puzzle.facing+1)%4;
    else {
      const [dx,dy]=DIRECTIONS[puzzle.facing],nx=puzzle.pos[0]+dx,ny=puzzle.pos[1]+dy;
      if(nx<0||nx>4||ny<0||ny>4)return fail('Probe struck the outer barrier');
      if(puzzle.hazards.some(([hx,hy])=>hx===nx&&hy===ny)){
        puzzle.pos=[0,0];puzzle.facing=puzzle.startFacing;puzzle.moves++;
        return fail('Probe hit an unseen hazard. Returned to A1');
      }
      puzzle.pos=[nx,ny];
    }
    puzzle.moves++;
    addLedger(room,`Observer executed ${action.command}.`,now);
    if(same(puzzle.pos,[4,4]))return done('Probe reached the extraction point.');
    return {ok:true,changed:true};
  }
  if(action.type==='final:submit'){
    if(stage.id!=='final')return error('Wrong sector.');
    if(typeof action.code!=='string'||!/^\d{4}$/.test(action.code))return error('Submit exactly four digits.');
    if(puzzle[`${role}Ready`])return error('Your key has already been accepted.');
    const expected=role==='observer'?puzzle.operatorCode:puzzle.observerCode;
    if(action.code!==expected)return fail('Invalid authorization key');
    puzzle[`${role}Ready`]=true;addLedger(room,`${role==='observer'?'Observer':'Operator'} authorization verified.`,now);
    if(puzzle.observerReady&&puzzle.operatorReady)return done('Dual authorization complete.');
    return update('Your key is accepted. Waiting for the other terminal.','success');
  }
  return error('Unknown or unavailable game action.');
}
function getPublicState(room,role,now=Date.now()){
  const stage=STAGES[room.stage],p=room.puzzles[stage.id],cfg=MODES[room.mode];
  let data={};
  switch(stage.id){
    case 'signal':
      data=role==='observer'?{rules:Object.fromEntries(Object.entries(p.rules).map(([k,v])=>[k,[...v]])),draft:[...p.draft]}:
        {lamps:[...p.lamps],symbols:[...SYMBOLS],draft:[...p.draft]};
      if(!cfg.showSignalProgress)delete data.draft;
      break;
    case 'frequency':
      data=role==='observer'?{noise:[...p.noise],values:[...p.values]}:{offsets:[...p.offsets],ops:[...p.ops],values:[...p.values]};
      break;
    case 'pressure':
      data=role==='observer'?{clues:[...p.clues],values:[...p.values]}:{gauges:[...p.gauges],values:[...p.values]};
      break;
    case 'maze':
      data={pos:[...p.pos],moves:p.moves,goal:[4,4],...(role==='operator'?{hazards:p.hazards.map(v=>[...v]),facing:p.facing,startFacing:p.startFacing}: {})};
      break;
    case 'final':{
      const hidden=cfg.hideFinalAfterMs!==null&&room.stageStartedAt!==null&&now-room.stageStartedAt>=cfg.hideFinalAfterMs;
      data=role==='observer'?{partnerFirst:p.operatorCode.slice(0,2),ownLast:hidden?null:p.observerCode.slice(2)}:
        {partnerFirst:p.observerCode.slice(0,2),ownLast:hidden?null:p.operatorCode.slice(2)};
      data.observerReady=p.observerReady;data.operatorReady=p.operatorReady;
      data.memorySecondsLeft=cfg.hideFinalAfterMs===null?null:Math.max(0,Math.ceil((cfg.hideFinalAfterMs-(now-room.stageStartedAt))/1000));
      data.memoryExpiresAt=cfg.hideFinalAfterMs===null?null:room.stageStartedAt+cfg.hideFinalAfterMs;
      break;
    }
  }
  return {code:room.code,role,status:room.status,serverNow:now,mode:room.mode,modeLabel:cfg.label,
    stageIndex:room.stage,stage:{...stage},stages:STAGES.map(s=>({id:s.id,title:s.title})),data,
    pending:room.pending?{by:room.pending.by,draft:[...room.pending.draft],type:room.pending.type,expiresAt:room.pending.expiresAt}:null,
    readbackVerified:room.readbackVerified,lockUntil:room.lockUntil,attempts:room.attempts[room.stage],
    ledger:room.ledger.map(item=>({...item})),timeLeftMs:getRemainingMs(room,now),durationMs:room.durationMs,strikes:room.strikes,pausedAt:room.pausedAt,
    partnerLastActionAt:room.lastRoleAction[role==='observer'?'operator':'observer'],
    players:{observer:{connected:!!room.players.observer?.connected,ready:!!room.players.observer?.ready,joined:!!room.players.observer},
      operator:{connected:!!room.players.operator?.connected,ready:!!room.players.operator?.ready,joined:!!room.players.operator}}};
}
module.exports={STAGES,SYMBOLS,MODES,PENALTY_MS,makeCode,makeToken,createRoom,generatePuzzles,
  getRemainingMs,syncTimeout,bothConnected,bothReady,startMission,pauseMission,resumeMission,restartMission,
  applyAction,getPublicState,pressureClues,pressureSolutions,routeSearch};
