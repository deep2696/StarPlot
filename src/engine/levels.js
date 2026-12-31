"use strict";
const Campaign = (() => {
  const levels=[
    'Lunar Valley','Slipstream','Crystal Bend','Off Center','Glide Path','Soft Landing','Night Peak','Moonrise','Starlight Pass','Perfect Bow',
    'Dust Tail','Afterglow','Starfall','Gravity Well','The Slalom','Blue Shift','Moon Tide','Wavelength','Phase Shift','Solar Wind',
    'Signal Drift','Lunar Echo','Twin Ridges','Solar Eclipse','Airwaves','Distant Pulsar','Nova Twins','Transmission','Edge of Night','Binary Sunset',
    'Docking Bay','Sunrise Gate','Sky Bridge','Wave Catcher','Split Signal','Night Cascade','Orbital Relay','Triple Rise','Frequency Lock','Orion Circuit',
    'Leap of Faith','Skipping Stone','Slingshot','Floating Ramp','Switchback','Low Gravity','Afterburner','Star Hopper','Gravity Assist','Grand Tour'
  ].map(name=>({name}));
  function random(seed) {
    let state=seed>>>0;
    return ()=>{
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      return state/4294967296;
    };
  }

  function fitsOneLine(stars,tolerance) {
    // The narrowest enclosing strip has one side parallel to a hull edge.
    let hasPair=false;
    for (let i=0;i<stars.length;i++) {
      const a=stars[i];
      for (let j=0;j<i;j++) {
        const dx=stars[j].x-a.x, dy=stars[j].y-a.y;
        if (!dx && !dy) continue;
        hasPair=true;
        const limit=(2*tolerance+1e-9)*Math.hypot(dx,dy);
        let low=0, high=0;
        for (const p of stars) {
          const d=dx*(p.y-a.y)-dy*(p.x-a.x);
          low=Math.min(low,d); high=Math.max(high,d);
          if (high-low>limit) break;
        }
        if (high-low<=limit) return true;
      }
    }
    return !hasPair;
  }

  const region=x=>x<=-4 ? -1 : x>=4 ? 1 : 0;
  function spawnPoint(index,seed,avoid=[],taken=[]) {
    const rng=random(Math.imul(seed+1,0x9e3779b1)^Math.imul(index+1,0x85ebca6b));
    const choices=[], previous=avoid[0];
    for (let x=-8;x<=8;x+=.5) {
      if (previous && (region(x)===region(previous.x) || Math.abs(previous.x-x)<1.5)) continue;
      if (avoid.some(p=>p.x===x)) continue;
      for (let y=3;y<=6.5;y+=.5) {
        if (avoid.some(p=>p.y===y) || taken.some(p=>p.x===x && p.y===y)) continue;
        choices.push({x,y});
      }
    }
    return choices[Math.floor(rng()*choices.length)];
  }

  function terrain(stars,spawn,split,rng) {
    if (split) {
      // Start both streams without requiring a perfectly centered first equation.
      const {x,y}=spawn;
      return [{fixed:'guide',points:[{x:x-.75,y:y-2.25},{x,y:y-1.5},{x:x+.75,y:y-2.25}]}];
    }
    if (rng()>.2) return [];
    const xs=stars.map(p=>p.x), left=Math.min(...xs), right=Math.max(...xs);
    for (let i=0;i<12;i++) {
      const x=left+1+Math.floor(rng()*(right-left-2)*2)/2;
      const y=Math.floor(rng()*16)/2-4, dy=rng()<.5 ? -.5 : .5;
      const a={x:x-1,y:y-dy}, b={x:x+1,y:y+dy};
      if (stars.some(p=>Motion.distance(p,a,b)<1.5)) continue;
      return [{fixed:rng()<.65 ? 'guide' : 'bumper',points:[a,b]}];
    }
    return [];
  }

  function build(index,seed,spawn=spawnPoint(index,seed)) {
    const rng=random(seed^Math.imul(index+1,0x9e3779b1));
    const split=region(spawn.x)===0 && rng()<.45;
    const side=-Math.sign(spawn.x) || (rng()<.5 ? -1 : 1);
    const edge=9, spacing=2;
    const capacity=Math.floor((edge+Math.abs(spawn.x))/spacing);
    const perSide=split ? 2 : Math.min(capacity,3+Math.floor(rng()*3));
    const draw=(lo,hi)=>lo+Math.floor(rng()*(2*(hi-lo)+1))/2;

    function place(stars,direction) {
      let {x,y}=spawn, lowest=y;
      for (let i=0;i<perSide;i++) {
        const room=edge-direction*x-spacing*(perSide-i-1);
        // Keep the first stars out of the splitter's unassisted flight path.
        const minGap=split && i===0 ? 2.5 : spacing;
        const gap=draw(minGap,Math.min(room,i===0 ? 3 : 3.5));
        x+=direction*gap;
        if (i===0) y-=draw(gap+.5,4);
        else if (i===1) y-=draw(1,2);
        else {
          // A marble leaving an uphill rail needs room to come back down.
          const drop=y>lowest ? .5 : 1.5;
          y=draw(Math.max(-5,y-drop),lowest+1);
        }
        lowest=Math.min(lowest,y);
        stars.push({x,y});
      }
    }
    for (let attempt=0;attempt<64;attempt++) {
      const stars=[];
      place(stars,side);
      if (split) place(stars,-side);
      if (fitsOneLine(stars,Motion.hitRadius+.05)) continue;
      return {name:levels[index].name,spawn,stars,fixtures:terrain(stars,spawn,split,rng)};
    }
    const error=new Error('Could not place the stars.');
    error.name='LayoutError';
    throw error;
  }

  function scatter(count,seed) {
    const rng=random(seed), xs=Array.from({length:17},(_,i)=>i-8), stars=[];
    function place(last) {
      const start=Math.floor(rng()*xs.length), row=Math.floor(rng()*11);
      for (let j=0;j<xs.length;j++) {
        const k=(start+j)%xs.length, x=xs[k];
        for (let n=0;n<11;n++) {
          const y=(row+n)%11-5;
          if (stars.some(p=>Math.abs(p.x-x)<=1 && Math.abs(p.y-y)<=1)) continue;
          const star={x,y};
          if (last && fitsOneLine([...stars,star],Motion.sweepRadius+.25)) continue;
          xs.splice(k,1);
          stars.push(star);
          return;
        }
      }
      const error=new Error('Could not place the stars.');
      error.name='LayoutError';
      throw error;
    }
    for (let i=0;i<count;i++) place(i===count-1);
    return {name:'Star Scatter',stars:stars.sort((a,b)=>a.x-b.x)};
  }
  return {levels,build,spawnPoint,scatter,random};
})();
