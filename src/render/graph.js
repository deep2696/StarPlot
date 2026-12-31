"use strict";
const Graph = (() => {
  const byId=id=>document.getElementById(id);
  const formatNumber=value=>String(Number(value.toFixed(2))).replace('-','−');
  const labelFor=p=>`(${formatNumber(p.x)}, ${formatNumber(p.y)})`;
  const canvas=byId('field'), ctx=canvas.getContext('2d');
  const sheet=byId('sky'), paper=sheet.getContext('2d',{alpha:false});
  const backdrop=document.createElement('canvas'), scene=backdrop.getContext('2d',{alpha:false});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const camera={x:0,y:0,zoom:1}, fingers=new Map(), caught=new Set();
  const score=byId('score');
  let w=0,h=0,s=1,base=1,ox=0,oy=0,theme=0,stars=[],fixtures=[],equations=[],labels=false;
  let spawn=null,marker=null,scoreRight=0,scoreBottom=0,controls=[];
  let backgroundDirty=true, mapDirty=true, moving=true, request=0, last=0, painted=0;
  let pointer=null,pinned=-1,drag=false,shot=null,effects=[],landing=-Infinity,jumps=[],resting=[];
  let animate=true,showTrails=true,viewScale=.84,reviewing=false;
  const motionEnabled=()=>animate && !reduced.matches;
  const X=x=>ox+x*s, Y=y=>oy-y*s;
  const world=(x,y)=>({x:(x-ox)/s,y:(oy-y)/s});
  const radius=()=>clamp(s*Motion.starRadius,4.25,12);
  const ballSize=()=>Math.max(3.6,s*Motion.radius);
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function schedule() {
    if (!request) request=requestAnimationFrame(frame);
  }
  function invalidate() {
    s=base*camera.zoom; ox=w/2-camera.x*s; oy=h/2+camera.y*s;
    mapDirty=true;
    schedule();
  }
  function home() {
    camera.x=0; camera.y=0; camera.zoom=1; pinned=-1; pointer=null;
    byId('pointer-readout').textContent='';
    fitScale();
    invalidate();
  }
  function fitScale() {
    base=Math.min(w/22,h/15.8)*viewScale;
    const inset=h<440 ? 49 : 66;
    if (w/2-8*base<118 && h/2-6*base<inset) base=Math.min(base,Math.max(h/24,(h/2-inset)/6));
    if (!spawn) return;
    const pad=Math.max(14,base*Motion.radius+6);
    let limit=(h/2-pad)/spawn.y;
    if (w/2+spawn.x*base<scoreRight+pad) {
      // Fit below or beside the counter, whichever keeps more of the requested scale.
      const below=(h/2-scoreBottom-pad)/spawn.y;
      const beside=spawn.x<0 ? (w/2-scoreRight-pad)/-spawn.x : 0;
      limit=Math.min(limit,Math.max(below,beside));
    }
    base=Math.min(base,Math.max(1,limit));
  }
  function resize() {
    w=canvas.clientWidth; h=canvas.clientHeight;
    if (!w || !h) return;
    const dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(4400000/(w*h)));
    for (const [el,c] of [[canvas,ctx],[sheet,paper],[backdrop,scene]]) {
      el.width=Math.round(w*dpr); el.height=Math.round(h*dpr);
      c.setTransform(el.width/w,0,0,el.height/h,0,0);
    }
    scoreRight=Math.max(118,score.offsetLeft+score.offsetWidth)+8;
    scoreBottom=score.offsetTop+score.offsetHeight+6;
    controls=[score,byId('coords'),document.querySelector('.zoom')].map(el=>({
      l:el.offsetLeft,r:el.offsetLeft+el.offsetWidth,t:el.offsetTop,b:el.offsetTop+el.offsetHeight
    }));
    fitScale();
    backgroundDirty=true;
    invalidate();
  }
  function layoutSpawn() {
    if (!spawn) return null;
    const x=X(spawn.x), y=Y(spawn.y), r=ballSize(), text=labelFor(spawn);
    ctx.save();
    ctx.font='600 12px "Segoe UI",sans-serif';
    const width=ctx.measureText(`×${Motion.count}`).width+11;
    ctx.font='600 11px Consolas,monospace';
    const half=ctx.measureText(text).width/2;
    ctx.restore();
    const flip=x+r+6+width>w-4;
    const above=y-r-22>=(x-half<scoreRight ? scoreBottom : 3);
    const beside=x+2*half+13<=w ? 1 : -1;
    const tx=above ? clamp(x,half+3,w-half-3) : x+beside*(half+10);
    const ty=above ? y-r-12 : y+24;
    const bounds={l:Math.min(tx-half,x-r-6-(flip?width:0)),r:Math.max(tx+half,x+r+6+(flip?0:width)),
      t:Math.min(ty-10,y-10,y-r-4),b:Math.max(ty+3,y+r+14)};
    return {x,y,r,text,tx,ty,flip,bounds};
  }
  function grid() {
    const thin=w<600 || h<410;
    let unit=10**Math.floor(Math.log10((thin?16:22)/s));
    if (unit*s<(thin?16:22)) unit*=2;
    if (unit*s<(thin?16:22)) unit*=2.5;
    if (unit*s<(thin?16:22)) unit*=2;
    const gap=unit*s, spacing=gap<(thin?30:36) ? 2 : 1;
    const fromX=Math.ceil(-ox/gap), toX=Math.floor((w-ox)/gap);
    const fromY=Math.ceil((oy-h)/gap), toY=Math.floor(oy/gap);
    const axisX=Math.round(ox)+.5,axisY=Math.round(oy)+.5;
    const snap=n=>Math.round(n)+.5;
    paper.save();
    for (const major of [false,true]) {
      paper.strokeStyle=major?'#afbeff32':'#a3b5ff1e';
      paper.lineWidth=1;
      paper.beginPath();
      for (let i=fromX;i<=toX;i++) if (i && (i%5===0)===major) {
        const x=snap(ox+i*gap);
        paper.moveTo(x,0); paper.lineTo(x,h);
      }
      for (let j=fromY;j<=toY;j++) if (j && (j%5===0)===major) {
        const y=snap(oy-j*gap);
        paper.moveTo(0,y); paper.lineTo(w,y);
      }
      paper.stroke();
    }
    const axis='#c2ccefad';
    paper.strokeStyle=axis; paper.fillStyle=axis; paper.lineWidth=1.35;
    paper.beginPath(); paper.moveTo(0,axisY); paper.lineTo(w-10,axisY);
    paper.moveTo(axisX,h); paper.lineTo(axisX,10); paper.stroke();
    paper.beginPath(); paper.moveTo(w-7,axisY); paper.lineTo(w-16,axisY+4); paper.lineTo(w-16,axisY-4); paper.fill();
    paper.beginPath(); paper.moveTo(axisX,7); paper.lineTo(axisX-4,16); paper.lineTo(axisX+4,16); paper.fill();
    paper.beginPath(); paper.lineWidth=1.1;
    for (let i=fromX;i<=toX;i++) {
      const x=snap(ox+i*gap);
      if (x>w-21) continue;
      paper.moveTo(x,axisY-3); paper.lineTo(x,axisY+3);
    }
    for (let j=fromY;j<=toY;j++) {
      const y=snap(oy-j*gap);
      if (y<21) continue;
      paper.moveTo(axisX-3,y); paper.lineTo(axisX+3,y);
    }
    paper.stroke();
    paper.font=`500 ${thin?10.5:13}px "Segoe UI",sans-serif`;
    paper.shadowColor='#0e1137'; paper.shadowBlur=4; paper.fillStyle='#bac5e7';
    function axisLabel(text,x,y) {
      if (marker) {
        const {l,r,t,b}=marker.bounds;
        if (y>t-12 && y<b+12) {
          const m=paper.measureText(text);
          if (x+m.actualBoundingBoxRight>l-2 && x-m.actualBoundingBoxLeft<r+2 &&
              y+m.actualBoundingBoxDescent>t-2 && y-m.actualBoundingBoxAscent<b+2) return;
        }
      }
      paper.fillText(text,x,y);
    }
    paper.textAlign='center'; paper.textBaseline='top';
    const labelY=clamp(axisY+8,7,h-18);
    for (let i=fromX;i<=toX;i++) {
      const x=ox+i*gap;
      if (i && !(i%spacing) && x>12 && x<w-25) axisLabel(formatNumber(i*unit),x,labelY);
    }
    paper.textAlign='right'; paper.textBaseline='middle';
    const labelX=clamp(axisX-9,31,w-5);
    for (let j=fromY;j<=toY;j++) {
      const y=oy-j*gap;
      if (j && !(j%spacing) && y>34 && y<h-13) axisLabel(formatNumber(j*unit),labelX,y);
    }
    if (axisX>=15 && axisX<w-10 && axisY>0 && axisY<h-22) axisLabel('0',axisX-8,axisY+14);
    paper.font=`italic 600 ${thin?15:19}px Cambria,Georgia,serif`;
    paper.fillStyle='#e7eaff'; axisLabel('x',w-13,axisY-15); axisLabel('y',axisX-12,18);
    paper.restore();
  }
  function paintMap() {
    mapDirty=false;
    if (backgroundDirty) { Art.space(scene,w,h,theme); backgroundDirty=false; }
    paper.drawImage(backdrop,0,0,w,h);
    marker=layoutSpawn();
    grid();
    const box={l:-ox/s,r:(w-ox)/s,t:oy/s,b:(oy-h)/s};
    landing=-Infinity;
    for (const {model,color,report,restricted,fixed,points} of [...fixtures,...equations]) {
      let geometry;
      try {
        geometry=fixed ? {lines:[points],bands:[]} : Plotter.plot(model,box,s);
        report?.('',!geometry.lines.length && !geometry.bands.length);
      } catch (error) {
        if (!report || !(error instanceof SyntaxError)) throw error;
        report(error.message);
        continue;
      }
      const {lines,bands}=geometry;
      paper.save();
      if (bands.length) {
        paper.fillStyle=color+'28'; paper.beginPath();
        for (const [x,y,dx,dy] of bands) paper.rect(X(x),Y(y),dx*s,-dy*s);
        paper.fill();
      }
      const path=new Path2D();
      for (const line of lines) {
        path.moveTo(X(line[0].x),Y(line[0].y));
        for (let i=1;i<line.length;i++) {
          const a=line[i-1], b=line[i];
          path.lineTo(X(b.x),Y(b.y));
          if (spawn && a.x!==b.x && (a.x-spawn.x)*(b.x-spawn.x)<=0) {
            const y=a.y+(b.y-a.y)*(spawn.x-a.x)/(b.x-a.x);
            if (y<=spawn.y && y>landing) landing=y;
          }
        }
        if (restricted) for (const p of [line[0],line.at(-1)]) {
          const x=X(p.x),y=Y(p.y);
          if (x>2 && x<w-2 && y>2 && y<h-2) Art.disc(paper,x,y,3,color);
        }
      }
      if (model?.dashed) paper.setLineDash([7,5]);
      paper.lineJoin='round'; paper.lineCap='round';
      if (fixed) {
        const bumper=fixed==='bumper', ink=bumper ? '#ffb652' : '#c5d9f1';
        paper.strokeStyle='#101830'; paper.lineWidth=7; paper.stroke(path);
        paper.strokeStyle=ink; paper.lineWidth=4.6; paper.stroke(path);
        paper.strokeStyle=bumper ? '#9e4b23' : '#7483ad';
        paper.lineCap='butt'; paper.lineWidth=bumper ? 4 : 1.65;
        if (bumper) paper.setLineDash([4,5]);
        paper.stroke(path);
        for (const line of lines) for (const p of [line[0],line.at(-1)]) {
          Art.disc(paper,X(p.x),Y(p.y),4.3,ink);
          Art.disc(paper,X(p.x),Y(p.y),2,'#232b49');
        }
        paper.restore();
        continue;
      }
      const width=w<530 ? 1.8 : 2.4;
      paper.strokeStyle=color+'24'; paper.lineWidth=width+3;
      paper.shadowBlur=8; paper.shadowColor=color+'b0'; paper.stroke(path);
      paper.shadowBlur=0; paper.strokeStyle=color; paper.lineWidth=width; paper.stroke(path);
      paper.strokeStyle='#ffffff55'; paper.lineWidth=.9; paper.stroke(path);
      paper.restore();
    }
    if ((reviewing || showTrails) && jumps.length) {
      paper.save(); paper.lineWidth=reviewing?2:2.6; paper.lineCap='round'; paper.strokeStyle='#ffb4d3';
      paper.setLineDash([.6,7]); paper.beginPath();
      for (const jump of jumps) {
        paper.moveTo(X(jump[0].x),Y(jump[0].y));
        for (const p of jump) paper.lineTo(X(p.x),Y(p.y));
      }
      paper.stroke(); paper.restore();
    }
  }
  function dispenser(remaining) {
    if (remaining<=0) return;
    const {x,y,r,flip}=marker;
    ctx.save();
    ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.font='600 12px "Segoe UI",sans-serif';
    const label=`×${remaining}`, width=ctx.measureText(label).width+11;
    const left=flip ? x-r-6-width : x+r+6;
    ctx.fillStyle='#101630d9'; ctx.beginPath(); ctx.roundRect(left,y-10,width,20,6); ctx.fill();
    ctx.fillStyle='#ffbcd4'; ctx.fillText(label,left+5,y);
    ctx.strokeStyle='#ff87b1'; ctx.lineWidth=1.8; ctx.beginPath(); ctx.arc(x,y,r+3,Math.PI*.9,Math.PI*2.1); ctx.stroke();
    ctx.restore();
  }
  function dropGuide() {
    const {x,y,r,text,tx,ty}=marker;
    const end=Number.isFinite(landing) ? Math.min(h,Y(landing)) : y+Math.max(28,s*.9);
    const d=w<550 ? 3 : 4;
    ctx.save(); ctx.lineCap='round'; ctx.lineJoin='round';
    if (end>y+r+6) {
      ctx.beginPath(); ctx.setLineDash([2,6]); ctx.lineWidth=1.3; ctx.strokeStyle='#ff99bc98';
      ctx.moveTo(x,y+r+9); ctx.lineTo(x,end-3); ctx.stroke(); ctx.setLineDash([]);
      if (end-y>r+17) {
        ctx.strokeStyle='#ff9fbd'; ctx.lineWidth=1.6; ctx.beginPath();
        ctx.moveTo(x-d,y+r+7); ctx.lineTo(x,y+r+7+d); ctx.lineTo(x+d,y+r+7); ctx.stroke();
      }
      if (end<h && Number.isFinite(landing)) Art.disc(ctx,x,end,2.4,'#ffc0d8');
    }
    dispenser(Motion.count);
    Art.marble(ctx,x,y,r);
    if (x>=0 && x<=w && y>=0 && y<=h && (labels || (pointer && Math.hypot(pointer.x-x,pointer.y-y)<r+7))) {
      ctx.textAlign='center'; ctx.fillStyle='#ffc3d2'; ctx.font='600 11px Consolas,monospace';
      ctx.fillText(text,tx,ty);
    }
    ctx.restore();
  }
  function drawShot() {
    if (!spawn) {
      const x=X(shot.position(shot.time).x);
      const size=Math.min(90,w/7);
      ctx.fillStyle=Art.gradient(ctx.createLinearGradient(x-size,0,x,0),'#5df6f800','#53e9ea3b');
      ctx.fillRect(x-size,0,size,h);
      ctx.fillStyle='#b7fffa'; ctx.fillRect(x-1,0,2,h);
      for (let i=0;i<12;i++) Art.glint(ctx,x,(h*(i+.5)/12+shot.time*43)%h,3.5,'#bafff6');
      return;
    }
    dispenser(Motion.count-1-Math.floor(shot.time/Motion.interval));
    for (const ball of shot.balls) {
      if (shot.time<ball.delay || (!ball.stuck && shot.time>ball.end)) continue;
      const p=ball.at(shot.time);
      if (motionEnabled() && showTrails && shot.time<ball.end) {
        for (let i=6;i>0;i--) {
          const q=ball.at(shot.time-.01*i);
          ctx.globalAlpha=(7-i)/20;
          Art.disc(ctx,X(q.x),Y(q.y),ballSize()*(7-i)/9,'#ff689d');
        }
        ctx.globalAlpha=1;
      }
      Art.marble(ctx,X(p.x),Y(p.y),ballSize(),p.angle);
    }
  }
  function glitter(x,y,f) {
    const reach=Math.min(196,Math.min(w,h)*.36), shades=['#fff9b1','#ffca41','#ff9cd0','#7fffe1','#d7caff','#fff'];
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=Math.max(0,1-f*3);
    Art.glow(ctx,x,y,reach*(.24+f),reach*(.24+f),'#ffee8de6');
    ctx.beginPath(); ctx.arc(x,y,reach*(.09+f*1.5),0,2*Math.PI);
    ctx.strokeStyle='#ffef94'; ctx.lineWidth=2.4; ctx.stroke();
    for (let i=0;i<104;i++) {
      const angle=i*2.39996, t=clamp((f-.012*(i%8))*1.15,0,1);
      const d=reach*(.28+.72*((i*37)%103)/103)*(1-(1-t)**3);
      const dx=Math.cos(angle), dy=Math.sin(angle);
      const px=x+d*dx, py=y+d*dy+reach*(.54*t*t-.13*t);
      const color=shades[i%shades.length];
      ctx.globalAlpha=(1-t*t)*(.76+.24*Math.cos(t*26+i));
      if (i%4===0 && t<.48) {
        const tail=reach*.13*(1-t/.48);
        ctx.strokeStyle=color; ctx.lineWidth=1.25;
        ctx.beginPath(); ctx.moveTo(px,py); ctx.lineTo(px-tail*dx,py-tail*dy); ctx.stroke();
      }
      Art.glint(ctx,px,py,(2.6+i%6)*(1-t*.65),color);
    }
    ctx.restore();
  }
  function drawBursts(now) {
    effects=effects.filter(part=>now-part.time<part.life);
    for (const part of effects) {
      const x=X(part.point.x), y=Y(part.point.y), f=(now-part.time)/part.life;
      if (part.final) { glitter(x,y,f); continue; }
      ctx.save(); ctx.globalAlpha=(1-f)**1.5; ctx.strokeStyle='#ffeb84'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(x,y,radius()*(1+2*f),0,2*Math.PI); ctx.stroke();
      for (let i=0;i<14;i++) {
        const angle=i*2.4, d=(1-(1-f)**3)*radius()*(1.6+i%4*.77);
        Art.glint(ctx,x+d*Math.cos(angle),y+d*Math.sin(angle)+f*f*22,3+i%4,i%3===0?'#fff':'#ffdc51');
      }
      ctx.restore();
    }
  }
  const starAt=p=>stars.findIndex(q=>Math.hypot(X(q.x)-p.x,Y(q.y)-p.y)<radius()+9);
  function drawLabels() {
    const occupied=controls.slice(), hover=pointer ? starAt(pointer) : -1;
    if (marker && !resting.length) occupied.push(marker.bounds);
    const size=w<550 ? 11 : 13, height=size+(w<365?7:11), gap=radius()+6;
    ctx.save(); ctx.font=`600 ${size}px Consolas,monospace`; ctx.textBaseline='middle'; ctx.textAlign='center';
    stars.forEach((p,i)=>{
      if ((!labels && i!==hover && i!==pinned) || (caught.has(i) && !reviewing)) return;
      const text=labelFor(p), width=ctx.measureText(text).width+(w<365?9:15), x=X(p.x), y=Y(p.y);
      if (x<0 || y<0 || x>w || y>h) return;
      let left=clamp(x-width/2,3,w-width-3), top=clamp(y-gap-height,4,h-height-4);
      placement: for (let j=0;j<14;j++) {
        const offset=gap+Math.floor(j/2)*(height+4);
        const test=j%2 ? y+offset : y-offset-height;
        if (test<4 || test+height>h-4) continue;
        for (const shift of [0,-.35,.35,-.7,.7,-1,1]) {
          const l=clamp(x+(shift-.5)*width,3,w-width-3);
          if (occupied.some(q=>l<q.r+3 && l+width>q.l-3 && test<q.b+3 && test+height>q.t-3)) continue;
          if (stars.some(q=>Math.abs(X(q.x)-l-width/2)<width/2+radius() && Math.abs(Y(q.y)-test-height/2)<height/2+radius())) continue;
          left=l; top=test; break placement;
        }
      }
      occupied.push({l:left,r:left+width,t:top,b:top+height});
      ctx.lineWidth=1; ctx.strokeStyle='#ead198a0'; ctx.beginPath(); ctx.moveTo(x,y+(top<y?-1:1)*radius());
      ctx.lineTo(left+width/2,top<y ? top+height : top); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(left,top,width,height,7); ctx.fillStyle='#0b102aec'; ctx.fill();
      ctx.strokeStyle='#ffe39769'; ctx.stroke(); ctx.fillStyle='#fff0bf'; ctx.fillText(text,left+width/2,top+height/2+1);
    });
    ctx.restore();
  }
  function paint(now) {
    ctx.clearRect(0,0,w,h);
    if (!shot && spawn) {
      if (!resting.length) dropGuide();
      for (const p of resting) Art.marble(ctx,X(p.x),Y(p.y),ballSize(),p.angle);
    }
    const phase=motionEnabled() ? now/620 : 0;
    stars.forEach((p,i)=>{
      Art.star(ctx,X(p.x),Y(p.y),radius(),phase+i*1.7,caught.has(i) && !reviewing);
    });
    if (shot) drawShot();
    if (effects.length) drawBursts(now);
    if (!shot && (labels || pinned>=0 || pointer)) drawLabels();
  }
  function frame(now) {
    request=0;
    if (!w || !h) return;
    const paused=byId('popup').open;
    if (shot && !paused) {
      shot.time+=Math.min(.06,Math.max(0,now-last)/1000);
      while (shot.pending.length && shot.pending[0].time<=shot.time+1e-6) {
        const {index}=shot.pending.shift();
        caught.add(index);
        const final=caught.size===stars.length;
        if (motionEnabled()) effects.push({time:now,point:stars[index],final,life:final ? 1250 : 640});
        shot.collect(caught.size);
      }
      if (shot.time>=shot.duration) {
        const {finish}=shot;
        jumps=shot.jumps;
        resting=shot.balls.filter(b=>b.stuck || (b.end>shot.time && b.frames.at(-1).rail)).map(b=>b.at(shot.time));
        if (jumps.length) mapDirty=true;
        shot=null; moving=true;
        finish(caught.size,resting.length);
      }
    }
    last=now;
    if (mapDirty || moving || shot || effects.length || (motionEnabled() && now-painted>33)) {
      if (mapDirty) paintMap();
      paint(now); moving=false; painted=now;
    }
    if (shot || effects.length || motionEnabled()) schedule();
  }
  function clear() {
    if (jumps.length) { jumps=[]; mapDirty=true; }
    shot=null; effects=[]; resting=[]; caught.clear(); moving=true; reviewing=false;
    schedule();
  }
  function board(data,isSweep,index) {
    if (!w || !h) resize();
    stars=data.stars; fixtures=data.fixtures||[]; spawn=isSweep ? null : data.spawn; theme=isSweep?5:Math.floor(index/10);
    backgroundDirty=true; clear(); home();
    const intro=isSweep ? 'Sweep the graph.' : `${Motion.count} marbles launch from ${labelFor(spawn)}.`;
    canvas.setAttribute('aria-label',`${intro} Collect all stars: ${stars.map(labelFor).join('; ')}. Drag to pan, scroll to zoom, press 0 to re-center.`);
  }
  function play(sequence,collect,finish) {
    clear(); pointAt(null); last=performance.now();
    const pending=sequence.hits.map((time,index)=>({time,index})).sort((a,b)=>a.time-b.time);
    shot={...sequence,collect,finish,time:0,pending};
  }
  function review(sequence) {
    reviewing=true; resting=[];
    jumps=sequence.balls.slice(0,2).map(b=>b.trail(sequence.duration));
    invalidate();
  }
  function zoom(factor,x=w/2,y=h/2) {
    const focus=world(x,y);
    camera.zoom=clamp(camera.zoom*factor,.1,16);
    camera.x=focus.x-(x-w/2)/(base*camera.zoom);
    camera.y=focus.y+(y-h/2)/(base*camera.zoom);
    invalidate();
  }
  function pan(dx,dy) {
    camera.x-=dx/s; camera.y+=dy/s;
    invalidate();
  }
  const local=e=>{
    const rect=canvas.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  };
  function center() {
    const [a,b]=fingers.values();
    if (!b) return {...a,length:0};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function pointAt(p) {
    pointer=p;
    const hit=p && starAt(p);
    const q=p && (hit>=0 ? stars[hit] : world(p.x,p.y));
    byId('pointer-readout').textContent=q ? `x: ${formatNumber(q.x)}   y: ${formatNumber(q.y)}` : '';
    moving=true; schedule();
  }
  canvas.addEventListener('pointerdown',e=>{
    if (e.button!==0 || shot) return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,local(e)); drag=fingers.size>1;
    canvas.classList.add('panning');
  });
  canvas.addEventListener('pointermove',e=>{
    if (shot) return;
    const p=local(e);
    if (fingers.has(e.pointerId)) {
      const before=center(), prev=fingers.get(e.pointerId);
      if (!drag && Math.hypot(p.x-prev.x,p.y-prev.y)<3) return;
      drag=true; fingers.set(e.pointerId,p);
      const after=center();
      if (before.length && after.length) zoom(after.length/before.length,before.x,before.y);
      pan(after.x-before.x,after.y-before.y);
    }
    pointAt(p);
  });
  function endTouch(e) {
    if (!fingers.delete(e.pointerId)) return;
    if (!drag && e.type==='pointerup') {
      const hit=starAt(local(e)); pinned=pinned===hit ? -1 : hit;
    }
    if (!fingers.size) {
      canvas.classList.remove('panning');
      if (e.pointerType!=='mouse') pointAt(null);
    }
  }
  canvas.addEventListener('pointerup',endTouch);
  canvas.addEventListener('pointercancel',endTouch);
  canvas.addEventListener('lostpointercapture',endTouch);
  canvas.addEventListener('pointerleave',()=>pointAt(null));
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const p=local(e);
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode ? 18 : 1),-300,300)*.0018),p.x,p.y);
    pointAt(p);
  },{passive:false});
  canvas.addEventListener('dblclick',home);
  canvas.addEventListener('keydown',e=>{
    const actions={ArrowLeft:()=>pan(48,0),ArrowRight:()=>pan(-48,0),ArrowUp:()=>pan(0,48),
      ArrowDown:()=>pan(0,-48),'+':()=>zoom(1.25),'=':()=>zoom(1.25),'-':()=>zoom(.8),'0':home};
    if (Object.hasOwn(actions,e.key)) { e.preventDefault(); actions[e.key](); }
  });
  byId('zoom-in').onclick=()=>zoom(1.3);
  byId('zoom-out').onclick=()=>zoom(1/1.3);
  byId('fit-view').onclick=home;
  new ResizeObserver(resize).observe(canvas);
  reduced.addEventListener('change',()=>{ moving=true; schedule(); });
  resize();
  return {
    board,home,play,clear,review,
    get playing(){return !!shot;},
    setCurves(list) { equations=list; invalidate(); },
    preferences(game) {
      labels=game.coords; animate=game.animate; showTrails=game.trails;
      if (viewScale!==game.scale) { viewScale=game.scale; resize(); home(); }
      else invalidate();
    }
  };
})();
