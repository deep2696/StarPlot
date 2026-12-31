"use strict";
const Plotter = (() => {
  const defaults = {a:1, b:0, c:0, d:1, h:0, k:0, m:1, n:2, p:1, q:1, s:1, u:1, v:1, w:1};
  const constants = {pi:Math.PI, tau:2*Math.PI, e:Math.E};
  const unary = {
    abs:Math.abs, sqrt:Math.sqrt, cbrt:Math.cbrt, exp:Math.exp, ln:Math.log,
    log2:Math.log2, log10:Math.log10, sin:Math.sin, cos:Math.cos, tan:Math.tan,
    asin:Math.asin, acos:Math.acos, atan:Math.atan, arcsin:Math.asin, arccos:Math.acos,
    arctan:Math.atan, sinh:Math.sinh, cosh:Math.cosh, tanh:Math.tanh,
    asinh:Math.asinh, acosh:Math.acosh, atanh:Math.atanh,
    sec:x=>1/Math.cos(x), csc:x=>1/Math.sin(x), cot:x=>1/Math.tan(x),
    floor:Math.floor, ceil:Math.ceil, round:Math.round, sign:Math.sign, sgn:Math.sign,
    trunc:Math.trunc, sinc:x=>x===0 ? 1 : Math.sin(x)/x
  };
  const binary = {
    pow:Math.pow, atan2:Math.atan2, mod:(x,n)=>x-n*Math.floor(x/n),
    root:(x,n)=>x<0 && Math.abs(n%2)===1 ? -Math.pow(-x,1/n) : Math.pow(x,1/n)
  };
  const variadic = {min:Math.min, max:Math.max, hypot:Math.hypot};
  const compares = {
    '<':(a,b)=>a<b, '<=':(a,b)=>a<=b, '>':(a,b)=>a>b, '>=':(a,b)=>a>=b,
    '=':(a,b)=>a===b, '!=':(a,b)=>a!==b
  };
  const words = [...Object.keys(unary), ...Object.keys(binary), ...Object.keys(variadic),
    'theta','log','pi','tau'].sort((a,b)=>b.length-a.length);
  const symbols = {'−':'-', '–':'-', '÷':'/', '×':'*', '·':'*', 'π':'pi', 'τ':'tau',
    'θ':'t', '√':'sqrt', '≤':'<=', '≥':'>=', '²':'^2', '³':'^3', '⁴':'^4', '⁵':'^5'};
  const has = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const isFunction = key => has(unary,key) || has(binary,key) || has(variadic,key) || key==='log';
  const fail = message => { throw new SyntaxError(message); };

  function tokenize(text) {
    const s = text.toLowerCase().replace(/[−–÷×·πτθ√≤≥²³⁴⁵]/g, c=>symbols[c])
      .replace(/\*\*/g,'^').replace(/==/g,'=').replace(/\[/g,'(').replace(/\]/g,')');
    const tokens = [];
    for (let i=0; i<s.length;) {
      if (tokens.length>180) fail('Try splitting this into shorter equations.');
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.]/.test(c)) {
        const number = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/.exec(s.slice(i));
        if (!number || s[i+number[0].length]==='.') fail('Check the decimal point.');
        if (['x','y','t',')'].includes(tokens.at(-1)) && !/\s/.test(s[i-1]) &&
            /^[1-9]\d*$/.test(number[0])) tokens.push('^');
        tokens.push(Number(number[0]));
        i+=number[0].length;
      } else if (/[a-z]/.test(c)) {
        const word = words.find(name=>s.startsWith(name,i)) || c;
        tokens.push(word==='theta' ? 't' : word);
        i+=word.length;
      } else if ('<>!'.includes(c) && s[i+1]==='=') {
        tokens.push(c+'='); i+=2;
      } else if ('+-*/%^()|,{}:!<>='.includes(c)) {
        tokens.push(c); i++;
      } else fail(`Unexpected “${c}”. Use the math keys for symbols.`);
    }
    return tokens;
  }

  function split(tokens, delimiters) {
    const parts = [[]], ops = [];
    let depth = 0;
    for (const token of tokens) {
      if (token==='(' || token==='{') depth++;
      if (token===')' || token==='}') depth--;
      if (!depth && delimiters.includes(token)) {
        ops.push(token); parts.push([]);
      } else parts[parts.length-1].push(token);
    }
    return {parts,ops};
  }

  function factorial(n) {
    if (!Number.isInteger(n) || n<0 || n>170) return NaN;
    let v=1;
    for (let i=2; i<=n; i++) v*=i;
    return v;
  }

  // Compile only the math grammar, never JavaScript from the input.
  function expression(tokens, params, names) {
    let pos=0, mask=0, bars=0;
    const peek = () => tokens[pos];
    function take(token) {
      if (peek()!==token) return false;
      pos++;
      return true;
    }
    const need = token => { if (!take(token)) fail(`Expected “${token}”.`); };
    const apply = (op, left, right) => (x,y,t)=>op(left(x,y,t),right(x,y,t));
    const map = (fn,arg) => (x,y,t)=>fn(arg(x,y,t));
    function condition() {
      const terms = [sum()], tests = [];
      while (has(compares,peek())) {
        tests.push(compares[tokens[pos++]]);
        terms.push(sum());
      }
      if (!tests.length) fail('Use a comparison such as x < 3.');
      return (x,y,t)=>{
        let a=terms[0](x,y,t);
        for (let i=0; i<tests.length; i++) {
          const b=terms[i+1](x,y,t);
          if (!tests[i](a,b)) return false;
          a=b;
        }
        return true;
      };
    }
    function atom() {
      const key = peek();
      if (key===undefined) fail('Finish the expression.');
      if (take('(')) {
        const value = sum();
        need(')');
        return value;
      }
      if (take('|')) {
        bars++;
        const value=sum();
        bars--;
        need('|');
        return map(Math.abs,value);
      }
      if (take('{')) {
        const cases=[];
        do {
          const test = condition();
          need(':');
          cases.push([test,sum()]);
        } while (take(','));
        need('}');
        return (x,y,t)=>{
          for (const [test,value] of cases) if (test(x,y,t)) return value(x,y,t);
          return NaN;
        };
      }
      pos++;
      if (typeof key==='number') return ()=>key;
      if (key==='x') { mask|=1; return x=>x; }
      if (key==='y') { mask|=2; return (x,y)=>y; }
      if (key==='t') { mask|=4; return (x,y,t)=>t; }
      if (has(constants,key)) return ()=>constants[key];
      if (has(defaults,key)) {
        names.add(key);
        if (!Number.isFinite(params[key])) params[key]=defaults[key];
        return ()=>params[key];
      }
      if (isFunction(key)) {
        const power=has(unary,key) && take('^') ? signed() : null;
        const args=[];
        if (take('(')) {
          do { args.push(sum()); } while (take(','));
          need(')');
        } else if (has(unary,key) || key==='log') args.push(product(true));
        else fail(`Use parentheses after ${key}.`);
        if (key==='log' && args.length===1) return map(Math.log10,args[0]);
        if (key==='log' && args.length===2) return apply((a,b)=>Math.log(a)/Math.log(b),...args);
        if (has(unary,key) && args.length===1) {
          const value=map(unary[key],args[0]);
          return power ? apply(Math.pow,value,power) : value;
        }
        if (has(binary,key) && args.length===2) return apply(binary[key],...args);
        if (has(variadic,key) && args.length>=2) {
          return (x,y,t)=>variadic[key](...args.map(fn=>fn(x,y,t)));
        }
        fail(`Check how many inputs ${key} takes.`);
      }
      fail(`Unexpected “${key}”. Check the expression.`);
    }
    function signed() {
      if (take('+')) return signed();
      if (take('-')) return map(x=>-x,signed());
      let value=atom();
      while (take('!')) value=map(factorial,value);
      if (take('^')) value=apply(Math.pow,value,signed());
      return value;
    }
    function product(inArgument=false) {
      let value=signed();
      for (;;) {
        const next=peek();
        const adjacent=next==='(' || (next==='|' && !bars) ||
          typeof next==='number' || (next && /^[a-z]/.test(next));
        // In sin 2x cos x, only 2x belongs to sin.
        if (inArgument && (!adjacent || isFunction(next))) return value;
        if (take('/')) value=apply((a,b)=>a/b,value,signed());
        else if (take('%')) value=apply((a,b)=>a%b,value,signed());
        else if (take('*') || adjacent) {
          value=apply((a,b)=>a*b,value,signed());
        } else return value;
      }
    }
    function sum() {
      let value=product();
      for (;;) {
        if (take('+')) value=apply((a,b)=>a+b,value,product());
        else if (take('-')) value=apply((a,b)=>a-b,value,product());
        else return value;
      }
    }
    const fn=sum();
    if (pos!==tokens.length) fail(`Check “${peek()}” and the parentheses.`);
    return {fn,mask};
  }

  function compile(text, params={}) {
    const names=new Set(), tests=[], bounds=[];
    const read = tokens=>expression(tokens,params,names);
    let tokens=tokenize(text);
    if (!tokens.length) fail('Enter an equation.');
    if (/^[fg]\(x\)=$/.test(tokens.slice(0,5).join(''))) tokens=['y','=',...tokens.slice(5)];
    while (tokens.at(-1)==='}') {
      const i=tokens.lastIndexOf('{');
      if (i<0) fail('Missing opening brace.');
      if (!i || tokens.slice(i).includes(':')) break;
      for (const limit of split(tokens.slice(i+1,-1),[',']).parts) {
        const {parts,ops}=split(limit,Object.keys(compares));
        if (!ops.length) fail('Use a restriction like {x < 2}.');
        const terms=parts.map(read);
        bounds.push({parts,ops,terms});
        for (let j=0;j<ops.length;j++) {
          const check=compares[ops[j]], a=terms[j].fn, b=terms[j+1].fn;
          tests.push((x,y,t)=>check(a(x,y,t),b(x,y,t)));
        }
      }
      tokens=tokens.slice(0,i);
    }
    const valid=(x,y,t)=>tests.every(test=>test(x,y,t));
    const finish = model=>{
      if (!model.point && bounds.some(({terms})=>terms.some(a=>a.mask&4))) {
        fail('Use t in a polar or parametric curve.');
      }
      const range=(axis='t')=>{
        let lo=-Infinity, hi=Infinity;
        for (const {parts,ops,terms} of bounds) {
          for (let i=0;i<ops.length;i++) {
            const left=parts[i].length===1 && parts[i][0]===axis;
            const right=parts[i+1].length===1 && parts[i+1][0]===axis;
            const bound=terms[left ? i+1 : i];
            if (left===right || bound.mask || !/[<>]/.test(ops[i])) continue;
            if ((ops[i][0]==='<')===left) hi=Math.min(hi,bound.fn());
            else lo=Math.max(lo,bound.fn());
          }
        }
        if (axis!=='t') return [lo,hi];
        return [Number.isFinite(lo)?lo:0, Number.isFinite(hi)?hi:2*Math.PI];
      };
      return {...model,valid,range,variables:[...names]};
    };
    const {parts,ops}=split(tokens,['=','<','>','<=','>=']);
    if (ops.length>1) fail('Keep one relation per row. Put limits in {braces}.');
    const op=ops[0], lhs=parts[0], rhs=parts[1];
    if (op==='=' && lhs.length===1 && lhs[0]==='r') {
      const radius=read(rhs);
      if (radius.mask&3) fail('Use t or θ for the angle.');
      return finish({kind:'polar',point:t=>{
        const r=radius.fn(0,0,t);
        return {x:r*Math.cos(t),y:r*Math.sin(t)};
      }});
    }
    if (!op && tokens[0]==='(' && tokens.at(-1)===')') {
      const pair=split(tokens.slice(1,-1),[',']).parts;
      if (pair.length===2) {
        const [a,b]=pair.map(read);
        if ((a.mask|b.mask)&3) fail('Use t inside a parametric pair.');
        return finish({kind:'parametric',point:t=>({x:a.fn(0,0,t),y:b.fn(0,0,t)})});
      }
    }
    const a=read(lhs), b=op ? read(rhs) : {fn:()=>0, mask:0};
    if ((a.mask|b.mask)&4) fail('Use t in a pair (x(t), y(t)) or in r = …');
    if (!op && !(a.mask&2)) return finish({kind:'y',fn:a.fn});
    if (op==='=') {
      for (const [axis,other] of [[lhs,b],[rhs,a]]) {
        if (axis.length!==1) continue;
        if (axis[0]==='y' && !(other.mask&2)) return finish({kind:'y',fn:other.fn});
        if (axis[0]==='x' && !(other.mask&1)) return finish({kind:'x',fn:other.fn});
      }
    }
    if (!(a.mask|b.mask) && op==='=') fail('Include x or y to make a curve.');
    return finish({kind:'implicit',fn:(x,y)=>a.fn(x,y)-b.fn(x,y),
      shade:op && op!=='=' ? compares[op] : null, dashed:op==='<' || op==='>'});
  }

  function clip(a,b,box) {
    let lo=0, hi=1;
    const dx=b.x-a.x, dy=b.y-a.y;
    for (const [v,d,min,max] of [[a.x,dx,box.l,box.r],[a.y,dy,box.b,box.t]]) {
      if (!d) { if (v<min || v>max) return null; continue; }
      const p=(min-v)/d, q=(max-v)/d;
      lo=Math.max(lo,Math.min(p,q)); hi=Math.min(hi,Math.max(p,q));
      if (hi<=lo) return null;
    }
    const at=t=>({x:a.x+t*dx,y:a.y+t*dy});
    return [lo ? at(lo) : a, hi<1 ? at(hi) : b];
  }

  function domain(model) {
    const [l,r]=model.range('x'), [b,t]=model.range('y');
    return {l,r,b,t};
  }

  function curves(model,box,scale) {
    const lines=[], vertical=model.kind==='x';
    const [start,end]=model.point ? model.range() : vertical ? [box.b,box.t] : [box.l,box.r];
    if (!(end>start) || !Number.isFinite(end-start)) return lines;
    const count=model.point ? 1440 : Math.min(3600,Math.max(240,Math.ceil((end-start)*scale)));
    const limits=domain(model), limited=Object.values(limits).some(Number.isFinite);
    let budget=20000;
    const point=t=>model.point ? model.point(t) : vertical ?
      {x:model.fn(0,t),y:t} : {x:t,y:model.fn(t,0)};
    const finite=p=>Number.isFinite(p.x) && Number.isFinite(p.y);
    function sample(t) {
      const pt=point(t);
      return finite(pt) && model.valid(pt.x,pt.y,t) ? pt : null;
    }
    function connect(t0,a,t1,b,depth) {
      if (!a && !b) {
        // A short track can lie wholly between two rejected samples.
        if (!limited || depth>=12) return;
        const p=point(t0), q=point(t1);
        if (!finite(p) || !finite(q)) return;
        const span=clip(p,q,limits);
        if (!span || (span[0]===p && span[1]===q && !sample((t0+t1)/2))) return;
      }
      if (budget--<=0) fail('Too many bends. Simplify the curve or narrow its domain.');
      if (!a || !b || scale*Math.max(Math.abs(b.x-a.x),Math.abs(b.y-a.y))>2) {
        const tm=(t0+t1)/2, mid=sample(tm);
        const jump=!a || !b || !mid || scale*Math.max(Math.abs(mid.x-(a.x+b.x)/2),
          Math.abs(mid.y-(a.y+b.y)/2))>0.32;
        if (jump) {
          if (depth>=12 || (a && b && mid && (
            Math.min(a.y,b.y,mid.y)>box.t || Math.max(a.y,b.y,mid.y)<box.b ||
            Math.min(a.x,b.x,mid.x)>box.r || Math.max(a.x,b.x,mid.x)<box.l))) return;
          connect(t0,a,tm,mid,depth+1); connect(tm,mid,t1,b,depth+1);
          return;
        }
      }
      const segment=clip(a,b,box);
      if (!segment) return;
      const [p,q]=segment, last=lines.at(-1), tail=last?.at(-1);
      if (tail && Math.abs(tail.x-p.x)<1e-9 && Math.abs(tail.y-p.y)<1e-9) last.push(q);
      else lines.push(segment);
    }
    let t=start, pt=sample(t);
    for (let i=1;i<=count;i++) {
      const next=start+(end-start)*i/count, q=sample(next);
      connect(t,pt,next,q,0);
      t=next; pt=q;
    }
    return lines;
  }

  // March shared cell edges so a contour is one continuous rail, including closed loops.
  function contours(model,box,scale) {
    const {l:xmin,r:xmax,b:ymin,t:ymax}=domain(model);
    box={l:Math.max(box.l,xmin),r:Math.min(box.r,xmax),
      b:Math.max(box.b,ymin),t:Math.min(box.t,ymax)};
    if (!(box.l<box.r && box.b<box.t)) return {lines:[],bands:[]};
    const xs=[xmin,xmax].filter(x=>x>=box.l && x<=box.r);
    const ys=[ymin,ymax].filter(y=>y>=box.b && y<=box.t);
    function cells(lo,hi,cap,cuts,at) {
      const count=Math.max(48,Math.min(cap,Math.ceil((hi-lo)*scale/4)));
      // Two crossings on one cell edge can hide a near-tangent arc.
      const steps=Math.min(Math.floor(1440/count),Math.ceil((hi-lo)/count/.02));
      if (steps<2) return count;
      for (const cut of cuts) {
        let neg=at(lo,cut)<0, last=-1;
        for (let k=1;k<=count*steps;k++) {
          const sign=at(lo+(hi-lo)*k/(count*steps),cut)<0;
          if (sign===neg) continue;
          const cell=Math.floor((k-1)/steps);
          if (cell===last) return count*steps;
          neg=sign; last=cell;
        }
      }
      return count;
    }
    const nx=cells(box.l,box.r,420,ys,model.fn);
    const ny=cells(box.b,box.t,360,xs,(y,x)=>model.fn(x,y));
    const dx=(box.r-box.l)/nx, dy=(box.t-box.b)/ny, stride=nx+1;
    const field=new Float64Array(stride*(ny+1)), nodes=new Map(), bands=[], lines=[];
    const xAt=i=>i===nx ? box.r : box.l+i*dx, yAt=j=>j===ny ? box.t : box.b+j*dy;
    for (let j=0;j<=ny;j++) {
      let left=null;
      for (let i=0;i<=nx;i++) {
        const x=xAt(i), y=yAt(j), value=model.fn(x,y);
        field[j*stride+i]=value;
        if (model.shade) {
          const inside=Number.isFinite(value) && model.shade(value,0) && model.valid(x,y);
          if (inside && left===null) left=Math.max(xmin,x-dx/2);
          if (left!==null && (!inside || i===nx)) {
            const height=(j===0 && box.b===ymin) || (j===ny && box.t===ymax) ? dy/2 : dy;
            bands.push([left,Math.max(ymin,y-dy/2),Math.min(xmax-left,x-left+(inside ? dx/2 : -dx/2)),height]);
            left=null;
          }
        }
      }
    }
    function edge(id,i,j,vertical) {
      if (nodes.has(id)) return nodes.get(id);
      const k=j*stride+i;
      let a=field[k], b=field[k+(vertical ? stride : 1)];
      if ((a<0)===(b<0) || !Number.isFinite(a) || !Number.isFinite(b)) return null;
      let lo=0, hi=1, pt;
      const residual=Math.max(Math.abs(a),Math.abs(b));
      const onCut=vertical ? xs.includes(xAt(i)) : ys.includes(yAt(j));
      const iterations=onCut ? 18 : 5;
      for (let n=0;n<iterations;n++) {
        const f=onCut && a!==0 && b!==0 ? (lo+hi)/2 : lo+(hi-lo)*a/(a-b);
        pt={x:xAt(i)+(vertical ? 0 : f*dx),y:yAt(j)+(vertical ? f*dy : 0)};
        const value=model.fn(pt.x,pt.y);
        if (!Number.isFinite(value)) return null;
        if (Math.abs(value)<=residual*(onCut ? 1e-9 : .002)) break;
        if (n===iterations-1 && Math.abs(value)>residual*.2) return null;
        if ((value<0)===(a<0)) { a=value; lo=f; } else { b=value; hi=f; }
      }
      const node={pt,links:[],seen:false,inside:model.valid(pt.x,pt.y)};
      nodes.set(id,node);
      return node;
    }
    const ends=[];
    function midpoint(a,b) {
      const dx=(b.x-a.x)/2, dy=(b.y-a.y)/2, x=a.x+dx, y=a.y+dy;
      // Project the chord midpoint back onto the arc along its normal.
      const slope=(model.fn(x-dy,y+dx)-model.fn(x+dy,y-dx))/2;
      const step=model.fn(x,y)/slope;
      return Math.abs(step)<1 ? {x:x+dy*step,y:y-dx*step} : {x,y};
    }
    function cut(inside,outside) {
      for (let i=0;i<18;i++) {
        const mid=midpoint(inside,outside);
        if (model.valid(mid.x,mid.y)) inside=mid;
        else outside=mid;
      }
      const node={pt:inside,links:[],seen:false};
      ends.push(node);
      return node;
    }
    function join(a,b) {
      if (!a || !b) return;
      if (!a.inside && !b.inside) {
        const mid=midpoint(a.pt,b.pt);
        if (!model.valid(mid.x,mid.y)) return;
        a=cut(mid,a.pt); b=cut(mid,b.pt);
      } else if (!a.inside) a=cut(b.pt,a.pt);
      else if (!b.inside) b=cut(a.pt,b.pt);
      a.links.push(b); b.links.push(a);
    }
    for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) {
      const k=j*stride+i, neg=field[k]<0;
      if ((field[k+1]<0)===neg && (field[k+stride]<0)===neg && (field[k+stride+1]<0)===neg) continue;
      const bottom=edge(k*2,i,j,false), right=edge((k+1)*2+1,i+1,j,true);
      const top=edge((k+stride)*2,i,j+1,false), left=edge(k*2+1,i,j,true);
      const hits=[bottom,right,top,left].filter(Boolean);
      if (hits.length===2) join(...hits);
      if (hits.length===4) {
        if ((model.fn(xAt(i+.5),yAt(j+.5))<0)===neg) { join(bottom,right); join(top,left); }
        else { join(bottom,left); join(top,right); }
      }
    }
    function follow(first) {
      if (first.seen || !first.links.length) return;
      const line=[];
      let node=first, prev;
      while (node && !node.seen) {
        line.push(node.pt); node.seen=true;
        const next=node.links.find(n=>n!==prev);
        prev=node; node=next;
      }
      if (node===first) line.push(first.pt);
      if (line.length>1) lines.push(line);
    }
    for (const node of ends) follow(node);
    for (const node of nodes.values()) if (node.links.length===1) follow(node);
    for (const node of nodes.values()) follow(node);
    return {lines,bands};
  }
  function plot(model,box,scale) {
    return model.kind==='implicit' ? contours(model,box,scale) :
      {lines:curves(model,box,scale),bands:[]};
  }
  return {compile,plot,defaults};
})();
