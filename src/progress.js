"use strict";
function openProgress(notice) {
  const storageKey='starplot.game.5', sizes=[3,5,7,9,12];
  const empty=()=>({index:0,size:5,sound:true,coords:false,animate:true,trails:true,scale:.84,wins:{},endlessWins:0,slots:{}});
  let persistent=true, storageTimer;
  function readGame() {
    try {
      let saved=JSON.parse(localStorage.getItem(storageKey));
      if (!saved) {
        const previous=JSON.parse(localStorage.getItem('starplot.game.4')||localStorage.getItem('starplot.game.3')||
          localStorage.getItem('starplot.game.2')||localStorage.getItem('starplot.game.1'));
        if (!previous) return empty();
        // Marble drafts belong to the old layouts. Leave them in their original save.
        saved=empty();
        for (const key of ['index','wins','endlessWins','sound','coords','animate','trails','size','scale']) {
          if (Object.hasOwn(previous,key)) saved[key]=previous[key];
        }
        if (previous.slots?.free) saved.slots.free=previous.slots.free;
      }
      if (!Campaign.levels[saved.index] || !sizes.includes(saved.size) || !saved.slots || !saved.wins) {
        throw new SyntaxError('Invalid Starplot progress');
      }
      return saved;
    } catch (error) {
      if (error instanceof SyntaxError) notice('Saved progress could not be read. Starting a fresh game.');
      else if (error.name==='SecurityError') {
        persistent=false;
        notice('Your browser blocked local saves. Progress will last for this session only.',6000);
      } else throw error;
      return empty();
    }
  }
  function save() {
    if (!persistent) return;
    try { localStorage.setItem(storageKey,JSON.stringify(game)); }
    catch (error) {
      if (!['QuotaExceededError','SecurityError'].includes(error.name)) throw error;
      persistent=false;
      notice('Local saving is unavailable. Keep this tab open to preserve your progress.',6000);
    }
  }
  const game=readGame();
  window.addEventListener('pagehide',save);
  const deferSave=()=>{clearTimeout(storageTimer); storageTimer=setTimeout(save,180);};
  return {game,sizes,save,deferSave,get persistent(){return persistent;}};
}
