'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const e=require('../server/engine');
function newGame(mode='operative',durationMs){
  const r=e.createRoom({code:'ABC234',mode,durationMs});
  r.players.observer={connected:true,ready:true};r.players.operator={connected:true,ready:true};
  assert.equal(e.startMission(r,1_000_000).ok,true);return r;
}
function act(r,role,type,extras={},now=1_000_100){return e.applyAction(r,role,{type,...extras},now)}
function setTriple(r,which,role,target,now){
  for(let i=0;i<3;i++)for(let x=0;x<target[i];x++){
    const result=act(r,role,which+':adjust',{index:i,delta:1},now);
    assert.equal(result.ok,true,JSON.stringify(result));
  }
}
function solveAll(r,now=1_000_100){
  const p=r.puzzles;
  const signalSeq=p.signal.rules[p.signal.lamps.join('')];
  for(const symbol of signalSeq)assert.equal(act(r,'operator','signal:press',{symbol},now).ok,true);
  assert.equal(r.stage,0,'Signal may not finish without other player');
  assert.equal(act(r,'observer','confirm:accept',{},now).ok,true);assert.equal(r.stage,1);
  if(r.mode==='black')assert.equal(act(r,'operator','readback:submit',{value:p.frequency.noise.join('')},now).ok,true);
  setTriple(r,'frequency','observer',p.frequency.target,now);
  assert.equal(act(r,'observer','frequency:submit',{},now).ok,true);
  assert.equal(act(r,'operator','confirm:accept',{},now).ok,true);assert.equal(r.stage,2);
  if(r.mode==='black')assert.equal(act(r,'observer','readback:submit',{value:p.pressure.gauges.join('')},now).ok,true);
  setTriple(r,'pressure','operator',p.pressure.target,now);
  assert.equal(act(r,'operator','pressure:submit',{},now).ok,true);
  assert.equal(act(r,'observer','confirm:accept',{},now).ok,true);assert.equal(r.stage,3);
  const route=e.routeSearch(p.maze.hazards,p.maze.startFacing);
  assert.ok(route&&route.length>=8&&route.length<=24);
  for(const command of route)assert.equal(act(r,'observer','maze:move',{command},now).ok,true);
  assert.equal(r.stage,4);
  assert.equal(act(r,'observer','final:submit',{code:p.final.operatorCode},now).ok,true);
  assert.equal(r.status,'playing');
  assert.equal(act(r,'operator','final:submit',{code:p.final.observerCode},now).ok,true);
  assert.equal(r.status,'won');
}

test('Full five-sector cooperative win (all three modes)',()=>{
  for(const mode of Object.keys(e.MODES)){const r=newGame(mode);solveAll(r);assert.equal(r.strikes,0);}
});
test('Random generators are solvable and pressure has a unique answer',()=>{
  for(let i=0;i<200;i++){
    const p=e.generatePuzzles();
    assert.deepEqual(e.pressureSolutions(p.pressure.clues,p.pressure.gauges),[p.pressure.target]);
    const path=e.routeSearch(p.maze.hazards,p.maze.startFacing);
    assert.ok(path&&path.length>=8&&path.length<=24);
    assert.equal(p.maze.hazards.length,8);
  }
});
test('Snapshot secrets only go to their owner, including final split key',()=>{
  const r=newGame(),a='observer',b='operator';
  let oa=e.getPublicState(r,a,1_000_100),ob=e.getPublicState(r,b,1_000_100);
  assert.ok(oa.data.rules&&!oa.data.lamps);assert.ok(ob.data.lamps&&!ob.data.rules);
  r.stage=1;oa=e.getPublicState(r,a);ob=e.getPublicState(r,b);
  assert.ok(oa.data.noise&&!oa.data.offsets);assert.ok(ob.data.offsets&&!ob.data.noise);
  assert.ok(!('target' in oa.data)&&!('target' in ob.data));
  r.stage=2;oa=e.getPublicState(r,a);ob=e.getPublicState(r,b);
  assert.ok(oa.data.clues&&!oa.data.gauges);assert.ok(ob.data.gauges&&!ob.data.clues);
  r.stage=3;oa=e.getPublicState(r,a);ob=e.getPublicState(r,b);
  assert.ok(!oa.data.hazards&&ob.data.hazards);assert.ok(!oa.data.facing&&Number.isInteger(ob.data.facing));
  r.stage=4;r.stageStartedAt=1_000_000;
  oa=e.getPublicState(r,a,1_000_100);ob=e.getPublicState(r,b,1_000_100);
  assert.equal(oa.data.partnerFirst,r.puzzles.final.operatorCode.slice(0,2));
  assert.equal(oa.data.ownLast,r.puzzles.final.observerCode.slice(2));
  assert.equal(ob.data.partnerFirst,r.puzzles.final.observerCode.slice(0,2));
  assert.equal(ob.data.ownLast,r.puzzles.final.operatorCode.slice(2));
  for(const state of [oa,ob])assert.equal(JSON.stringify(state).includes('observerCode'),false);
});
test('No progress-oracle for Signal; need partner to confirm and cannot self-confirm',()=>{
  const r=newGame();const answer=r.puzzles.signal.rules[r.puzzles.signal.lamps.join('')];
  for(const symbol of answer)assert.equal(act(r,'operator','signal:press',{symbol}).ok,true);
  assert.equal(r.stage,0);assert.equal(act(r,'operator','confirm:accept').ok,false);
  assert.deepEqual(r.pending.draft,answer);
  assert.equal(act(r,'observer','confirm:accept').ok,true);assert.equal(r.stage,1);
});
test('Confirmation expires after 15 seconds; rejecting costs no time',()=>{
  const r=newGame();const answer=r.puzzles.signal.rules[r.puzzles.signal.lamps.join('')];
  for(const symbol of answer)act(r,'operator','signal:press',{symbol},1_000_100);
  assert.equal(act(r,'observer','confirm:accept',{},1_015_101).ok,false);
  assert.equal(r.pending,null);assert.equal(r.strikes,0);
  act(r,'operator','signal:clear',{},1_015_102);
  for(const symbol of answer)act(r,'operator','signal:press',{symbol},1_015_102);
  assert.equal(act(r,'observer','confirm:reject',{},1_015_102).ok,true);assert.equal(r.strikes,0);
});
test('Wrong answer: 12-second penalty and doubling lockout; Recruit has 5s base',()=>{
  for(const mode of ['recruit','operative']){
    const r=newGame(mode),now=1_000_100,wrong=['TRIANGLE','TRIANGLE','TRIANGLE','TRIANGLE'];
    // If the correct sequence accidentally contains repeated triangles, generator is broken.
    assert.notDeepEqual(r.puzzles.signal.rules[r.puzzles.signal.lamps.join('')],wrong);
    for(const symbol of wrong)act(r,'operator','signal:press',{symbol},now);
    assert.equal(act(r,'observer','confirm:accept',{},now).ok,true);
    assert.equal(r.strikes,1);assert.equal(r.lockUntil,now+e.MODES[mode].lockBaseMs);
    assert.equal(e.getRemainingMs(r,now),r.durationMs-12_100);
    assert.equal(act(r,'operator','signal:clear',{},now+100).ok,false);
    const later=r.lockUntil+1;act(r,'operator','signal:clear',{},later);
    for(const symbol of wrong)act(r,'operator','signal:press',{symbol},later);
    act(r,'observer','confirm:accept',{},later);
    assert.equal(r.strikes,2);assert.equal(r.lockUntil,later+2*e.MODES[mode].lockBaseMs);
  }
});
test('Maze pilot cannot see hazard/facing, map owner cannot pilot; dry-run stays private during lockout',()=>{
  const r=newGame();r.stage=3;const p=r.puzzles.maze;
  assert.equal(act(r,'operator','maze:move',{command:'F'}).ok,false);
  assert.equal(act(r,'observer','maze:dryrun',{commands:'F'}).ok,false);
  const r1=act(r,'operator','maze:dryrun',{commands:'RFF'});
  assert.equal(r1.ok,true);assert.equal(r1.private,true);assert.equal(typeof r1.dryRun.safe,'boolean');
  r.lockUntil=1_000_500;
  assert.equal(act(r,'operator','maze:dryrun',{commands:'FL'},1_000_120).ok,true);
  assert.equal(act(r,'observer','maze:move',{command:'L'},1_000_120).ok,false);
  assert.ok(!e.getPublicState(r,'observer').data.hazards);
});
test('Disconnect freezes shared clock, pending confirmation and lockout durations',()=>{
  const r=newGame(),initial=1_000_500;
  r.lockUntil=initial+5000;r.pending={type:'signal',by:'operator',draft:[],expiresAt:initial+10000,stage:0};
  e.pauseMission(r,initial);assert.equal(r.status,'paused');
  r.players.operator.connected=false;
  r.players.operator.connected=true;
  e.resumeMission(r,initial+25000);
  assert.equal(r.lockUntil,initial+30000);
  assert.equal(r.pending.expiresAt,initial+35000);
  assert.equal(e.getRemainingMs(r,initial+25000),r.durationMs-500);
});
test('Black Vault readback costs 5 seconds without strike, hides final fragments after 25s',()=>{
  const r=newGame('black');r.stage=1;
  assert.equal(act(r,'observer','frequency:submit').ok,false);
  const bad=String((Number(r.puzzles.frequency.noise.join(''))+1)%1000).padStart(3,'0');
  const result=act(r,'operator','readback:submit',{value:bad},1_000_100);
  assert.equal(result.ok,true);assert.equal(r.strikes,0);assert.equal(e.getRemainingMs(r,1_000_100),r.durationMs-5100);
  act(r,'operator','readback:submit',{value:r.puzzles.frequency.noise.join('')},1_000_100);
  assert.equal(r.readbackVerified,true);
  r.stage=4;r.stageStartedAt=1_000_100;
  assert.ok(e.getPublicState(r,'observer',1_025_099).data.ownLast);
  assert.equal(e.getPublicState(r,'observer',1_025_100).data.ownLast,null);
});
test('Restart resets attempts, secrets, pending drafts, chat and readiness',()=>{
  const r=newGame();r.status='lost';r.lockUntil=1234;r.pending={type:'x'};r.chat.push({text:'secret'});
  e.restartMission(r);assert.equal(r.status,'lobby');assert.equal(r.lockUntil,null);assert.equal(r.pending,null);
  assert.equal(r.chat.length,0);assert.equal(r.players.observer.ready,false);assert.equal(r.strikes,0);
});
