"use strict";
const Art = (() => {
  const full=Math.PI*2;
  function gradient(g,...colors) {
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  }
  function disc(ctx,x,y,r,color) {
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(x,y,r,0,full); ctx.fill();
  }
  function glow(ctx,x,y,rx,ry,color) {
    ctx.save(); ctx.translate(x,y); ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color); g.addColorStop(1,'transparent');
    ctx.fillStyle=g; ctx.fillRect(-1,-1,2,2); ctx.restore();
  }
  function glint(ctx,x,y,size,color) {
    ctx.beginPath(); ctx.moveTo(x,y-size);
    ctx.quadraticCurveTo(x+size*.1,y-size*.1,x+size*.8,y);
    ctx.quadraticCurveTo(x+size*.1,y+size*.1,x,y+size);
    ctx.quadraticCurveTo(x-size*.1,y+size*.1,x-size*.8,y);
    ctx.quadraticCurveTo(x-size*.1,y-size*.1,x,y-size);
    ctx.fillStyle=color; ctx.fill();
  }
  function planet(ctx,x,y,r,hue) {
    ctx.save();
    ctx.translate(x,y); ctx.rotate(-.36); ctx.scale(r,r);
    glow(ctx,0,0,2.6,2.4,`hsla(${hue},95%,72%,.18)`);
    const ring=(front,rx,thickness,color)=>{
      ctx.beginPath();
      ctx.ellipse(0,0,rx,rx*.22,0,front?0:Math.PI,front?Math.PI:full);
      ctx.strokeStyle=color; ctx.lineWidth=thickness; ctx.stroke();
    };
    const rings=front=>{
      ring(front,1.77,.03,`hsla(${hue+17},95%,82%,.55)`);
      ring(front,1.57,.21,gradient(ctx.createLinearGradient(-1.7,0,1.7,0),
        `hsla(${hue+5},92%,79%,.79)`,`hsla(${hue+16},97%,80%,.9)`,`hsla(${hue-4},81%,72%,.48)`));
      ring(front,1.37,.048,`hsla(${hue+6},74%,86%,.63)`);
    };
    rings(false);
    ctx.save(); ctx.beginPath(); ctx.arc(0,0,1,0,full); ctx.clip();
    const surface=gradient(ctx.createLinearGradient(-.3,-1,.2,.8),
      `hsl(${hue+11},80%,81%)`,`hsl(${hue+4},65%,62%)`,`hsl(${hue},51%,43%)`,`hsl(${hue-4},46%,26%)`);
    ctx.fillStyle=surface; ctx.fillRect(-1,-1,2,2);
    for (const [v,width,color] of [[-.84,.035,'#ffe2fd4d'],[-.61,.13,'#c7aaff3b'],[-.49,.025,'#ffd8ff40'],
      [-.32,.09,'#5350a824'],[-.14,.06,'#edd4ff29'],[.12,.19,'#bfaaff2b'],[.58,.045,'#cebaff2b']]) {
      ctx.beginPath(); ctx.moveTo(-1,v-.12); ctx.quadraticCurveTo(0,v+.25,1,v-.12);
      ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
    }
    const shadow=ctx.createRadialGradient(-.57,-.84,.43,-.48,-.68,1.68);
    shadow.addColorStop(0,'#17144400'); shadow.addColorStop(.57,'#211b5060'); shadow.addColorStop(1,'#120f3e9e');
    ctx.fillStyle=shadow; ctx.fillRect(-1,-1,2,2);
    ctx.strokeStyle='#e3dfff54'; ctx.lineWidth=.035; ctx.beginPath(); ctx.arc(0,0,.98,Math.PI,5.36); ctx.stroke();
    ctx.restore(); rings(true);
    disc(ctx,-1.55,-1.08,.135,gradient(ctx.createLinearGradient(-1.58,-1.2,-1.52,-.96),'#d3cbff','#7b70c1','#37356c'));
    ctx.restore();
  }
  function landscape(ctx,w,h,hue) {
    const paths=[
      'M0 642 43 661 86 648 145 685 190 666 222 680 254 665 333 704 390 694 425 707 503 684 550 702 603 719 662 700 698 709 782 688 810 694 854 662 884 668 934 650 960 665 1004 648 1050 665 1091 641 1160 647 1200 625V800H0Z',
      'M0 678 41 687 107 710 163 701 229 732 276 703 350 732 397 718 430 728 490 738 534 753 597 737 648 754 708 749 765 719 800 721 883 698 946 714 996 685 1043 692 1100 668 1125 677 1200 653V800H0Z',
      'M0 698 61 710 96 731 131 737 186 765 247 741 287 753 331 748 387 766 415 762 513 781 586 770 693 784 739 759 801 754 843 733 874 740 915 730 945 752 990 737 1037 723 1095 733 1137 712 1200 692V800H0Z',
      'M0 717 42 727 81 756 110 762 169 778 206 774 262 789 304 781 367 789 423 795 490 786 541 797 647 800 736 783 811 784 895 768 934 770 985 763 1044 750 1082 752 1111 739 1162 727 1200 732V800H0Z'
    ];
    ctx.save(); ctx.scale(w/1200,h/800);
    for (let i=0;i<paths.length;i++) {
      const light=[35,26,19,12][i];
      ctx.fillStyle=gradient(ctx.createLinearGradient(0,648,0,800),
        `hsl(${hue},48%,${light}%)`,`hsl(${hue-11},49%,${light-6}%)`);
      ctx.fill(new Path2D(paths[i]));
      if (i===0) {
        ctx.fillStyle='#b5aaff17';
        ctx.fill(new Path2D('M254 665 242 683 214 702 230 688 222 680ZM503 684 481 714 481 701 444 726 425 707ZM934 650 918 679 898 681 866 695 884 668ZM1091 641 1082 657 1051 677 1050 665Z'));
      }
      if (i===1) {
        ctx.fillStyle='#baaaff14';
        ctx.fill(new Path2D('M276 703 252 739 246 741 229 732ZM883 698 873 709 867 708 839 726 800 721ZM1100 668 1084 698 1043 692Z'));
      }
    }
    ctx.restore();
  }
  function space(ctx,w,h,theme) {
    const rng=Campaign.random(776+theme*126), hue=[249,193,273,228,313,212][theme];
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#10162f'); sky.addColorStop(.52,'#182047');
    sky.addColorStop(.78,`hsl(${hue-4},49%,25%)`);
    sky.addColorStop(.97,`hsl(${hue+10},48%,49%)`); sky.addColorStop(1,'#352769');
    ctx.fillStyle=sky; ctx.fillRect(0,0,w,h);
    glow(ctx,w*.21,h*.37,w*.62,h*.64,'#34388950');
    glow(ctx,w*.77,h*.57,w*.62,h*.51,`hsla(${hue+15},70%,50%,.22)`);
    glow(ctx,w*.68,h*.9,w*.47,h*.25,`hsla(${hue+28},80%,70%,.31)`);
    glow(ctx,w*.08,h*.86,w*.4,h*.28,'#477aea33');
    for (let i=0;i<w*h/2650;i++) {
      const x=rng()*w, y=rng()*h, radius=.35+rng()**3*1.15;
      ctx.globalAlpha=.24+.6*rng();
      disc(ctx,x,y,radius,i%3===0 ? '#b8c4ff' : '#fff4fa');
      if (i%19===0) {
        glow(ctx,x,y,8,8,'#b6b2ff44');
        glint(ctx,x,y,radius+2+rng()*2,'#c7ddff');
      }
    }
    ctx.globalAlpha=1;
    for (const [u,v,length] of [[.34,.14,.081],[.13,.66,.046],[.68,.285,.045],[.91,.57,.038]]) {
      const x=w*u,y=h*v,len=w*length;
      ctx.beginPath(); ctx.moveTo(x+len,y-len*.53); ctx.lineTo(x,y);
      ctx.strokeStyle=gradient(ctx.createLinearGradient(x+len,y-len*.53,x,y),'#85abff00','#94a9ff82');
      ctx.lineWidth=1.3; ctx.stroke(); disc(ctx,x,y,1.3,'#cecdffab');
    }
    ctx.globalAlpha=.72;
    planet(ctx,w*.817,h*.181,Math.min(w*.059,h*.067),theme===0 ? 253 : hue);
    ctx.globalAlpha=1;
    landscape(ctx,w,h,hue);
  }
  const shape=(()=>{
    const corners=Array.from({length:10},(_,i)=>{
      const angle=i*Math.PI/5-Math.PI/2, radius=i%2 ? .54 : 1.07;
      return {x:Math.cos(angle)*radius,y:Math.sin(angle)*radius};
    });
    const path=new Path2D();
    for (let i=0;i<10;i++) {
      const a=corners[(i+9)%10], b=corners[i], c=corners[(i+1)%10], f=i%2 ? .12 : .235;
      path[i ? 'lineTo' : 'moveTo'](b.x+(a.x-b.x)*f,b.y+(a.y-b.y)*f);
      path.quadraticCurveTo(b.x,b.y,b.x+(c.x-b.x)*f,b.y+(c.y-b.y)*f);
    }
    path.closePath();
    return path;
  })();
  function star(ctx,x,y,r,phase,taken) {
    ctx.save(); ctx.translate(x,y); ctx.scale(r,r);
    if (taken) {
      ctx.scale(.7,.7); ctx.strokeStyle='#fff0b164'; ctx.lineWidth=.095; ctx.stroke(shape); ctx.restore();
      return;
    }
    const pulse=Math.sin(phase);
    glow(ctx,0,0,2.35+pulse*.15,2.35+pulse*.15,'#ffb7286e');
    glow(ctx,0,0,1.25,1.25,'#ffd74c72');
    ctx.rotate(pulse*.05);
    ctx.translate(0,.085); ctx.lineJoin='round'; ctx.lineWidth=.115; ctx.strokeStyle='#d97620'; ctx.stroke(shape);
    ctx.fillStyle='#e9831c'; ctx.fill(shape);
    ctx.translate(0,-.085);
    ctx.fillStyle=gradient(ctx.createLinearGradient(-.08,-.92,.12,.91),'#fff7a8','#ffe34f','#ffad1f');
    ctx.fill(shape); ctx.lineWidth=.073; ctx.strokeStyle='#ffef8e'; ctx.stroke(shape);
    ctx.beginPath(); ctx.moveTo(-.72,-.22); ctx.lineTo(-.19,-.31); ctx.lineTo(-.03,-.72);
    ctx.lineTo(-.03,-.12); ctx.closePath(); ctx.fillStyle='#fffdd6ac'; ctx.fill();
    glint(ctx,.91,-.73,.16+.09*pulse,'#fff7bb');
    glint(ctx,-.88,.47,.115-.055*pulse,'#ffe273');
    ctx.restore();
  }
  function marble(ctx,x,y,r,angle=0) {
    ctx.save(); ctx.translate(x,y); ctx.scale(r,r);
    glow(ctx,0,0,2.7,2.7,'#ff629970');
    disc(ctx,0,.07,1.095,'#712456');
    const ball=ctx.createRadialGradient(-.37,-.51,.04,-.05,-.19,1.23);
    ball.addColorStop(0,'#ffeced'); ball.addColorStop(.24,'#ff8294'); ball.addColorStop(.56,'#ff467e');
    ball.addColorStop(.85,'#c91e64'); ball.addColorStop(1,'#ff649b');
    disc(ctx,0,0,1,ball); ctx.strokeStyle='#ffc3ce'; ctx.lineWidth=.079; ctx.stroke();
    ctx.save(); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(-.91,-.25); ctx.bezierCurveTo(-.3,.36,.5,-.4,.91,.28);
    ctx.lineWidth=.25; ctx.strokeStyle='#ffceddde'; ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.ellipse(-.35,-.49,.31,.17,-.55,0,full); ctx.fillStyle='#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(0,-.02,.77,.15,1.15); ctx.strokeStyle='#ffabd192'; ctx.lineWidth=.09; ctx.lineCap='round'; ctx.stroke();
    ctx.restore();
  }
  return {space,disc,star,marble,glint,gradient,glow};
})();
