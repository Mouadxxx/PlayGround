(() => {
  'use strict';
  const canvas = document.querySelector('#court');
  const ctx = canvas.getContext('2d');
  const ui = {
    you: document.querySelector('#player-score'), cpu: document.querySelector('#cpu-score'),
    possession: document.querySelector('#possession-label'), streak: document.querySelector('#streak-pill'),
    streakCount: document.querySelector('#streak-count'), toast: document.querySelector('#toast'),
    meter: document.querySelector('#shot-meter'), meterFill: document.querySelector('#meter-fill'),
    hint: document.querySelector('#action-hint'), result: document.querySelector('#result-screen'),
    resultTitle: document.querySelector('#result-title'), resultCopy: document.querySelector('#result-copy'),
    sound: document.querySelector('#sound-button')
  };
  const state = {
    w: 0, h: 0, dpr: 1, time: 0, last: 0, score: [0,0], ballOwner: 0,
    player: {x:-.08,z:.69,vx:0,vz:0}, cpu: {x:.45,z:.51,vx:0,vz:0},
    ball: {flight:null, bounce:0}, streak:0, onFire:false, possessionTime:0,
    gameOver:false, sound:true, audio:null, toastTimer:0, shotCooldown:0,
    pointer:null, aiCooldown:3, stealCooldown:0, particles:[], lastShot:0
  };
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const rand=(a,b)=>a+Math.random()*(b-a);
  const stable=(n)=>{const v=Math.sin(n*127.1+311.7)*43758.5453123;return v-Math.floor(v)};
  function resize(){
    const r=canvas.getBoundingClientRect(); state.w=r.width; state.h=r.height;
    state.dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(r.width*state.dpr); canvas.height=Math.round(r.height*state.dpr);
    ctx.setTransform(state.dpr,0,0,state.dpr,0,0);
  }
  window.addEventListener('resize',resize); resize();
  function proj(x,z){
    const w=state.w,h=state.h, zz=clamp(z,0,1);
    return {x:w*.5+x*w*(.205+.255*zz), y:h*(.385+.54*Math.pow(zz,1.05)), s:.52+.55*zz};
  }
  function pathPoly(points,fill,stroke,line=1){
    ctx.beginPath(); points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()} if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}
  }
  function line(a,b,color,width=1){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
  function roundedRect(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
  function drawSky(){
    const w=state.w,h=state.h;
    const sky=ctx.createLinearGradient(0,0,0,h*.59);sky.addColorStop(0,'#392746');sky.addColorStop(.37,'#bd5c55');sky.addColorStop(.72,'#f49a62');sky.addColorStop(1,'#ffc17a');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    const sx=w*.76,sy=h*.235,rad=Math.min(w,h)*.105;
    const glow=ctx.createRadialGradient(sx,sy,rad*.15,sx,sy,rad*2.5);glow.addColorStop(0,'#ffe3a6a8');glow.addColorStop(.32,'#ffbb7c45');glow.addColorStop(1,'#ffad6c00');ctx.fillStyle=glow;ctx.fillRect(sx-rad*2.5,sy-rad*2.5,rad*5,rad*5);
    ctx.fillStyle='#ffd89a';ctx.beginPath();ctx.arc(sx,sy,rad,0,Math.PI*2);ctx.fill();
    // Soft cloud bands
    ctx.fillStyle='#f9c29425';for(let i=0;i<4;i++){let y=h*(.16+i*.055);ctx.beginPath();ctx.ellipse(w*(.17+i*.21),y,w*.13,h*.009,0,0,Math.PI*2);ctx.fill()}
    // Distant skyline silhouettes
    const base=h*.405;let x=0,building=0;
    while(x<w){const bw=18+stable(building+1)*28,bh=22+stable(building+20)*52;ctx.fillStyle=building%2?'#493049':'#59374a';ctx.fillRect(x,base-bh,bw,bh);ctx.fillStyle='#ffd38c55';for(let wy=base-bh+8;wy<base-5;wy+=11)for(let wx=x+5;wx<x+bw-4;wx+=10)if(stable(building*31+wx+wy)>.45)ctx.fillRect(wx,wy,3,4);x+=bw+3+stable(building+40)*6;building++}
    // Rooftop crowd silhouettes
    const crowdY=h*.432;for(let i=0;i<Math.ceil(w/8);i++){const x=i*8+(stable(i+101)-.5)*4,head=2.5+stable(i+208)*2.1;ctx.fillStyle=i%3===0?'#39253b':'#462a3d';ctx.beginPath();ctx.arc(x,crowdY-4-stable(i+47)*6,head,0,Math.PI*2);ctx.fill();ctx.fillRect(x-head,crowdY-1-stable(i+37)*3,head*2,8+stable(i+378)*9)}
    // String bulbs
    ctx.strokeStyle='#ffe3af55';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,h*.345);ctx.quadraticCurveTo(w*.5,h*.39,w,h*.33);ctx.stroke();for(let i=0;i<12;i++){const x=i*w/11,y=h*(.347+.035*Math.sin(i/11*Math.PI));ctx.fillStyle='#ffe2a6';ctx.shadowColor='#ffcf88';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(x,y,1.6,0,Math.PI*2);ctx.fill()}ctx.shadowBlur=0;
  }
  function drawCourt(){
    const w=state.w,h=state.h;
    // Chain-link boundary and court surface
    const a=proj(-1,0),b=proj(1,0),c=proj(1,1),d=proj(-1,1);
    pathPoly([a,b,c,d],'#b8654e');
    const wood=ctx.createLinearGradient(0,h*.42,0,h);wood.addColorStop(0,'#bd7658');wood.addColorStop(.5,'#d58a5c');wood.addColorStop(1,'#b86b51');pathPoly([a,b,c,d],wood);
    // Painted key and baseline geometry
    const key=[proj(-.34,0),proj(.34,0),proj(.34,.42),proj(-.34,.42)];pathPoly(key,'#bd6655a0','#ffe0b470',1.2);
    for(let i=0;i<=12;i++){const z=i/12;line(proj(-1,z),proj(1,z),i%2?'#633d4933':'#70424a24',1)}
    for(let x=-1;x<=1.001;x+=.2)line(proj(x,0),proj(x,1),'#68424b23',1);
    // Perimeter, center and lane markings
    const white='#ffe1c5b5';line(proj(-1,0),proj(1,0),white,1.7);line(proj(-1,1),proj(1,1),white,1.7);line(proj(-1,0),proj(-1,1),white,1.5);line(proj(1,0),proj(1,1),white,1.5);
    line(proj(-.34,0),proj(-.34,.42),white,1.3);line(proj(.34,0),proj(.34,.42),white,1.3);line(proj(-.34,.42),proj(.34,.42),white,1.3);
    // Free-throw circle and half court arcs
    function courtArc(cx,cz,rx,rz,start,end,color,width){ctx.beginPath();for(let i=0;i<=50;i++){const t=start+(end-start)*i/50,p=proj(cx+Math.cos(t)*rx,cz+Math.sin(t)*rz);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
    courtArc(0,.42,.34,.19,0,Math.PI*2,white,1.2);courtArc(0,-.12,.92,.88,.12,Math.PI-.12,white,1.5);courtArc(0,-.12,1.14,1.08,.10,Math.PI-.10,'#ffe1c57d',1);
    // Scuffed paint texture
    for(let i=0;i<34;i++){const z=.1+stable(i+505)*.88,x=-.9+stable(i+707)*1.8,p=proj(x,z);ctx.fillStyle='#f9c29412';ctx.beginPath();ctx.ellipse(p.x,p.y,2+stable(i+1001)*6,1,(stable(i+200)*.6)-.3,0,Math.PI*2);ctx.fill()}
    // Far hoop support + transparent backboard
    const hp=proj(.48,.13), scale=hp.s;
    ctx.save();ctx.translate(hp.x,hp.y);
    ctx.strokeStyle='#292536';ctx.lineWidth=5*scale;ctx.beginPath();ctx.moveTo(8*scale,5*scale);ctx.lineTo(18*scale,-63*scale);ctx.lineTo(35*scale,-68*scale);ctx.stroke();
    ctx.fillStyle='#f6eee4d8';ctx.strokeStyle='#fff4e3';ctx.lineWidth=1.8*scale;ctx.beginPath();ctx.roundRect(18*scale,-94*scale,50*scale,35*scale,2*scale);ctx.fill();ctx.stroke();
    ctx.strokeStyle='#e48a59';ctx.lineWidth=1.4*scale;ctx.strokeRect(32*scale,-84*scale,20*scale,14*scale);
    // Rim and net
    ctx.strokeStyle='#ed713e';ctx.lineWidth=3.2*scale;ctx.beginPath();ctx.ellipse(46*scale,-57*scale,17*scale,5.2*scale,0,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#fff1d9c9';ctx.lineWidth=.75*scale;for(let i=0;i<=6;i++){const xx=(30+i*5.3)*scale;ctx.beginPath();ctx.moveTo(xx,-56*scale);ctx.lineTo((33+i*3.9)*scale,-39*scale);ctx.stroke()}ctx.beginPath();ctx.moveTo(32*scale,-47*scale);ctx.lineTo(58*scale,-47*scale);ctx.stroke();ctx.restore();
    // Fence mesh across the horizon
    ctx.strokeStyle='#ffe0bc52';ctx.lineWidth=.65;for(let i=0;i<w/13;i++){const x=i*13;ctx.beginPath();ctx.moveTo(x,h*.382);ctx.lineTo(x,h*.48);ctx.stroke()}for(let y=h*.39;y<h*.48;y+=9){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
    ctx.strokeStyle='#372938';ctx.lineWidth=3;for(const x of [w*.03,w*.36,w*.68,w*.96]){ctx.beginPath();ctx.moveTo(x,h*.355);ctx.lineTo(x,h*.49);ctx.stroke()}
  }
  function drawPlayer(person,kind){
    const p=proj(person.x,person.z), t=state.time, moving=Math.abs(person.vx)+Math.abs(person.vz)>.015;
    const s=p.s, phase=t*(moving?13:4)+(kind==='you'?0:1.6), bounce=moving?Math.abs(Math.sin(phase))*.035:Math.sin(phase)*.008;
    const cx=p.x, ground=p.y, bodyH=37*s, rw=11*s, jersey=kind==='you'?'#39d5bf':'#edb46b', dark=kind==='you'?'#193e49':'#542d43', skin=kind==='you'?'#9a5d48':'#6e403c';
    // Shadow
    ctx.fillStyle='#271b3470';ctx.beginPath();ctx.ellipse(cx,ground+2*s,19*s,6*s,0,0,Math.PI*2);ctx.fill();
    const legSwing=moving?Math.sin(phase)*5*s:0, torsoY=ground-bodyH*(.65+bounce), headY=ground-bodyH*(1.12+bounce);
    // Legs, shoes
    ctx.strokeStyle=skin;ctx.lineWidth=5*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(cx-4*s,ground-13*s);ctx.lineTo(cx-6*s+legSwing,ground-2*s);ctx.moveTo(cx+4*s,ground-13*s);ctx.lineTo(cx+6*s-legSwing,ground-2*s);ctx.stroke();
    ctx.strokeStyle=dark;ctx.lineWidth=4*s;ctx.beginPath();ctx.moveTo(cx-6*s+legSwing,ground-2*s);ctx.lineTo(cx-11*s+legSwing,ground-1*s);ctx.moveTo(cx+6*s-legSwing,ground-2*s);ctx.lineTo(cx+11*s-legSwing,ground-1*s);ctx.stroke();
    // Arms swinging or guarding
    const armLift=kind==='cpu'&&state.ballOwner===0?Math.sin(t*2)*5*s:0;
    ctx.strokeStyle=skin;ctx.lineWidth=5*s;ctx.beginPath();ctx.moveTo(cx-rw*.75,torsoY+4*s);ctx.lineTo(cx-17*s,torsoY+13*s+armLift);ctx.moveTo(cx+rw*.75,torsoY+4*s);ctx.lineTo(cx+16*s,torsoY+11*s-armLift);ctx.stroke();
    // Jersey torso
    ctx.fillStyle=jersey;ctx.beginPath();ctx.moveTo(cx-rw*.7,torsoY);ctx.lineTo(cx-rw,torsoY+17*s);ctx.lineTo(cx+rw,torsoY+17*s);ctx.lineTo(cx+rw*.7,torsoY);ctx.closePath();ctx.fill();
    ctx.fillStyle=dark;ctx.fillRect(cx-rw,torsoY+16*s,rw*2,6*s);
    // Jersey detail and number
    ctx.fillStyle='#fff4d6';ctx.font=`800 ${9*s}px Barlow Condensed`;ctx.textAlign='center';ctx.fillText(kind==='you'?'07':'11',cx,torsoY+14*s);
    // Neck, head, headband / hair
    ctx.fillStyle=skin;ctx.fillRect(cx-3*s,headY+7*s,6*s,6*s);ctx.beginPath();ctx.ellipse(cx,headY+4*s,7.5*s,9*s,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=kind==='you'?'#282130':'#271d2b';ctx.beginPath();ctx.ellipse(cx,headY,7.7*s,4.6*s,0,Math.PI,Math.PI*2);ctx.fill();
    if(kind==='you'){ctx.fillStyle='#ffcf75';ctx.fillRect(cx-7*s,headY+2*s,14*s,2.4*s)}
  }
  function drawBall(x,y,r,rotation=0){
    ctx.save();ctx.translate(x,y);ctx.rotate(rotation);
    const g=ctx.createRadialGradient(-r*.32,-r*.38,r*.08,0,0,r);g.addColorStop(0,'#ffbb64');g.addColorStop(.55,'#e8772e');g.addColorStop(1,'#a94028');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#542b2b';ctx.lineWidth=Math.max(1,r*.095);ctx.beginPath();ctx.arc(0,0,r*.78,-Math.PI/2,Math.PI/2);ctx.moveTo(-r*.78,0);ctx.quadraticCurveTo(0,-r*.24,r*.78,0);ctx.moveTo(-r*.78,0);ctx.quadraticCurveTo(0,r*.24,r*.78,0);ctx.stroke();ctx.restore();
  }
  function drawBallAndEffects(){
    const b=state.ball;
    if(b.flight){const f=b.flight,t=clamp(f.t/f.duration,0,1),x=lerp(f.from.x,f.to.x,t),base=lerp(f.from.y,f.to.y,t),y=base-Math.sin(t*Math.PI)*f.arc;
      // Tiny motion trail
      for(let i=3;i>0;i--){const tt=clamp(t-i*.035,0,1),tx=lerp(f.from.x,f.to.x,tt),ty=lerp(f.from.y,f.to.y,tt)-Math.sin(tt*Math.PI)*f.arc;ctx.globalAlpha=.09*(4-i);drawBall(tx,ty,Math.max(2,5-i),t*7);ctx.globalAlpha=1}
      drawBall(x,y,Math.max(6,10*(.7+.3*t)),t*7);
    }else{
      const who=state.ballOwner===0?state.player:state.cpu,p=proj(who.x,who.z),phase=state.time*11;
      const bouncing=Math.abs(Math.sin(phase)),x=p.x+(state.ballOwner===0?12:-12)*p.s,y=p.y-8*p.s-bouncing*13*p.s;
      drawBall(x,y,7.4*p.s,phase*.24);
    }
    // Celebration / shot particles
    state.particles=state.particles.filter(q=>q.life>0);
    for(const q of state.particles){q.x+=q.vx;q.y+=q.vy;q.vy+=.08;q.life-=.016;ctx.globalAlpha=clamp(q.life,0,1);ctx.fillStyle=q.color;ctx.fillRect(q.x,q.y,q.size,q.size)}ctx.globalAlpha=1;
  }
  function drawAmbient(){
    const w=state.w,h=state.h;
    // Court-side spotlights
    for(const x of [w*.035,w*.965]){const g=ctx.createRadialGradient(x,h*.28,1,x,h*.28,h*.27);g.addColorStop(0,'#ffe6bb2c');g.addColorStop(1,'#ffe6bb00');ctx.fillStyle=g;ctx.fillRect(x-h*.27,h*.12,h*.54,h*.4)}
    // Soft player's possession marker
    const p=proj(state.ballOwner===0?state.player.x:state.cpu.x,state.ballOwner===0?state.player.z:state.cpu.z);
    ctx.strokeStyle='#ffe3af99';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(p.x,p.y+5*p.s,18*p.s,5*p.s,0,0,Math.PI*2);ctx.stroke();
  }
  function render(){
    if(!state.w||!state.h)return;
    ctx.clearRect(0,0,state.w,state.h);drawSky();drawCourt();drawAmbient();
    const order=[['you',state.player],['cpu',state.cpu]].sort((a,b)=>a[1].z-b[1].z);
    order.forEach(([kind,person])=>drawPlayer(person,kind));drawBallAndEffects();
  }
  function playTone(freq,dur,type='sine',vol=.035){
    if(!state.sound)return;
    try{const A=state.audio||(state.audio=new(window.AudioContext||window.webkitAudioContext)());if(A.state==='suspended')A.resume();const o=A.createOscillator(),g=A.createGain();o.type=type;o.frequency.setValueAtTime(freq,A.currentTime);g.gain.setValueAtTime(vol,A.currentTime);g.gain.exponentialRampToValueAtTime(.001,A.currentTime+dur);o.connect(g);g.connect(A.destination);o.start();o.stop(A.currentTime+dur)}catch(e){}
  }
  function crowd(){if(state.sound){playTone(165,.38,'triangle',.018);setTimeout(()=>playTone(220,.45,'triangle',.012),80)}}
  function showToast(text,fire=false){ui.toast.textContent=text;ui.toast.classList.add('show');ui.toast.style.color=fire?'#ffd46c':'';state.toastTimer=1.35}
  function updateUI(){
    ui.you.textContent=String(state.score[0]).padStart(2,'0');ui.cpu.textContent=String(state.score[1]).padStart(2,'0');
    ui.possession.textContent=state.ballOwner===0?'YOUR BALL':'DEFEND';
    ui.hint.textContent=state.ballOwner===0?'SWIPE UP TO SHOOT':'TAP TO STEAL';
    ui.streak.classList.toggle('active',state.streak>=3&&state.ballOwner===0);ui.streakCount.textContent=String(state.streak);
  }
  function pointFromScreen(x,y){const w=state.w,h=state.h;return {x:clamp((x-w*.5)/(w*.46),-1,1),z:clamp((y/h-.385)/.54,0,1)}}
  function screenFor(person){const p=proj(person.x,person.z);return {x:p.x,y:p.y-27*p.s}}
  function attemptShot(power=.72){
    if(state.gameOver||state.ballOwner!==0||state.ball.flight||state.shotCooldown>0)return;
    state.shotCooldown=.7;state.lastShot=state.time;
    const start=screenFor(state.player),hoop=proj(.48,.13),rim={x:hoop.x+46*hoop.s,y:hoop.y-56*hoop.s};
    const dx=state.player.x-.48,dz=state.player.z-.13,dist=Math.hypot(dx*1.0,dz*.96);
    const longShot=dist>.69,defender=Math.hypot((state.cpu.x-state.player.x)*.8,state.cpu.z-state.player.z);
    const pressure=clamp((.46-defender)*.7,0,.32);
    const onFire=state.streak>=3;
    // A satisfying skill window: fast, deliberate swipes improve the green release.
    const release=clamp(1-Math.abs(power-.72)*.75,0,1);
    const quality=clamp(.77-(dist-.45)*.44-pressure+release*.13+(onFire?.1:0),.22,.94);
    const made=Math.random()<quality;
    const swish=made&&(Math.random()<(.38+quality*.4+(onFire?.13:0)));
    const points=(longShot?3:2)+(swish?1:0);
    state.ball.flight={from:start,to:rim,t:0,duration:longShot?1.02:.87,arc:state.h*.23,scorer:0,made,swish,points,longShot};
    state.ballOwner=-1;state.possessionTime=0;updateUI();
    playTone(390,.08,'sine',.018);
    showToast(onFire?'HEAT CHECK!':longShot?'FROM DEEP':'UP...');
  }
  function cpuShot(){
    if(state.ballOwner!==1||state.gameOver||state.ball.flight)return;
    const start=screenFor(state.cpu),hoop=proj(.48,.13),rim={x:hoop.x+46*hoop.s,y:hoop.y-56*hoop.s};
    const dist=Math.hypot((state.cpu.x-.48),(state.cpu.z-.13));const longShot=dist>.68;
    const chance=clamp(.5+(Math.random()*.2)-Math.max(0,dist-.45)*.24,.32,.72),made=Math.random()<chance,swish=made&&Math.random()<.25;
    state.ball.flight={from:start,to:rim,t:0,duration:.92,arc:state.h*.2,scorer:1,made,swish,points:(longShot?3:2)+(swish?1:0),longShot};state.ballOwner=-1;state.possessionTime=0;
    showToast('THEY LET IT FLY');playTone(320,.1,'triangle',.018);
  }
  function resolveShot(f){
    state.ball.flight=null;
    if(f.made){state.score[f.scorer]+=f.points;state.ball.bounce=0;
      if(f.scorer===0){state.streak++;showToast(f.swish?'PURE. SWISH!':f.longShot?'BANG! FROM DEEP':state.streak>=2?'COUNT IT!':'BUCKET!',state.streak>=2);playTone(f.swish?880:640,.2,'sine',.045);crowd();
        if(f.swish){playTone(1450,.12,'triangle',.025);setTimeout(()=>playTone(1850,.17,'triangle',.018),65)}}
      else{state.streak=0;showToast(f.swish?'CLEAN.':'THEY SCORE');playTone(490,.18,'triangle',.035);crowd()}
      if(state.score[f.scorer]>=21){state.score[f.scorer]=Math.max(21,state.score[f.scorer]);finishGame(f.scorer===0);updateUI();return}
      state.ballOwner=1-f.scorer;state.possessionTime=0;state.aiCooldown=f.scorer===0?1.4:1.6;
    }else{
      if(f.scorer===0){state.streak=0;showToast('NO GOOD');playTone(150,.2,'triangle',.025)}else{showToast('REBOUND!')}
      // Keep the game flowing, with a slight chance for either side to recover the miss.
      state.ballOwner=Math.random()<.58?1-f.scorer:f.scorer;
      state.possessionTime=0;state.aiCooldown=state.ballOwner===1?1.8:0;
    }
    updateUI();
  }
  function finishGame(won){state.gameOver=true;ui.resultTitle.textContent=won?'YOU RUN THIS COURT.':'THEY GOT NEXT.';ui.resultCopy.textContent=`Final score  ${state.score[0]} — ${state.score[1]}  ·  First to 21`;ui.result.classList.add('show');ui.result.setAttribute('aria-hidden','false');crowd()}
  function stealOrBlock(){
    if(state.gameOver||state.stealCooldown>0)return;
    if(state.ballOwner===-1&&state.ball.flight?.scorer===1){const d=Math.hypot((state.cpu.x-state.player.x)*.82,state.cpu.z-state.player.z),window=state.ball.flight.t/state.ball.flight.duration;state.stealCooldown=.8;if(d<.48&&window>.12&&window<.86&&Math.random()<clamp(.86-d*.7,.35,.82)){state.ball.flight.made=false;state.ball.flight.blocked=true;showToast('REJECTED!');playTone(110,.22,'square',.045);crowd()}else{showToast('TOO LATE!');playTone(210,.1,'triangle',.02)}
    }else if(state.ballOwner===1){const d=Math.hypot((state.cpu.x-state.player.x)*.82,state.cpu.z-state.player.z);const success=Math.random()<clamp(.82-d*.25,.38,.78);
      state.stealCooldown=1.05;if(success){state.ballOwner=0;state.streak=0;state.possessionTime=0;showToast('PICKED CLEAN!');playTone(720,.13,'square',.028);updateUI()}else{showToast('REACH-IN!');playTone(180,.12,'triangle',.025)}
    }else if(state.ballOwner===0){const d=Math.hypot((state.cpu.x-state.player.x)*.8,state.cpu.z-state.player.z);if(d<.43){state.stealCooldown=1.1;if(Math.random()<.24){state.ballOwner=1;state.streak=0;showToast('STRIPPED!');updateUI()}else{showToast('PROTECT THAT BALL');playTone(250,.1,'triangle',.02)}}else{showToast('GET CLOSER');state.stealCooldown=.5}}
  }
  function movePerson(person,target,speed,dt){
    if(!target){person.vx*=.82;person.vz*=.82;return}
    const dx=target.x-person.x,dz=target.z-person.z,d=Math.hypot(dx,dz);
    if(d<.018){person.vx*=.72;person.vz*=.72;return}
    const step=Math.min(d,speed*dt);person.vx=(dx/d)*(step/Math.max(dt,.001));person.vz=(dz/d)*(step/Math.max(dt,.001));person.x=clamp(person.x+dx/d*step,-.92,.92);person.z=clamp(person.z+dz/d*step,.16,.94);
  }
  function update(dt){
    state.time+=dt;state.shotCooldown=Math.max(0,state.shotCooldown-dt);state.stealCooldown=Math.max(0,state.stealCooldown-dt);
    if(state.toastTimer>0){state.toastTimer-=dt;if(state.toastTimer<=0)ui.toast.classList.remove('show')}
    if(state.ball.flight){state.ball.flight.t+=dt;if(state.ball.flight.t>=state.ball.flight.duration)resolveShot(state.ball.flight)}
    if(!state.gameOver){
      state.possessionTime+=dt;
      let playerTarget=state.moveTarget||null;
      if(!playerTarget&&state.keys){let dx=(state.keys.right?1:0)-(state.keys.left?1:0),dz=(state.keys.down?1:0)-(state.keys.up?1:0);if(dx||dz)playerTarget={x:state.player.x+dx*.09,z:state.player.z+dz*.09}}
      movePerson(state.player,playerTarget,playerTarget?1.18:0,dt);
      if(state.ballOwner===0){
        const offset=state.player.x<.1?.39:-.39;
        movePerson(state.cpu,{x:clamp(state.player.x+offset,-.78,.85),z:clamp(state.player.z-.1,.22,.86)},.58,dt);
      }else if(state.ballOwner===1){
        movePerson(state.cpu,{x:.47,z:.65},.47,dt);
        const guardTarget={x:clamp(state.cpu.x-.22,-.85,.8),z:clamp(state.cpu.z+.12,.25,.92)};
        if(!state.moveTarget)movePerson(state.player,guardTarget,.48,dt);
        state.aiCooldown-=dt;if(state.aiCooldown<=0)cpuShot();
      }
    }
    // Meter represents the upward swipe power while charging.
    if(state.pointer&&state.pointer.aim){const p=state.pointer,amount=clamp((p.startY-p.y)/125,0,1);ui.meter.classList.add('show');ui.meterFill.style.width=`${Math.round((.25+amount*.75)*100)}%`}else ui.meter.classList.remove('show');
  }
  function frame(now){const dt=Math.min(.04,(now-state.last)/1000||0);state.last=now;update(dt);render();requestAnimationFrame(frame)}
  requestAnimationFrame(frame);
  function canvasDown(e){
    if(state.gameOver)return;e.preventDefault();canvas.setPointerCapture?.(e.pointerId);
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    state.pointer={id:e.pointerId,x,y,startX:x,startY:y,aim:false};
    if(state.ballOwner===0)state.moveTarget=pointFromScreen(x,y);
  }
  function canvasMove(e){
    if(!state.pointer||state.pointer.id!==e.pointerId)return;e.preventDefault();
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    const p=state.pointer;p.x=x;p.y=y;
    if(p.startY-y>28&&Math.abs(x-p.startX)<Math.abs(y-p.startY)*1.25){p.aim=true;state.moveTarget=null}
    else if(Math.abs(x-p.startX)>10||Math.abs(y-p.startY)>10){p.aim=false;if(state.ballOwner===0)state.moveTarget=pointFromScreen(x,y)}
  }
  function canvasUp(e){
    if(!state.pointer||state.pointer.id!==e.pointerId)return;const p=state.pointer;
    const dy=p.startY-p.y,dx=p.x-p.startX;
    if(state.ballOwner===0&&dy>36&&dy>Math.abs(dx)*.78)attemptShot(clamp(dy/120,.2,1));
    else if(Math.hypot(dx,dy)<18)stealOrBlock();
    state.pointer=null;state.moveTarget=null;
  }
  canvas.addEventListener('pointerdown',canvasDown);canvas.addEventListener('pointermove',canvasMove);canvas.addEventListener('pointerup',canvasUp);canvas.addEventListener('pointercancel',canvasUp);
  const shootButton=document.querySelector('#shoot-button');let buttonPointer=null;
  shootButton.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();buttonPointer={id:e.pointerId,y:e.clientY};shootButton.classList.add('pressed');shootButton.setPointerCapture(e.pointerId);state.pointer={id:e.pointerId,startY:e.clientY,y:e.clientY,aim:true};});
  shootButton.addEventListener('pointermove',e=>{if(!buttonPointer||buttonPointer.id!==e.pointerId)return;state.pointer.y=e.clientY;state.pointer.startY=buttonPointer.y});
  const releaseButton=e=>{if(!buttonPointer||buttonPointer.id!==e.pointerId)return;const dy=buttonPointer.y-e.clientY;attemptShot(clamp((dy||70)/120,.2,1));buttonPointer=null;state.pointer=null;shootButton.classList.remove('pressed')};
  shootButton.addEventListener('pointerup',releaseButton);shootButton.addEventListener('pointercancel',releaseButton);
  document.querySelector('#sound-button').addEventListener('click',()=>{state.sound=!state.sound;ui.sound.classList.toggle('muted',!state.sound);ui.sound.title=state.sound?'Sound on':'Sound off';if(state.sound)playTone(600,.08)});
  function reset(){state.score=[0,0];state.player={x:-.08,z:.69,vx:0,vz:0};state.cpu={x:.45,z:.51,vx:0,vz:0};state.ball={flight:null,bounce:0};state.ballOwner=0;state.streak=0;state.gameOver=false;state.possessionTime=0;state.aiCooldown=3.3;state.shotCooldown=0;state.stealCooldown=0;state.particles=[];state.moveTarget=null;ui.result.classList.remove('show');ui.result.setAttribute('aria-hidden','true');ui.toast.classList.remove('show');updateUI();showToast('CHECK BALL. LET’S PLAY.');}
  document.querySelector('#restart-button').addEventListener('click',reset);document.querySelector('#play-again').addEventListener('click',reset);
  state.keys={};window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(k.startsWith('arrow'))state.keys[{arrowup:'up',arrowdown:'down',arrowleft:'left',arrowright:'right'}[k]]=true;if(k===' '&&state.ballOwner===0)attemptShot(.72);if(k==='x'||k==='e')stealOrBlock()});window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();if(k.startsWith('arrow'))state.keys[{arrowup:'up',arrowdown:'down',arrowleft:'left',arrowright:'right'}[k]]=false});
  updateUI();showToast('CHECK BALL. LET’S PLAY.');
})();
