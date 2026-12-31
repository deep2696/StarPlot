"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const dialog=$('popup'), body=$('popup-body'), home=$('home-screen');
  const two=n=>String(n).padStart(2,'0');
  const seed=()=>Math.floor(Math.random()*4294967296);
  const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  let noticeTimer, soundContext, board, slot;
  let mode='campaign', finished=false, lastWin=null;

  function notice(text,ms=3100) {
    clearTimeout(noticeTimer);
    $('notice').textContent=text; $('notice').hidden=false;
    noticeTimer=setTimeout(()=>$('notice').hidden=true,ms);
  }
  const progress=openProgress(notice);
  const {game,sizes,save,deferSave}=progress;
  const editor=createEquationEditor({
    notice,
    onEdit() {
      clearShot();
      lastWin=null; $('review').hidden=true;
    },
    onChange(rows,curves) {
      slot.rows=rows; deferSave();
      Graph.setCurves(curves);
      if (!Graph.playing && !finished) { coach(); playButton(); }
    }
  });

  const cleared=()=>Campaign.levels.filter((_,i)=>game.wins[i]).length;
  function frontier() {
    const next=Campaign.levels.findIndex((_,i)=>!game.wins[i]);
    return next<0 ? Campaign.levels.length-1 : next;
  }
  function navigation() {
    const campaign=mode==='campaign', sweep=mode==='sweep';
    $('level-prev').hidden=$('level-next').hidden=!campaign;
    $('level-prev').disabled=!campaign || game.index===0;
    $('level-next').disabled=!campaign || game.index>=frontier();
    $('level-next').title=game.index===Campaign.levels.length-1 ? 'Final level' :
      $('level-next').disabled ? 'Clear this level to unlock the next' : 'Next level';
    $('level-label').textContent=sweep ? `${game.size} stars` : campaign ?
      `Level ${two(game.index+1)} / ${Campaign.levels.length}` : `Endless · ${game.endlessWins} won`;
    $('level-menu').title=sweep ? 'Choose number of stars' : `Choose a campaign level · ${cleared()} of 50 complete`;
  }
  function goToLevel(index) {
    if (!Number.isInteger(index) || index<0 || index>frontier()) return;
    if (home.hidden && mode==='campaign' && index===game.index) { dialog.close(); return; }
    game.index=index;
    start('campaign');
  }
  $('level-prev').onclick=()=>goToLevel(game.index-1);
  $('level-next').onclick=()=>goToLevel(game.index+1);
  function tone(frequency,length=.16,delay=0) {
    if (!game.sound || !window.AudioContext) return;
    if (!soundContext) soundContext=new AudioContext();
    if (soundContext.state==='suspended') soundContext.resume();
    const context=soundContext, osc=context.createOscillator(), level=context.createGain();
    const t=context.currentTime+delay;
    osc.type='sine'; osc.frequency.value=frequency;
    level.gain.setValueAtTime(.0001,t); level.gain.exponentialRampToValueAtTime(.105,t+.012);
    level.gain.exponentialRampToValueAtTime(.0001,t+length);
    osc.connect(level).connect(context.destination); osc.start(t); osc.stop(t+length+.01);
  }
  function preferences() {
    $('sound').setAttribute('aria-pressed',String(game.sound));
    $('sound').title=game.sound ? 'Mute sound' : 'Enable sound';
    $('coords').setAttribute('aria-pressed',String(game.coords));
    Graph.preferences(game);
  }
  function score(count) {
    $('caught').textContent=count;
    $('total').textContent=board.stars.length;
    if (count) {
      $('score').classList.remove('ping');
      void $('score').offsetWidth;
      $('score').classList.add('ping');
      $('live').textContent=`${count} of ${board.stars.length} stars.`;
      const notes=[523.25,587.33,659.25,783.99,880,1046.5,1174.7,1318.5,1568,1760,1975.5,2093];
      tone(notes[(count-1)%notes.length],.31);
      if (count===board.stars.length) {
        [659.25,783.99,1046.5,1318.5,1568].forEach((f,i)=>tone(f,.49,i*.085));
      }
    }
  }
  function coach(text) {
    $('tip').textContent=text || `Enter: new row   ·   Ctrl+Enter: ${mode==='sweep'?'sweep':'launch'}`;
  }
  function playButton() {
    const active=Graph.playing, sweep=mode==='sweep';
    const title=active ? 'Stop' : sweep ? 'Sweep' : 'Launch';
    $('launch').classList.toggle('running',active);
    $('launch').querySelector('use').setAttribute('href',active ? '#stop' : sweep ? '#sweep' : '#rocket');
    $('launch').querySelector('span').textContent=title;
    $('launch').title=active ? 'Stop (Esc)' : title+' (Ctrl+Enter)';
  }
  function clearShot() {
    if (!Graph.playing && !finished) return;
    Graph.clear(); finished=false; score(0); playButton(); coach();
    $('notice').hidden=true;
  }
  function recordWin(sequence) {
    lastWin=sequence;
    if (mode==='campaign') game.wins[game.index]=Math.min(game.wins[game.index] || Infinity,slot.attempts);
    if (mode==='endless' && !slot.cleared) {
      game.endlessWins++;
      slot.cleared=true;
    }
    navigation(); save();
  }
  function finish(count,stuck) {
    finished=true; playButton();
    const n=board.stars.length;
    if (count===n) {
      $('review').hidden=false;
      coach('All stars collected. Edit a track to start another run.');
      winPopup();
      return;
    }
    const tip=stuck ? 'Marbles stopped. Try a smoother turn or a steeper start.' :
      `${count} of ${n} stars. Adjust a curve or its limits and try again.`;
    coach(tip); $('live').textContent=tip;
    if (!$('tip').offsetHeight) notice(tip,4500);
    tone(293.66,.23); tone(220,.29,.11);
  }
  function playRun(sequence,replay=false) {
    dialog.close(); $('notice').hidden=true; $('review').hidden=true;
    if (!replay) { slot.attempts++; deferSave(); }
    score(0); finished=false;
    Graph.play(sequence,n=>{
      score(n);
      if (n===board.stars.length && !replay) recordWin(sequence);
    },finish);
    playButton();
    const tip=replay ? 'Replay · Esc to stop' : 'Edit a curve or press Esc to stop.';
    coach(tip);
    $('live').textContent=mode==='sweep' ? 'Sweeping the graph.' : `Releasing ${Motion.count} marbles. ${tip}`;
    tone(329.63,.14); tone(493.88,.2,.08);
  }
  $('review').onclick=()=>{if (lastWin) playRun(lastWin,true);};
  function launch() {
    if (Graph.playing) { clearShot(); return; }
    const models=editor.modelsForLaunch();
    if (!models) return;
    if (!models.length && mode==='sweep') { notice('Type an equation or turn a curve back on.'); return; }
    let sequence;
    try { sequence=Motion.launch(models,board,mode==='sweep'); }
    catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      notice(error.message); return;
    }
    playRun(sequence);
  }

  function start(nextMode=mode,fresh=false) {
    const key=nextMode==='campaign' ? game.index : nextMode==='sweep' ? 'free' : 'endless';
    const prior=game.slots[key], random=nextMode==='endless';
    const newBoard=fresh || !prior || (random && prior.cleared);
    const nextSlot=newBoard ? {seed:seed(),attempts:0} : prior;
    if (random && newBoard) {
      const n=Campaign.levels.length;
      nextSlot.layout=prior ? (prior.layout+1+Math.floor(Math.random()*(n-1)))%n : Math.floor(Math.random()*n);
    }
    const layout=random ? nextSlot.layout : game.index;
    if (newBoard && nextMode!=='sweep') {
      const neighbors=random ? [] : [game.slots[layout-1],game.slots[layout+1]];
      const avoid=[prior,slot,...neighbors].map(s=>s?.spawn).filter(Boolean);
      const taken=random ? [] : Campaign.levels.map((_,i)=>game.slots[i]?.spawn).filter(Boolean);
      nextSlot.spawn=Campaign.spawnPoint(layout,nextSlot.seed,avoid,taken);
    }
    let nextBoard;
    try {
      nextBoard=nextMode==='sweep' ? Campaign.scatter(game.size,nextSlot.seed) : Campaign.build(layout,nextSlot.seed,nextSlot.spawn);
    } catch (error) {
      if (error.name!=='LayoutError') throw error;
      popup('<h2 id="popup-title">Could not place the stars</h2><p>Try a fresh layout for this puzzle.</p><div class="modal-actions"><button class="primary" id="retry-board">New layout</button></div>');
      $('retry-board').onclick=()=>start(nextMode,true);
      return;
    }
    mode=nextMode; board=nextBoard; slot=game.slots[key]=nextSlot;
    dialog.close();
    $('notice').hidden=true;
    home.hidden=true;
    $('toolbar').hidden=false;
    $('game-screen').hidden=false;
    finished=false; lastWin=null; $('review').hidden=true;
    $('marble-mode').setAttribute('aria-pressed',String(mode==='campaign'));
    $('endless-mode').setAttribute('aria-pressed',String(random));
    $('sweep-mode').setAttribute('aria-pressed',String(mode==='sweep'));
    navigation();
    $('title').textContent=board.name;
    $('goal').textContent=`Collect all ${board.stars.length} stars in one ${mode==='sweep'?'sweep':'launch'}.`;
    const fixtures=$('fixtures');
    fixtures.replaceChildren();
    for (const [kind,label] of [['guide','Fixed guide'],['bumper','Bumper']]) {
      if (board.fixtures?.some(f=>f.fixed===kind)) {
        const item=document.createElement('span');
        item.textContent=label; item.className=kind==='bumper'?'obstacle':'guide-label'; fixtures.append(item);
      }
    }
    fixtures.hidden=!fixtures.childElementCount;
    $('live').textContent=`${board.name}. ${$('goal').textContent}`;
    Graph.board(board,mode==='sweep',layout);
    editor.load(slot.rows); score(0); playButton();
  }
  $('reset').onclick=()=>{
    editor.clear(); Graph.home();
  };
  $('shuffle').onclick=()=>{ start(mode,true); notice(mode==='sweep'?'New stars':'New stars and launch point',1400); };
  $('marble-mode').onclick=()=>{ if (mode!=='campaign') start('campaign'); };
  $('endless-mode').onclick=()=>{ if (mode!=='endless') start('endless'); };
  $('sweep-mode').onclick=()=>{ if (mode!=='sweep') start('sweep'); };
  $('sound').onclick=()=>{game.sound=!game.sound; preferences(); tone(659); deferSave();};
  $('coords').onclick=()=>{game.coords=!game.coords; preferences(); deferSave();};
  $('launch').onclick=launch;
  document.addEventListener('keydown',e=>{
    if (e.isComposing || dialog.open || !home.hidden || e.defaultPrevented) return;
    const key=e.key.toLowerCase(), field=e.target.matches('input,textarea');
    if ((e.ctrlKey || e.metaKey) && (key==='z' || key==='y')) {
      e.preventDefault(); editor.restore(key==='z' && !e.shiftKey);
    } else if (key==='enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); if (!e.repeat) launch();
    } else if (key==='enter' && field && e.target.closest('.equation')) {
      e.preventDefault(); if (!e.repeat) editor.commitRow();
    } else if (key==='escape') {
      if (Graph.playing) clearShot();
      else if (editor.closeKeypad()) return;
      else if (field) e.target.blur();
      else mainMenu();
    } else if (key===' ' && !field && !e.target.closest('button') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) launch();
    }
  });

  function popup(content,mode='') {
    dialog.className=mode;
    body.innerHTML=content;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  }
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if (e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
  });
  function drawMenu() {
    const sky=$('home-sky'), w=sky.clientWidth, h=sky.clientHeight;
    if (!w || !h) return;
    const dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(4400000/(w*h)));
    sky.width=Math.round(w*dpr); sky.height=Math.round(h*dpr);
    const skyCtx=sky.getContext('2d',{alpha:false});
    skyCtx.setTransform(sky.width/w,0,0,sky.height/h,0,0);
    Art.space(skyCtx,w,h,0);
  }
  function mainMenu() {
    dialog.close();
    if (board) clearShot();
    $('toolbar').hidden=true;
    $('game-screen').hidden=true;
    home.hidden=false;
    $('home-progress').textContent=`${cleared()} / 50 levels cleared`+
      (game.endlessWins ? ` · ${game.endlessWins} endless wins`:'')+(progress.persistent?'':' · Session only');
    if (board) $('home-play').focus({preventScroll:true});
  }
  new ResizeObserver(drawMenu).observe($('home-sky'));
  $('menu').onclick=mainMenu;
  $('home-play').onclick=()=>start('campaign');
  $('home-endless').onclick=()=>start('endless',!game.slots.endless?.rows?.some(row=>row.text.trim()));
  $('home-exit').onclick=()=>{
    save();
    popup(`<h2 id="popup-title">Thanks for playing</h2>
      <p>You can close this tab now.${progress.persistent?' Your progress is saved in this browser.':''}</p>
      <div class="modal-actions"><button class="outline" id="return-home">Return to menu</button></div>`);
    $('return-home').onclick=()=>dialog.close();
    if (window.opener || history.length===1) window.close();
  };
  function settingsPopup() {
    const toggles={sound:'Sound effects',coords:'Show coordinates',animate:'Star and particle animations',trails:'Marble trails and missed jumps'};
    popup(`<h2 id="popup-title">Settings</h2>
      <label class="setting">Graph scale<select id="view-scale">
        <option value="0.7">Extra wide</option><option value="0.84">Wide</option><option value="1">Closer</option>
      </select></label>
      ${Object.entries(toggles).map(([name,label])=>`<label class="setting">${label}<input type="checkbox" data-setting="${name}" ${game[name]?'checked':''}></label>`).join('')}
      <div class="modal-actions"><button class="primary" id="done-settings">Done</button></div>`);
    $('view-scale').value=String(game.scale);
    $('view-scale').onchange=e=>{
      game.scale=Number(e.target.value); preferences(); deferSave();
    };
    for (const box of body.querySelectorAll('input[data-setting]')) {
      box.onchange=()=>{
        game[box.dataset.setting]=box.checked;
        preferences(); deferSave();
        if (box.dataset.setting==='sound') tone(659);
      };
    }
    $('done-settings').onclick=()=>dialog.close();
  }
  $('home-settings').onclick=$('settings').onclick=settingsPopup;
  function levelsPopup() {
    if (mode==='sweep' && home.hidden) {
      popup(`<div class="eyebrow">Star sweep · Free play</div><h2 id="popup-title">How many stars?</h2>
        <p>Pick a size to generate a new constellation. This mode has no gravity or level limits.</p>
        <div class="density">${sizes.map(n=>`<button class="${n===game.size?'current':''}" data-size="${n}">${n}</button>`).join('')}</div>`);
      body.querySelectorAll('[data-size]').forEach(button=>button.onclick=()=>{
        game.size=Number(button.dataset.size); start('sweep',true);
      });
      return;
    }
    const unlocked=frontier();
    popup(`<div class="eyebrow">Marble Run · ${cleared()} / 50 complete</div><h2 id="popup-title">Choose a level</h2>
      <p>Collect every star in one launch to unlock the next level.</p>
      <div class="level-grid">${Campaign.levels.map((level,index)=>{
        const best=game.wins[index], locked=index>unlocked;
        const title=`${index+1}. ${level.name}`+(locked?' · Locked':best ? ` · Best: ${best} ${best===1?'launch':'launches'}`:'');
        return `<button data-level="${index}" class="${locked?'locked ':best?'cleared ':''}${index===game.index?'current':''}"
          title="${title}" aria-label="${title}"${locked?' disabled':''}${index===game.index?' aria-current="step"':''}>${two(index+1)}</button>`;
      }).join('')}</div>
      <p>${progress.persistent ? 'Progress saves in this browser.' : 'Progress is available only in this session.'}</p>`,'wide');
    body.querySelectorAll('[data-level]:enabled').forEach(button=>button.onclick=()=>goToLevel(Number(button.dataset.level)));
  }
  $('home-levels').onclick=$('level-menu').onclick=levelsPopup;
  $('home-help').onclick=$('how').onclick=()=>{
    popup(`<header><h2 id="popup-title">How to play</h2>
      <button class="icon-btn" id="tour-replay" title="Replay" aria-label="Replay walkthrough">${icon('replay')}</button></header>
      <div class="tour-player"><button id="tour-start" aria-label="Play walkthrough" hidden>
        <svg viewBox="0 0 24 24"><path d="M5 2 22 12 5 22Z"/></svg>
      </button></div>`,'tutorial');
    const image=$('tour-asset').content.querySelector('img').cloneNode();
    const start=$('tour-start'), replay=$('tour-replay');
    const source=image.getAttribute('src');
    function play() {
      start.hidden=true; replay.hidden=false;
      image.src=source;
    }
    start.onclick=replay.onclick=play;
    if (!game.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      image.src=image.dataset.poster;
      start.hidden=false; replay.hidden=true;
    } else {
      // Reset a cached animation on reopen instead of resuming in the middle.
      image.addEventListener('load',play,{once:true});
    }
    start.before(image);
    dialog.addEventListener('close',()=>image.remove(),{once:true});
  };
  function winPopup() {
    const sweep=mode==='sweep', endless=mode==='endless';
    const all=mode==='campaign' && game.index===Campaign.levels.length-1;
    const next=sweep ? 'New stars' : endless ? 'Next puzzle' : all ? 'Endless Mode' : 'Next level';
    const detail=sweep ? `${board.stars.length} stars collected in one sweep.` :
      endless ? `${board.stars.length} stars · ${game.endlessWins} endless ${game.endlessWins===1?'win':'wins'}` :
      `${board.name} · ${slot.attempts} ${slot.attempts===1?'launch':'launches'} · ${cleared()} of 50 levels complete`;
    popup(`<svg class="win-art" viewBox="0 0 200 106" aria-hidden="true">
      <g fill="#cbb5ff"><circle cx="38" cy="14" r="3"/><circle cx="167" cy="95" r="3"/><path d="M18 32l2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm154-21 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"/></g>
      <g transform="rotate(-19 42 63)"><use href="#star" x="13" y="34" width="58" height="58"/></g>
      <g transform="rotate(19 158 63)"><use href="#star" x="129" y="34" width="58" height="58"/></g>
      <use href="#star" x="56" y="3" width="88" height="88"/></svg>
      <div class="eyebrow">${sweep?'Star Sweep':endless?'Endless · '+board.name:all?'Campaign complete':`Level ${two(game.index+1)}`}</div>
      <h2 id="popup-title">${all?'All 50 cleared!':sweep?'Sweep complete!':endless?'Puzzle complete!':'Level complete!'}</h2>
      <p>${detail}</p><div class="modal-actions">
      <button class="outline" id="replay-run">${icon('replay')}Replay</button>
      <button class="outline" id="stay">View my tracks</button><button class="primary" id="next">${next}${icon('arrow')}</button></div>`,'win');
    $('stay').onclick=()=>{
      dialog.close(); Graph.review(lastWin);
      coach(sweep?'Your winning curves.':'Dotted paths trace the first two marbles.');
    };
    $('replay-run').onclick=()=>playRun(lastWin,true);
    $('next').onclick=()=>{
      if (sweep || endless) start(mode,true);
      else if (all) start('endless');
      else goToLevel(game.index+1);
    };
    $('next').focus();
  }
  game.index=Math.min(game.index,frontier());
  preferences();
  mainMenu();
})();
