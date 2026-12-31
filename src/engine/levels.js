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

  function goodScatter(stars,spawn) {
    const reach=Motion.radius+Motion.hitRadius, band=2*reach;
    // Exclude free falls and reject layouts one star away from a straight line.
    const away=p=>Math.abs(p.x-spawn.x), field=stars.filter(p=>away(p)>band);
    if (field.length<stars.length-3) return false;
    for (const p of field) {
      if (field.filter(q=>Math.hypot(p.x-q.x,p.y-q.y)>3).length<2) return false;
      if (fitsOneLine(field.filter(q=>q!==p),reach+.2)) return false;
    }
    if (field.some(p=>p.x<spawn.x) && field.some(p=>p.x>spawn.x)) return true;
    return field.some(p=>field.some(q=>away(q)>away(p)+band && q.y>p.y+band));
  }

  function terrain(stars,spawn,bounds,rng) {
    const fixtures=[];
    for (const fixed of ['guide','bumper']) {
      if (rng()>.4) continue;
      for (let i=0;i<24;i++) {
        const dx=1+Math.floor(rng()*3)/4, dy=(rng()<.5?-1:1)*(.25+Math.floor(rng()*3)/4);
        const x=Math.round((bounds.l+dx+rng()*(bounds.r-bounds.l-2*dx))*4)/4;
        const y=Math.round((bounds.b+1+rng()*(bounds.t-bounds.b-2))*4)/4;
        if (Math.abs(x-spawn.x)<dx+.75) continue;
        const a={x:x-dx,y:y-dy}, b={x:x+dx,y:y+dy};
        if (stars.some(p=>Motion.distance(p,a,b)<.8)) continue;
        if (fixtures.some(f=>f.points.some(p=>Math.hypot(p.x-x,p.y-y)<dx+1.6))) continue;
        fixtures.push({fixed,points:[a,b]});
        break;
      }
    }
    return fixtures;
  }

  function build(index,seed,spawn=spawnPoint(index,seed)) {
    const rng=random(seed^Math.imul(index+1,0x9e3779b1));
    const count=10+Math.floor(rng()*3);
    const side=region(spawn.x);
    const bounds={
      l:side<0 ? spawn.x+.75 : -9+Math.floor(rng()*9)/4,
      r:side>0 ? spawn.x-.75 : 9-Math.floor(rng()*9)/4,
      b:-5.5+Math.floor(rng()*6)/4,
      t:Math.min(4.5,spawn.y-1.25)
    };
    // Pick the stars first; the player decides how to connect them.
    for (let attempt=0;attempt<24;attempt++) {
      const stars=[], spacing=1.15+rng()*.6, unit=rng()<.4 ? 2 : 4;
      const draw=(lo,hi)=>{
        const min=Math.ceil(lo*unit), max=Math.floor(hi*unit);
        return (min+Math.floor(rng()*(max-min+1)))/unit;
      };
      for (let i=0;i<350 && stars.length<count;i++) {
        const x=draw(bounds.l,bounds.r), y=draw(bounds.b,bounds.t);
        if (Math.abs(x-spawn.x)>10 && spawn.y-y<2.5) continue;
        if (stars.some(p=>Math.hypot(p.x-x,p.y-y)<spacing)) continue;
        stars.push({x,y});
      }
      if (stars.length!==count || !goodScatter(stars,spawn)) continue;
      return {name:levels[index].name,spawn,stars,fixtures:terrain(stars,spawn,bounds,rng)};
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
