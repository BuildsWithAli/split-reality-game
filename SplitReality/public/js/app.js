'use strict';
(() => {
  const app=document.getElementById('app');
  const toasts=document.getElementById('toasts');
  const modal=document.getElementById('modal-root');
  const KEY='splitreality-session-v2';
  const SYMBOLS={TRIANGLE:'△',CIRCLE:'○',SQUARE:'□',CROSS:'×'};
  const OPS={add:'ADD',subtract:'SUBTRACT','double-add':'DOUBLE THEN ADD'};
  const MODES={recruit:'Recruit · 20 min · easy locks',operative:'Operative · 15 min · standard',black:'Black Vault · 12 min · expert'};
  const QUICK=['Say again?','Confirmed','Hold on','Ready to press','Reading now','Ping'];
  const state={room:null,connected:false,help:false,joinCode:new URLSearchParams(location.search).get('room')||'',mode:'operative',
    message:'Awaiting uplink...',chat:[],chatDraft:'',chatOpen:false,typing:false,dryRun:'',dryRunResult:'',readback:'',finalCode:'',
    timeBase:0,timeSyncedAt:Date.now(),serverOffset:0};
  let ws,sequence=0,reconnectTimer=null,reconnectDelay=600,typingSentAt=0,typingTimer=null;
  const pending=new Map();
  const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const readSession=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{return null}};
  const writeSession=v=>{try{sessionStorage.setItem(KEY,JSON.stringify(v))}catch{}};
  const clearSession=()=>{try{sessionStorage.removeItem(KEY)}catch{}};
  const nowServer=()=>Date.now()+state.serverOffset;
  const getClock=()=>state.room?.status==='playing'&&state.connected?Math.max(0,state.timeBase-(Date.now()-state.timeSyncedAt)):state.timeBase;
  const formatTime=ms=>{const s=Math.ceil(Math.max(0,ms)/1000);return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`};
  const effectiveServerTime=()=>state.room?.status==='paused'?state.room.pausedAt:nowServer();
  const lockRemaining=()=>state.room?.lockUntil?Math.max(0,state.room.lockUntil-effectiveServerTime()):0;
  const locked=()=>lockRemaining()>0;
  const controlsDisabled=()=>!state.connected||state.room?.status!=='playing'||locked()||!!state.room?.pending;
  const isExec=()=>state.room?.stage?.executor===state.room?.role;
  const sendDisabled=()=>controlsDisabled()?'disabled':'';
  function notify(message,kind='info'){
    state.message=message;
    const item=document.createElement('div');item.className=`toast ${kind}`;item.textContent=message;toasts.appendChild(item);
    while(toasts.children.length>4)toasts.firstChild.remove();setTimeout(()=>item.remove(),4200);
    const out=document.querySelector('[data-system-message]');if(out)out.textContent=message;
  }
  function request(event,payload={}){
    if(!ws||ws.readyState!==WebSocket.OPEN)return Promise.resolve({ok:false,error:'Cannot reach the local game server.'});
    return new Promise(resolve=>{
      const id=++sequence;
      const timeout=setTimeout(()=>{pending.delete(id);resolve({ok:false,error:'Server did not respond.'})},6500);
      pending.set(id,r=>{clearTimeout(timeout);resolve(r)});
      ws.send(JSON.stringify({id,event,payload}));
    });
  }
  async function send(event,payload={}){
    const result=await request(event,payload);
    if(!result.ok)notify(result.error||'Command rejected.','error');
    return result;
  }
  function syncClock(ms){state.timeBase=ms;state.timeSyncedAt=Date.now();updateLive()}
  function scheduleReconnect(){if(reconnectTimer)return;reconnectTimer=setTimeout(()=>{reconnectTimer=null;connect()},reconnectDelay);reconnectDelay=Math.min(5000,reconnectDelay*1.7)}
  function connect(){
    const url=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws';
    try{ws=new WebSocket(url)}catch{scheduleReconnect();return}
    ws.addEventListener('open',async()=>{
      state.connected=true;reconnectDelay=600;
      const saved=readSession();
      if(saved?.code&&saved?.token){const r=await request('room:resume',saved);if(!r.ok){clearSession();state.room=null;notify('Saved session no longer exists.','error')}}
      render();
    });
    ws.addEventListener('message',event=>{
      let packet;try{packet=JSON.parse(event.data)}catch{return}
      if(packet.event==='ack'){
        const cb=pending.get(packet.id);if(cb){pending.delete(packet.id);cb(packet.data)}return;
      }
      if(packet.event==='room:state'){
        const prev=state.room;
        state.room=packet.data;state.serverOffset=(packet.data.serverNow??Date.now())-Date.now();
        syncClock(packet.data.timeLeftMs);
        if(prev&&prev.stageIndex!==state.room.stageIndex){state.finalCode='';state.dryRun='';state.dryRunResult='';state.readback='';state.chatOpen=false}
        render();
      }else if(packet.event==='mission:tick'){syncClock(packet.data.timeLeftMs)}
      else if(packet.event==='chat:history'){
        if(packet.data.reset)state.chat=[];
        for(const line of packet.data.messages||[])if(!state.chat.some(x=>x.id===line.id))state.chat.push(line);
        state.chat=state.chat.slice(-100);fillChat();
      }else if(packet.event==='chat:message'){
        if(!state.chat.some(x=>x.id===packet.data.id))state.chat.push(packet.data);
        state.chat=state.chat.slice(-100);fillChat();
        if(!state.chatOpen&&window.innerWidth<800)document.querySelector('[data-chat-unread]')?.classList.add('has-unread');
      }else if(packet.event==='chat:typing'){
        state.typing=true;drawTyping();clearTimeout(typingTimer);
        typingTimer=setTimeout(()=>{state.typing=false;drawTyping()},3000);
      }else if(packet.event==='game:feedback')notify(packet.data.message,packet.data.kind||'info');
      else if(packet.event==='room:closed'){
        clearSession();state.room=null;state.chat=[];notify(packet.data.reason||'Room closed.','error');render();
      }else if(packet.event==='error')notify(packet.data?.message||'Network error.','error');
    });
    ws.addEventListener('close',()=>{
      state.timeBase=getClock();state.connected=false;
      for(const cb of pending.values())cb({ok:false,error:'Connection interrupted. Reconnecting...'});
      pending.clear();render();scheduleReconnect();
    });
    ws.addEventListener('error',()=>{});
  }
  function updateLive(){
    document.querySelectorAll('[data-timer]').forEach(e=>e.textContent=formatTime(getClock()));
    const remaining=lockRemaining(),p=state.room?.pending;
    document.querySelectorAll('[data-lock-seconds]').forEach(e=>e.textContent=remaining?`${Math.ceil(remaining/1000)}s`:'UNLOCKED');
    document.querySelectorAll('[data-confirm-seconds]').forEach(e=>e.textContent=p?`${Math.ceil(Math.max(0,p.expiresAt-effectiveServerTime())/1000)}s`:'—');
    const black=document.querySelector('[data-memory-timer]');
    if(black&&state.room?.data?.memoryExpiresAt)black.textContent=String(Math.ceil(Math.max(0,state.room.data.memoryExpiresAt-effectiveServerTime())/1000));
    if(state.room?.stage?.id==='final'&&state.room.data.memoryExpiresAt&&state.room.status==='playing'&&nowServer()>=state.room.data.memoryExpiresAt){
      document.querySelectorAll('[data-secret-fragment]').forEach(el=>el.textContent='••');
    }
    // Server remains authoritative. This only updates disabled states between snapshots.
    document.querySelectorAll('[data-action]').forEach(el=>el.disabled=el.dataset.action.startsWith('confirm:')?!state.connected||state.room?.status!=='playing':controlsDisabled());
    const form=document.querySelector('[data-control-form]');if(form)form.querySelectorAll('button').forEach(el=>el.disabled=controlsDisabled());
    document.querySelector('[data-lock-banner]')?.classList.toggle('is-hidden',!remaining);
    const idle=document.getElementById('idle-nudge');
    if(idle&&state.room){
      const quiet=state.room.status==='playing'&&nowServer()-state.room.partnerLastActionAt>60000;
      idle.textContent=quiet?'Partner has been quiet for over a minute. Send a Ping in chat.':'';
      idle.classList.toggle('is-hidden',!quiet);
    }
    if(p&&p.expiresAt<=nowServer()+100&&state.room?.status==='playing'){
      // The server ticker clears expired drafts. Do not falsely approve from the client.
    }
  }
  setInterval(updateLive,250);
  function header(){return `<header class="shell-header"><div class="brand"><div class="brand-mark"><span>S</span></div><div><div class="brand-name">SPLITREALITY</div><div class="brand-sub">THE SIGNAL VAULT / V2.0</div></div></div><div class="header-actions"><button class="ghost-link" data-ui="help">? HOW TO PLAY</button><div class="status-box"><span class="status-dot ${state.connected?'':'offline'}"></span>${state.connected?'LOCAL LINK ACTIVE':'RECONNECTING'}</div></div></header>`}
  function footer(){return `<footer class="footer"><span>THE SIGNAL VAULT // V2 COOPERATIVE EDITION</span><span>LOCAL-FIRST · ZERO DEPENDENCIES · NO ACCOUNT</span></footer>`}
  function home(){
    return `<div class="hero-layout"><section class="hero-copy"><div class="core-graphic" aria-hidden="true"></div><div class="eyebrow">COOPERATIVE ESCAPE ROOM / EPISODE 001</div><h1 class="headline">SPLIT<span>REALITY.</span></h1>
      <p class="hero-desc">Two terminals. <span class="hero-strong">One shared fate.</span> Read what your partner cannot see. Control what your partner cannot touch. Trade roles, solve five linked sectors, and outsmart the clock.</p>
      <div class="hero-tags"><span class="tag">◈ 2 PLAYERS</span><span class="tag">⌁ 5 SECTORS</span><span class="tag">✧ IN-GAME CHAT</span><span class="tag">◷ 3 MODES</span><span class="tag">◎ LOCAL NETWORK</span></div></section>
      <section class="home-panel"><div class="card card-hover"><div class="card-body"><span class="eyebrow">TERMINAL 01 / CREATE SESSION</span><h2>Start a mission</h2><p>Choose the level of difficulty. You will start as Observer, but the roles rotate as the mission unfolds.</p>
      <label for="mode-choice" class="field-label">DIFFICULTY</label><select id="mode-choice" class="input select-mode">${Object.entries(MODES).map(([key,label])=>`<option value="${key}" ${state.mode===key?'selected':''}>${label}</option>`).join('')}</select>
      <button class="btn btn-primary btn-block" data-ui="create" ${state.connected?'':'disabled'}>CREATE PRIVATE ROOM ↗</button></div></div>
      <div class="card card-hover"><div class="card-body"><span class="eyebrow">TERMINAL 02 / JOIN SESSION</span><h2>Join a mission</h2><p>Enter the six-character room code shared by your partner.</p><form id="join-form" class="form-row"><input class="input input-code" name="room-code" maxlength="6" autocomplete="off" placeholder="ROOM CODE" aria-label="Room code" value="${escapeHtml(state.joinCode)}" required><button class="btn btn-outline" type="submit" ${state.connected?'':'disabled'}>JOIN ↗</button></form></div></div>
      <div class="fine-print">Same laptop in two tabs, or two devices on the same Wi-Fi/hotspot. No domain or hosting needed.</div></section></div>
      <section class="feature-strip"><div class="feature"><div class="feature-icon">◉</div><div><h3>Rotating asymmetry</h3><p>Different clues, different controls, and both people must think.</p></div></div><div class="feature"><div class="feature-icon">⌁</div><div><h3>Two-key approval</h3><p>Confirm your teammate's draft before the machinery accepts it.</p></div></div><div class="feature"><div class="feature-icon">◇</div><div><h3>Private channels</h3><p>Role-specific secrets plus built-in room chat and quick callouts.</p></div></div></section>`;
  }
  function lobbyPlayer(role){
    const p=state.room.players[role],mine=state.room.role===role;
    return `<div class="card ${mine?'highlight-panel':''}"><div class="lobby-player"><div class="role-illustration">${role==='observer'?'◈':'⌘'}</div><div class="player-role">${role.toUpperCase()} ${mine?'// YOU':''}</div><h3>${role==='observer'?'Observer':'Operator'}</h3><p class="fine-print">${role==='observer'?'Begins with the rulebook, later takes the controls.':'Begins with hardware controls, later reads calibration secrets.'}</p><div class="player-status"><span class="status-indicator ${p.connected?'good':'warn'}"></span><strong>${!p.joined?'Waiting for teammate':!p.connected?'Disconnected':p.ready?'READY':'Connected · Not ready'}</strong></div></div></div>`;
  }
  function lobby(){
    const s=state.room,mine=s.players[s.role],both=s.players.observer.ready&&s.players.operator.ready&&s.players.observer.connected&&s.players.operator.connected;
    return `<div class="content-wrap"><div class="section-heading"><span class="eyebrow">CREW ASSEMBLY / ${s.modeLabel.toUpperCase()}</span><h1>Assemble your crew.</h1><p>Share your room code with exactly one teammate, then both mark ready.</p></div><section class="card"><div class="lobby-hero"><span class="eyebrow">ROOM ACCESS CODE</span><div class="room-code">${escapeHtml(s.code)}</div><p>Share the code — not your entire browser session.</p><div class="room-actions"><button class="btn btn-small btn-outline" data-ui="copy-code">⎘ COPY CODE</button><button class="btn btn-small" data-ui="copy-link">↗ COPY LINK</button></div></div></section>
      <div class="grid-two" style="margin-top:16px">${lobbyPlayer('observer')}${lobbyPlayer('operator')}</div><div class="card" style="margin-top:16px"><div class="card-body"><div class="section-label"><span class="eyebrow">LAUNCH PROTOCOL</span><span class="micro">${s.modeLabel.toUpperCase()}</span></div><div class="ready-actions"><button class="btn ${mine.ready?'btn-outline':'btn-primary'}" data-ui="ready" ${state.connected?'':'disabled'}>${mine.ready?'✓ READY — UNDO':'MARK MY TERMINAL READY'}</button>
      ${s.role==='observer'?`<button class="btn btn-amber" data-ui="start" ${both&&state.connected?'':'disabled'}>▶ START MISSION</button>`:'<span class="ready-label">Observer will launch the mission when you are both ready.</span>'}</div><div class="network-hint">Connect both devices to the same Wi-Fi or hotspot. On a phone, enter your laptop's local IP URL printed in the VS Code terminal. In-game chat works without internet.</div><p><button class="ghost-link" data-ui="leave">← LEAVE ROOM</button></p></div></div></div>`;
  }
  function timeline(){return `<nav class="stage-rail" aria-label="Mission progress">${state.room.stages.map((s,i)=>`<div class="stage-item ${i===state.room.stageIndex?'current':i<state.room.stageIndex?'complete':''}"><div class="idx">${i<state.room.stageIndex?'✓':String(i+1).padStart(2,'0')}</div><div class="name">${escapeHtml(s.title)}</div></div>`).join('')}</nav>`}
  function readbackBox(){
    const s=state.room;
    if(s.mode!=='black'||!['frequency','pressure'].includes(s.stage.id)||s.stage.analyst!==s.role)return '';
    return `<div class="intel-box readback"><div class="eyebrow">BLACK VAULT / READ-BACK CHECK</div><p>Enter the three readings your partner told you. An error costs 5s but no strike.</p>${s.readbackVerified?'<strong class="good-text">✓ Read-back verified</strong>':`<form id="readback-form" class="form-row"><input class="input input-code" name="readback" inputmode="numeric" maxlength="3" pattern="[0-9]{3}" placeholder="000" value="${escapeHtml(state.readback)}" required><button class="btn btn-outline" type="submit">VERIFY</button></form>`}</div>`;
  }
  function pendingBox(){
    const s=state.room,p=s.pending;
    if(!p)return '';
    const draft=p.type==='signal'?p.draft.map(x=>SYMBOLS[x]+' '+x).join(' → '):p.draft.join(' - ');
    const canConfirm=p.by!==s.role;
    return `<section class="pending-panel" role="status"><div class="eyebrow">DUAL-KEY APPROVAL / <span data-confirm-seconds></span> LEFT</div><h3>${canConfirm?'Inspect your teammate\'s draft':'Await your teammate\'s approval'}</h3><div class="pending-draft">${escapeHtml(draft)}</div><p>Drafts expire after 15 seconds without a penalty. Only your partner can confirm.</p>
    ${canConfirm?`<div class="action-row"><button class="btn btn-primary" data-action="confirm:accept">✓ CONFIRM DRAFT</button><button class="btn btn-outline" data-action="confirm:reject">REJECT</button></div>`:'<p class="fine-print">Ask your teammate to compare this draft with their information.</p>'}</section>`;
  }
  function signal(){
    const s=state.room,d=s.data;
    if(s.role==='observer')return `<p class="console-text">The Operator sees three lamps, each ON (1) or OFF (0). Ask for all three in order. Locate their bit pattern in this secret rulebook, then call out the symbols.</p><div class="intel-box"><span class="eyebrow">CLASSIFIED / 8-WAY RULEBOOK</span><div class="rules-grid">${Object.keys(d.rules).sort().map(bits=>`<div class="rule-line"><b>${bits.split('').map(v=>v==='1'?'●':'○').join(' ')} <small>(${bits})</small></b><span>${d.rules[bits].map(x=>SYMBOLS[x]).join(' → ')}</span></div>`).join('')}</div></div><p class="intel-note">◈ Your partner has the lamp pattern, not the rulebook. Compare the finished four-symbol draft before confirming.</p>${pendingBox()}`;
    return `<p class="console-text">Tell the Observer the lamp states from LEFT to RIGHT. Then queue the four symbols they read back. Symbols are not graded until partner confirmation.</p><div class="intel-box"><span class="eyebrow">LOCAL HARDWARE / LAMP STATUS</span><div class="lamp-row">${d.lamps.map((n,i)=>`<div class="lamp ${n?'on':'off'}"><div class="bulb"></div><b>LIGHT ${i+1}</b><span>${n?'ON · 1':'OFF · 0'}</span></div>`).join('')}</div></div>
    <div class="switch-grid v2-switches">${d.symbols.map(sym=>`<button class="switch" data-action="signal:press" data-symbol="${sym}" ${sendDisabled()}><span class="switch-icon">${SYMBOLS[sym]}</span><span>${sym}</span></button>`).join('')}</div><div class="intel-box"><span class="eyebrow">QUEUED INPUTS</span><div class="queued-symbols">${(d.draft||[]).map(sym=>`<span>${SYMBOLS[sym]}</span>`).join('')||'<span class="muted">NO INPUTS YET</span>'}</div><button class="btn btn-small" data-action="signal:clear" ${sendDisabled()}>CLEAR DRAFT</button></div>${pendingBox()}`;
  }
  function meters(values,heading){return `<div class="meter-row">${values.map((v,i)=>`<div class="meter"><small>${heading} ${i+1}</small><strong>${v}</strong></div>`).join('')}</div>`}
  function dialControls(which,values){return `<div class="dials">${values.map((v,i)=>`<div class="dial"><span class="dial-label">${which==='frequency'?'WHEEL':'VALVE'} ${i+1}</span><button class="dial-btn" data-action="${which}:adjust" data-index="${i}" data-delta="1" ${sendDisabled()}>＋</button><span class="dial-number">${v}</span><button class="dial-btn" data-action="${which}:adjust" data-index="${i}" data-delta="-1" ${sendDisabled()}>−</button></div>`).join('')}</div>`}
  function frequency(){
    const s=state.room,d=s.data;
    if(s.role==='observer')return `<p class="console-text">You have the noise readings and the ONLY working dials. Send the three readings to the Operator. They'll use their secret table to calculate targets. Turn your wheels and request approval.</p>
      <div class="intel-box"><span class="eyebrow">NOISE METER / CLASSIFIED READINGS</span>${meters(d.noise,'NOISE')}</div>${dialControls('frequency',d.values)}<button class="btn btn-primary btn-block" data-action="frequency:submit" ${sendDisabled()}>⌁ REQUEST ALIGNMENT</button>${pendingBox()}`;
    return `<p class="console-text">Ask the Observer for noise values N1, N2, N3. Compute each wheel using your secret calibration operation, then tell them the three target digits.</p><div class="intel-box"><span class="eyebrow">CALIBRATION TABLE / OPERATOR ONLY</span><div class="cal-table">${d.ops.map((op,i)=>`<div class="cal-line"><b>WHEEL ${i+1}</b><span>${OPS[op]} ${d.offsets[i]}</span><small>${op==='add'?`(N${i+1} + ${d.offsets[i]}) mod 10`:op==='subtract'?`(N${i+1} − ${d.offsets[i]}) mod 10`:`(2 × N${i+1} + ${d.offsets[i]}) mod 10`}</small></div>`).join('')}</div></div>
    <span class="eyebrow">LIVE MIRROR OF OBSERVER'S DIALS</span>${meters(d.values,'WHEEL')}${readbackBox()}${pendingBox()}`;
  }
  function pressure(){
    const s=state.room,d=s.data;
    if(s.role==='observer')return `<p class="console-text">Ask the Operator for gauge drifts G1, G2, G3. Deduct them from the clues (mod 10), then solve for valves A, B, C. Read targets aloud. The fourth checksum eliminates the false second answer.</p><div class="intel-box"><span class="eyebrow">CLASSIFIED EQUATIONS / ALL MODULO 10</span><div class="pressure-equations"><div>A + B + G1 ≡ <b>${d.clues[0]}</b></div><div>B + C + G2 ≡ <b>${d.clues[1]}</b></div><div>A + C + G3 ≡ <b>${d.clues[2]}</b></div><div>A + B + 3C + G1 ≡ <b>${d.clues[3]}</b></div></div></div>
      <p class="intel-note">Tip: For A = 0–9, compute B and C from the first and third equations, then test the second equation and checksum.</p><span class="eyebrow">LIVE MIRROR OF VALVE SETTINGS</span>${meters(d.values,'VALVE')}${readbackBox()}${pendingBox()}`;
    return `<p class="console-text">These gauges belong to you alone. Give G1, G2, G3 to the Observer. They'll solve the classified equations. Enter the valve settings they calculate, then request confirmation.</p>
      <div class="intel-box"><span class="eyebrow">DRIFT GAUGES / OPERATOR ONLY</span>${meters(d.gauges,'GAUGE')}</div>${dialControls('pressure',d.values)}<button class="btn btn-primary btn-block" data-action="pressure:submit" ${sendDisabled()}>◎ REQUEST STABILIZATION</button>${pendingBox()}`;
  }
  function mazeGrid(){
    const d=state.room.data,hasMap=state.room.role==='operator';let html='<div class="maze-grid" role="grid" aria-label="Corridor from A1 to E5">';
    for(let y=0;y<5;y++)for(let x=0;x<5;x++){
      const pos=d.pos[0]===x&&d.pos[1]===y,goal=x===4&&y===4;
      const hazard=hasMap&&d.hazards.some(([hx,hy])=>hx===x&&hy===y);
      const label=`${'ABCDE'[x]}${y+1}`;
      html+=`<div class="maze-cell ${pos?'player':hazard?'hazard':goal?'goal':''}" role="gridcell" aria-label="${label} ${pos?'Probe':hazard?'Hazard':goal?'Exit':'Unknown'}"><span class="cell-tag">${label}</span><span class="cell-symbol">${pos?'◆':hazard?'×':goal?'⬡':''}</span></div>`;
    }
    return html+'</div>';
  }
  function maze(){
    const s=state.room,d=s.data,pos=`${'ABCDE'[d.pos[0]]}${d.pos[1]+1}`;
    if(s.role==='operator')return `<p class="console-text">You are the Cartographer. Only you see the hazards and the probe's true facing. Plan a safe route, then guide your partner using F (forward), L (left turn), R (right turn).</p>${mazeGrid()}<div class="intel-box"><span class="eyebrow">CLASSIFIED / FACING VECTOR</span><div class="big-direction">${['↑ NORTH','→ EAST','↓ SOUTH','← WEST'][d.facing]}</div><p class="fine-print">Starting facing: ${['NORTH','EAST','SOUTH','WEST'][d.startFacing]}. Position: ${pos}. Exit: E5.</p></div>
      <form id="dryrun-form" class="stack-tight"><label for="dryrun" class="eyebrow">PRIVATE ROUTE SIMULATOR · ${s.mode==='recruit'?'FREE':'−5s PER USE'}</label><input class="input" id="dryrun" name="dryrun" maxlength="60" placeholder="FFRFFLFF" value="${escapeHtml(state.dryRun)}" autocomplete="off" spellcheck="false" required><button class="btn btn-outline" type="submit" ${!state.connected||s.status!=='playing'?'disabled':''}>TEST ROUTE (SENDER ONLY)</button></form>
      ${state.dryRunResult?`<div class="private-result">${escapeHtml(state.dryRunResult)}</div>`:''}<div class="intel-note">The dry-run response is private. You cannot pilot the probe yourself.</div>`;
    return `<p class="console-text">You are the Pilot. Only you can move the probe, but hazards and facing are hidden from you. Ask the Cartographer for start facing and command-by-command navigation.</p>${mazeGrid()}<p class="micro">CURRENT POSITION: ${pos} · STEPS: ${d.moves} · GOAL: E5</p>
      <div class="pilot-controls"><button class="btn" data-action="maze:move" data-command="L" ${sendDisabled()}>↶ TURN LEFT (L)</button><button class="btn btn-primary" data-action="maze:move" data-command="F" ${sendDisabled()}>↑ FORWARD (F)</button><button class="btn" data-action="maze:move" data-command="R" ${sendDisabled()}>↷ TURN RIGHT (R)</button></div><p class="intel-note">You cannot see your facing. A hazard or boundary collision resets your position and triggers a lockout.</p>`;
  }
  function finalStage(){
    const s=state.room,d=s.data,ready=d[`${s.role}Ready`],otherReady=d[s.role==='observer'?'operatorReady':'observerReady'];
    return `<p class="console-text">Both terminals hold incomplete keys. You must enter your partner's entire four-digit code. Their FIRST two digits are shown on your screen; ask them to tell you their LAST two.</p>
    <div class="key-halves"><div class="key-half"><span class="eyebrow">PARTNER'S FIRST HALF</span><strong>${d.partnerFirst}</strong><small>First 2 of the code you must submit</small></div><div class="key-half"><span class="eyebrow">YOUR OWN LAST HALF</span><strong data-secret-fragment>${d.ownLast===null?'••':d.ownLast}</strong><small>${d.ownLast===null?'Memory window elapsed':'Tell this half to your partner'}</small></div></div>
    ${s.mode==='black'?`<div class="intel-note">BLACK VAULT · The second half disappears 25 seconds after entering the sector. ${d.ownLast===null?'Your fragment is now hidden.':`Memorize or share it now. <span data-memory-timer>${d.memorySecondsLeft}</span>s remaining.`}</div>`:''}
    ${ready?`<div class="final-status">✓ YOUR CODE ACCEPTED. ${otherReady?'FINAL OVERRIDE PENDING…':'WAITING FOR PARTNER'}</div>`:
      `<form id="final-form" class="stack-tight" data-control-form><label class="eyebrow" for="final-input">ENTER PARTNER'S COMPLETE FOUR-DIGIT CODE</label><input class="input input-code" id="final-input" name="final-code" type="text" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="0000" value="${escapeHtml(state.finalCode)}" required ${sendDisabled()}><button class="btn btn-primary btn-block" ${sendDisabled()} type="submit">◇ SUBMIT MY AUTHORIZATION</button></form>`}
    <div class="intel-note">VERIFIED TERMINALS: ${Number(d.observerReady)+Number(d.operatorReady)} / 2</div>`;
  }
  function puzzle(){return ({signal,frequency,pressure,maze,final:finalStage}[state.room.stage.id]||(()=>''))()}
  function chatPanel(){
    return `<section class="card side-card chat-card ${state.chatOpen?'chat-open':''}" aria-label="In-game text communication"><div class="chat-top"><span class="side-label">COMMS / LIVE ROOM CHAT <span data-chat-unread>●</span></span><button class="btn btn-small" data-ui="chat-toggle">${state.chatOpen?'CLOSE':'OPEN'} CHAT</button></div><div class="chat-body"><div id="idle-nudge" class="idle-nudge is-hidden"></div><div class="chat-history" id="chat-history" role="log" aria-label="Chat messages" aria-live="polite"></div><div class="typing-status" id="typing-status"></div><div class="quick-callouts">${QUICK.map((text,i)=>`<button class="callout" data-ui="quick" data-quick="${i}" ${state.connected?'':'disabled'}>${escapeHtml(text)}</button>`).join('')}</div><form id="chat-form" class="chat-form"><input id="chat-entry" class="input" name="chat" maxlength="200" autocomplete="off" placeholder="Type a message…" value="${escapeHtml(state.chatDraft)}" ${state.connected?'':'disabled'} required><button class="btn btn-primary" type="submit" ${state.connected?'':'disabled'}>SEND</button></form><small class="fine-print">Maximum 200 characters · 5 messages / 10s</small></div></section>`;
  }
  function ledgerPanel(){return `<section class="card side-card"><div class="card-body"><div class="side-label">SHARED EVENT LEDGER / LAST SIX</div><ol class="event-ledger">${state.room.ledger.length?state.room.ledger.slice().reverse().map(e=>`<li>${escapeHtml(e.message)}</li>`).join(''):'<li>Awaiting mission events…</li>'}</ol></div></section>`}
  function gameSide(){
    const s=state.room;
    return `<aside class="mission-side"><section class="card side-card"><div class="card-body"><div class="side-label">TEAM / BOTH TERMINALS REQUIRED</div>${['observer','operator'].map(role=>`<div class="team-player"><div><div class="team-name">${role==='observer'?'◈ OBSERVER':'⌘ OPERATOR'} ${role===s.role?'(YOU)':''}</div><div class="team-role">${role===s.stage.analyst?'ANALYST':role===s.stage.executor?'EXECUTOR':'DUAL AUTHORIZATION'}</div></div><div class="status-box"><span class="status-indicator ${s.players[role].connected?'good':'warn'}"></span>${s.players[role].connected?'ONLINE':'OFFLINE'}</div></div>`).join('')}</div></section>
      <section class="card side-card"><div class="card-body"><div class="side-label">MISSION TELEMETRY</div><div class="side-stat"><span>ROOM</span><strong>${escapeHtml(s.code)}</strong></div><div class="side-stat"><span>DIFFICULTY</span><strong>${escapeHtml(s.modeLabel)}</strong></div><div class="side-stat"><span>SECTOR</span><strong>${String(s.stageIndex+1).padStart(2,'0')} / 05</strong></div><div class="side-stat"><span>ERROR STRIKES</span><strong>${s.strikes}</strong></div><div class="side-stat"><span>STATUS</span><strong>${s.status.toUpperCase()}</strong></div><div class="system-feed"><span class="eyebrow">LATEST MESSAGE</span><p data-system-message>${escapeHtml(state.message)}</p></div></div></section>${ledgerPanel()}${chatPanel()}</aside>`;
  }
  function mission(){
    const s=state.room,offline=s.status==='paused'||!state.connected,roleLabel=s.stage.analyst===s.role?'ANALYST / INFORMATION':s.stage.executor===s.role?'EXECUTOR / CONTROLS':'BOTH ROLES / SPLIT KEY';
    return `<section class="mission-header"><div class="mission-heading"><div class="eyebrow">${escapeHtml(s.stage.eyebrow)} / ${escapeHtml(s.modeLabel.toUpperCase())}</div><h1>${escapeHtml(s.stage.title)}<span style="color:var(--aqua)">.</span></h1><p>${escapeHtml(s.stage.subtitle)}</p></div><div class="timer-box ${getClock()<180000?'urgent':''}"><span class="timer-label">TIME REMAINING</span><span class="timer-digits" data-timer>${formatTime(getClock())}</span></div></section>${timeline()}
      ${offline?`<div class="paused-banner">⚠ ${state.connected?'Partner disconnected. Mission and lockout clocks are paused until they return.':'Reconnecting to the local server. Keep this page open.'}</div>`:''}
      <div class="lockout-banner ${locked()?'':'is-hidden'}" data-lock-banner>⚠ SECTOR LOCKED · <span data-lock-seconds></span> remaining. The mission timer continues to run. Chat stays available.</div>
      <div class="mission-grid"><section class="card main-console"><div class="card-body"><div class="console-title"><div><div class="eyebrow">${roleLabel}</div><h2>${s.role==='observer'?'Observer terminal':'Operator terminal'}</h2></div><span class="role-pill ${s.role}">${s.role.toUpperCase()}</span></div>${puzzle()}</div></section>${gameSide()}</div><p style="margin-top:22px"><button class="ghost-link" data-ui="leave">← ABORT AND LEAVE ROOM</button></p>`;
  }
  function results(){
    const s=state.room,win=s.status==='won';
    return `<div class="result-layout"><div class="card result-panel"><div class="result-icon ${win?'':'lost'}">${win?'✓':'×'}</div><span class="eyebrow">${win?'ALL FIVE SECTORS RESTORED':'MISSION TERMINATED'}</span><h1>${win?'VAULT SECURED.':'MISSION FAILED.'}</h1><p>${win?'Both terminals cooperated, solved the puzzles and prevented the shutdown.':'The mission timer reached zero. Restart with a fresh, randomly generated vault.'}</p><div class="result-stats"><div class="result-stat"><strong>${win?'05':String(s.stageIndex).padStart(2,'0')}</strong><span>SECTORS CLEARED</span></div><div class="result-stat"><strong>${s.strikes}</strong><span>ERROR STRIKES</span></div><div class="result-stat"><strong>${formatTime(s.timeLeftMs)}</strong><span>TIME REMAINING</span></div></div><div class="result-buttons">${s.role==='observer'?`<button class="btn btn-primary" data-ui="restart" ${state.connected?'':'disabled'}>↻ RESTART MISSION</button>`:'<span class="muted">Waiting for Observer to restart.</span>'}<button class="btn" data-ui="leave">LEAVE ROOM</button></div></div></div>`;
  }
  function renderModal(){
    if(!state.help){modal.innerHTML='';return}
    modal.innerHTML=`<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="help-heading"><button class="modal-close" data-ui="help">×</button><span class="eyebrow">SPLITREALITY V2 / QUICK MANUAL</span><h2 id="help-heading">How to play</h2><ol>
      <li>Player One creates a room, Player Two joins with the six-character code. Both press Ready.</li>
      <li>Each sector gives the Analyst SECRET information and the Executor working controls. These positions rotate.</li>
      <li>Share information through the built-in chat, callouts, or by speaking if you are together.</li>
      <li>In Sectors 1–3, the Executor prepares a draft, and the OTHER player confirms it within 15 seconds.</li>
      <li>Errors cost 12 seconds and trigger escalating lockouts: 10s, 20s, 40s… (5s base in Recruit).</li>
      <li>Sector 4 uses F forward / L turn left / R turn right. Sector 5 requires exchanging missing code halves.</li>
      <li>Disconnecting pauses the mission. The room can be resumed from the same browser tab.</li>
      <li>Works on the same Wi-Fi/hotspot, or two tabs in one computer. Internet deployment is not necessary.</li></ol><button class="btn btn-primary btn-block" data-ui="help">UNDERSTOOD</button></div></div>`;
  }
  function fillChat(){
    const history=document.getElementById('chat-history');if(!history)return;
    const nearBottom=history.scrollHeight-history.clientHeight-history.scrollTop<65;
    history.replaceChildren();
    for(const msg of state.chat){
      const row=document.createElement('div');row.className='chat-entry '+(msg.role===state.room?.role?'mine':'theirs');
      const meta=document.createElement('div');meta.className='chat-meta';meta.textContent=(msg.role==='observer'?'OBSERVER':'OPERATOR')+' · '+new Date(msg.timestamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
      const body=document.createElement('div');body.className='chat-text';body.textContent=msg.text; // Do not interpolate chat into innerHTML.
      row.append(meta,body);history.appendChild(row);
    }
    if(nearBottom)history.scrollTop=history.scrollHeight;
    drawTyping();
  }
  function drawTyping(){const label=document.getElementById('typing-status');if(label)label.textContent=state.typing?'Partner is typing…':''}
  function render(){
    const focused=document.activeElement?.id;
    const caret=focused==='chat-entry'?document.activeElement.selectionStart:null;
    app.innerHTML=header()+(state.room?(state.room.status==='lobby'?lobby():['won','lost'].includes(state.room.status)?results():mission()):home())+footer();
    renderModal();fillChat();updateLive();
    if(focused==='chat-entry'){
      const input=document.getElementById('chat-entry');if(input){input.focus({preventScroll:true});if(caret!==null)input.setSelectionRange(caret,caret)}
    }
  }
  async function share(text){try{await navigator.clipboard.writeText(text);notify('Copied to clipboard.','success')}catch{window.prompt('Copy text:',text)}}
  app.addEventListener('click',async event=>{
    const el=event.target.closest('[data-ui],[data-action]');if(!el||el.disabled)return;
    if(el.dataset.action){
      const action={type:el.dataset.action};
      if(el.dataset.symbol)action.symbol=el.dataset.symbol;
      if(el.dataset.command)action.command=el.dataset.command;
      if(el.dataset.index!==undefined){action.index=Number(el.dataset.index);action.delta=Number(el.dataset.delta)}
      await send('game:action',action);return;
    }
    switch(el.dataset.ui){
      case 'help':state.help=!state.help;renderModal();break;
      case 'create':{
        const r=await send('room:create',{mode:state.mode});
        if(r.ok){writeSession({code:r.code,role:r.role,token:r.token});state.chat=[];}
        break;
      }
      case 'ready':await send('room:ready',{ready:!state.room.players[state.room.role].ready});break;
      case 'start':await send('room:start');break;
      case 'copy-code':await share(state.room.code);break;
      case 'copy-link':await share(`${location.origin}/?room=${state.room.code}`);break;
      case 'restart':state.finalCode='';await send('room:restart');break;
      case 'chat-toggle':state.chatOpen=!state.chatOpen;render();break;
      case 'quick':await send('chat:send',{text:QUICK[Number(el.dataset.quick)]});break;
      case 'leave':
        if(!window.confirm('Leave this mission? This closes the room for both players.'))break;
        clearSession();await send('room:leave');state.room=null;state.chat=[];render();break;
    }
  });
  app.addEventListener('submit',async ev=>{
    const id=ev.target.id;if(!['join-form','chat-form','readback-form','dryrun-form','final-form'].includes(id))return;
    ev.preventDefault();
    if(id==='join-form'){
      const code=ev.target.elements['room-code'].value.trim().toUpperCase();state.joinCode=code;
      if(code.length!==6){notify('Enter a six-character room code.','error');return}
      const r=await send('room:join',{code});if(r.ok){writeSession({code:r.code,role:r.role,token:r.token});state.chat=[];}return;
    }
    if(id==='chat-form'){
      const value=state.chatDraft.trim();if(!value)return;
      const r=await send('chat:send',{text:value});if(r.ok){state.chatDraft='';const input=document.getElementById('chat-entry');if(input)input.value='';}
      return;
    }
    if(id==='readback-form'){await send('game:action',{type:'readback:submit',value:state.readback});return}
    if(id==='dryrun-form'){
      const r=await send('game:action',{type:'maze:dryrun',commands:state.dryRun});
      if(r.ok&&r.dryRun){const x=r.dryRun;state.dryRunResult=x.safe?'SAFE: route contains no hazards or out-of-bounds steps.':`${x.kind==='hazard'?'HAZARD':'BOUNDARY'} AT STEP ${x.step}.`;render();}
      return;
    }
    if(id==='final-form')await send('game:action',{type:'final:submit',code:state.finalCode});
  });
  app.addEventListener('input',ev=>{
    const name=ev.target.name;
    if(name==='room-code'){state.joinCode=ev.target.value.toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,6);ev.target.value=state.joinCode}
    else if(name==='chat'){
      state.chatDraft=ev.target.value;
      if(Date.now()-typingSentAt>=1000&&state.chatDraft){typingSentAt=Date.now();request('chat:typing');}
    }else if(name==='final-code'){state.finalCode=ev.target.value.replace(/\D/g,'').slice(0,4);ev.target.value=state.finalCode}
    else if(name==='readback'){state.readback=ev.target.value.replace(/\D/g,'').slice(0,3);ev.target.value=state.readback}
    else if(name==='dryrun'){state.dryRun=ev.target.value.toUpperCase().replace(/[^FLR]/g,'').slice(0,60);ev.target.value=state.dryRun}
  });
  app.addEventListener('change',ev=>{if(ev.target.id==='mode-choice')state.mode=ev.target.value});
  modal.addEventListener('click',ev=>{if(ev.target.classList.contains('modal-backdrop')||ev.target.closest('[data-ui="help"]')){state.help=false;renderModal()}});
  window.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&state.help){state.help=false;renderModal();return}
    if(ev.target.closest?.('input,textarea,select,[contenteditable="true"]')||state.help||state.room?.status!=='playing'||state.room?.stage?.id!=='maze'||state.room.role!=='observer')return;
    const command={ArrowUp:'F',ArrowLeft:'L',ArrowRight:'R'}[ev.key];
    if(command){ev.preventDefault();send('game:action',{type:'maze:move',command});}
  });
  render();connect();
})();
