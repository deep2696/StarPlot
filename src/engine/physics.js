"use strict";
const Motion = (() => {
  const radius=.16, starRadius=.185, releaseSpeed=14, gravity=9.8;
  const hitRadius=radius+starRadius-.015, sweepRadius=starRadius+.035;
  const box={l:-14,r:14,b:-10,t:10}, dt=1/240, stride=4, frameTime=dt*stride;
  const count=20, cadence=40, interval=cadence*dt, celebration=1.35;
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const lerp=(a,b,f)=>a+(b-a)*f;
  const fraction=(p,a,dx,dy,len2)=>len2 ? clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/len2,0,1) : 0;
  function distance(p,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y, f=fraction(p,a,dx,dy,dx*dx+dy*dy);
    return Math.hypot(p.x-a.x-f*dx,p.y-a.y-f*dy);
  }

  // Keep the collision surface independent of display resolution, camera and frame rate.
  function tracks(models) {
    const paths=[];
    models.forEach((model,id)=>{
      const {lines}=Plotter.plot(model,box,60);
      for (const line of lines) {
        const points=[];
        for (const p of line) {
          const b=points.at(-1), a=points.at(-2);
          if (b && Math.hypot(p.x-b.x,p.y-b.y)<1e-8) continue;
          if (a && Math.abs((b.x-a.x)*(p.y-b.y)-(b.y-a.y)*(p.x-b.x))<1e-12 &&
              (b.x-a.x)*(p.x-b.x)+(b.y-a.y)*(p.y-b.y)>0) points.pop();
          points.push(p);
        }
        if (points.length>1) paths.push({id,points});
      }
    });
    return paths;
  }
  function surfaces(paths) {
    const cells=new Map(), cell=v=>Math.floor(v*2);
    for (const {id,points} of paths) for (let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i], dx=b.x-a.x, dy=b.y-a.y, len2=dx*dx+dy*dy;
      if (len2<1e-16) continue;
      const edge={a,dx,dy,len2,id};
      const l=cell(Math.min(a.x,b.x)-radius), r=cell(Math.max(a.x,b.x)+radius);
      const lo=cell(Math.min(a.y,b.y)-radius), hi=cell(Math.max(a.y,b.y)+radius);
      for (let x=l;x<=r;x++) for (let y=lo;y<=hi;y++) {
        const key=128*x+y;
        if (!cells.has(key)) cells.set(key,[]);
        cells.get(key).push(edge);
      }
    }
    return p=>{
      const nearby=cells.get(cell(p.x)*128+cell(p.y));
      if (!nearby) return null;
      let closest=null, best=radius*radius-1e-12;
      for (const {a,dx,dy,len2,id} of nearby) {
        const f=fraction(p,a,dx,dy,len2);
        const x=a.x+dx*f, y=a.y+dy*f, qx=p.x-x, qy=p.y-y;
        const d2=qx*qx+qy*qy;
        if (d2>=best) continue;
        best=d2;
        const d=Math.sqrt(d2), len=Math.sqrt(len2), side=dx<0 ? -1 : 1;
        closest={x,y,id,d,nx:d>1e-9 ? qx/d : -dy*side/len,ny:d>1e-9 ? qy/d : dx*side/len};
      }
      return closest;
    };
  }

  function roll(p,hit) {
    const {nx,ny,d}=hit;
    p.x+=(radius-d)*nx; p.y+=(radius-d)*ny;
    const closing=-(p.vx*nx+p.vy*ny);
    if (closing<=0) return;
    p.rail=hit;
    p.vx+=closing*nx; p.vy+=closing*ny;
    // A solid sphere has I = 2mr²/5. Friction transfers slip into spin, not a speed boost.
    const slip=p.vx*ny-p.vy*nx-p.spin;
    const impulse=clamp(-slip/3.5,-.55*closing,.55*closing);
    p.vx+=impulse*ny; p.vy-=impulse*nx; p.spin-=2.5*impulse;
    const resistance=clamp(p.vx*ny-p.vy*nx,-.065*dt,.065*dt);
    p.vx-=resistance*ny; p.vy+=resistance*nx;
    p.spin-=clamp(p.spin,-.065*dt,.065*dt);
  }
  function separate(a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
    if (d2>=4*radius*radius-1e-12) return false;
    const d=Math.sqrt(d2),nx=d ? dx/d : 1,ny=d ? dy/d : 0;
    const shift=radius-d/2;
    a.x-=shift*nx; a.y-=shift*ny; b.x+=shift*nx; b.y+=shift*ny;
    const impulse=.57*Math.max(0,(a.vx-b.vx)*nx+(a.vy-b.vy)*ny);
    a.vx-=impulse*nx; a.vy-=impulse*ny; b.vx+=impulse*nx; b.vy+=impulse*ny;
    return true;
  }
  function playback({frames,still,delay}) {
    const end=delay+(frames.length-1)*frameTime;
    function at(time) {
      const index=clamp((time-delay)/frameTime,0,frames.length-1);
      const k=Math.floor(index), a=frames[k], b=frames[k+1]||a, f=index-k;
      return {x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f),angle:lerp(a.angle,b.angle,f)};
    }
    return {frames,at,delay,end,stuck:still>.28/dt,
      trail:until=>frames.slice(0,Math.ceil((until-delay)/frameTime))};
  }
  function release(i,{x,y}) {
    // A small, repeatable spread keeps short splitters effective at full speed.
    const vx=(i%2 ? 1 : -1)*(.16+.011*((Math.floor(i/2)*7+4)%10));
    return {x,y,vx,vy:-Math.sqrt(releaseSpeed**2-vx**2),spin:0,angle:0,
      delay:i*interval,still:0,frames:[{x,y,angle:0,rail:null}]};
  }
  function trace(models,{spawn,fixtures}) {
    const fixed=fixtures.map(({points},i)=>({id:-1-i,points}));
    const contact=surfaces([...fixed,...tracks(models)]);
    const balls=[];
    let active=[];
    for (let i=1;i<=(count-1)*cadence+9/dt;i++) {
      if ((i-1)%cadence===0 && balls.length<count) {
        const p=release(balls.length,spawn);
        const hit=contact(p);
        if (hit) roll(p,hit);
        balls.push(p); active.push(p);
      }
      for (const p of active) {
        p.x+=p.vx*dt; p.y+=p.vy*dt-gravity*dt*dt/2; p.vy-=gravity*dt;
        p.rail=null;
      }
      // Resolve simultaneous contacts together so marbles can rest side by side in a V.
      for (let pass=0;pass<8;pass++) {
        let changed=false;
        for (const p of active) {
          const hit=contact(p);
          if (hit) { roll(p,hit); changed=true; }
        }
        for (let j=0;j<active.length;j++) for (let k=0;k<j;k++) {
          if (separate(active[k],active[j])) changed=true;
        }
        if (!changed) break;
      }
      for (const p of active) {
        p.angle+=p.spin*dt/radius;
        p.still=p.rail && Math.hypot(p.vx,p.vy,p.spin)<.055 ? p.still+1 : 0;
        if (i%stride===0) p.frames.push({x:p.x,y:p.y,angle:p.angle,rail:p.rail});
      }
      if (i%stride) continue;
      active=active.filter(p=>p.x>=box.l && p.x<=box.r && p.y>=box.b);
      if (balls.length===count && active.every(p=>p.still>.28/dt)) break;
    }
    return balls.map(playback);
  }
  function sweep(models,stars) {
    const paths=tracks(models), duration=1.9;
    const hits=stars.map(p=>{
      for (const {points} of paths) for (let i=1;i<points.length;i++) {
        if (distance(p,points[i-1],points[i])<=sweepRadius) return (p.x+10)*duration/20;
      }
      return Infinity;
    });
    return {hits,duration:hits.every(Number.isFinite) ? Math.max(...hits)+celebration : duration,
      position:t=>({x:-10+20*t/duration,y:0}),balls:[],jumps:[]};
  }
  function evaluate(balls,{stars}) {
    const jumps=[];
    const hits=stars.map(()=>Infinity);
    for (const {frames,delay} of balls) {
      let landed=false;
      for (let i=1;i<frames.length;i++) {
        const a=frames[i-1], b=frames[i], time=delay+i*frameTime;
        if (b.rail) landed=true;
        else if (landed && delay<interval*2) {
          if (a.rail) jumps.push([a]);
          jumps.at(-1).push(b);
        }
        for (let j=0;j<stars.length;j++) {
          if (time>=hits[j]) continue;
          if (distance(stars[j],a,b)<=hitRadius) hits[j]=time;
        }
      }
    }
    const won=hits.every(Number.isFinite);
    const last=Math.max(0,...hits.filter(Number.isFinite));
    const end=Math.max(...balls.map(b=>b.end)), lastRelease=balls.at(-1).delay;
    const duration=won ? Math.max(lastRelease+.24,last+celebration) :
      Math.min(end+.24,Math.max(lastRelease+4,last+.65));
    return {hits,balls,duration,jumps:won ? [] : jumps.filter(j=>j.length>3)};
  }
  function launch(models,board,isSweep) {
    if (isSweep) return sweep(models,board.stars);
    return evaluate(trace(models,board),board);
  }
  return {radius,starRadius,hitRadius,sweepRadius,count,interval,launch,distance};
})();
