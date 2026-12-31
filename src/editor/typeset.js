"use strict";
const MathLine = (() => {
  const pairs={'(':')','[':']','{':'}'};
  const superscripts={'²':'2','³':'3','⁴':'4','⁵':'5'};
  const operators={'-':'−','–':'−','*':'×','<=':'≤','>=':'≥','!=':'≠','**':'^','÷':'/'};
  const parts=/(?:\d+\.?\d*|\.\d+)(?:e[+\-−–]?\d+)?|log10|log2|atan2|[a-z]+?(?=log10|log2|atan2|[^a-z]|$)|<=|>=|!=|\*\*|./gi;
  function element(tag,cls,children=[]) {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    node.append(...children);
    return node;
  }
  function glyph(text,i,end=i+1) {
    const span=element('span','glyph');
    span.dataset.from=i; span.dataset.to=end;
    span.textContent=text;
    return span;
  }
  function letters(text,start) {
    return Array.from(text,(char,i)=>glyph(char,start+i));
  }

  // Keep source offsets on the printed symbols so editing still uses the native text selection.
  function render(source) {
    const tokens=Array.from(source.matchAll(parts),match=>({
      s:match[0],i:match.index,end:match.index+match[0].length
    }));
    let cursor=0;
    function expression(close) {
      const items=[];
      while (cursor<tokens.length) {
        const token=tokens[cursor], {s,i,end}=token, prev=items.at(-1);
        const bar=s==='|' && (close!=='|' || !items.findLast(item=>item.s!==' ')?.atom);
        if (close && (')]}'.includes(s) || (s===close && !bar))) break;
        cursor++;
        if (Object.hasOwn(pairs,s) || bar) {
          const match=bar ? '|' : pairs[s];
          const group=element('span','math-group',[glyph(s,i),...expression(match)]);
          // Close outside the expression so a power or fraction cannot consume the delimiter.
          const tail=tokens[cursor]?.s===match ? tokens[cursor++] : null;
          if (tail) group.append(glyph(tail.s,tail.i));
          if (s==='{') group.classList.add('domain');
          const fn=prev?.fn ? items.pop().node : null;
          items.push({node:fn ? element('span','',[fn,group]) : group,atom:true,
            end:tokens[cursor-1].end,shorthand:tail?.s===')' || tail?.s===']'});
          continue;
        }
        const name=s.toLowerCase(), variable=/^[xytabcdhkmnpqsuvw]+$/i.test(s);
        let node;
        if (/^log(2|10)$/.test(name)) {
          node=element('span','math-name',[...letters(s.slice(0,3),i),element('sub','',letters(s.slice(3),i+3))]);
        } else if (Object.hasOwn(operators,s)) node=glyph(operators[s],i,end);
        else node=element('span',variable?'variable':s===' '?'space':'',letters(s,i));
        const shorthand=prev?.shorthand && prev.end===i && /^[1-9]\d*$/.test(s);
        if (prev?.atom && (shorthand || Object.hasOwn(superscripts,s))) {
          items.push({s:'^'});
          items.push({...token,atom:true,node:shorthand ? node : glyph(superscripts[s],i)});
          continue;
        }
        items.push({...token,node,atom:/^[a-z0-9.πτθ√]/i.test(s),fn:/^[a-z]{2,}/i.test(s),
          shorthand:(variable && /[xyt]$/i.test(s)) || name==='theta' || s==='θ'});
      }
      const neighbor=(i,dir)=>{
        do { i+=dir; } while (items[i]?.s===' ');
        return i;
      };
      function combine(i,power) {
        const left=neighbor(i,-1), next=neighbor(i,1);
        const sign=['+','-','−','–'].includes(items[next]?.s);
        const right=sign ? neighbor(next,1) : next;
        if (!items[left]?.atom || !items[right]?.atom) return;
        const numerator=items[left].node, denominator=items[right].node;
        const arg=sign ? [items[next].node,denominator] : [denominator];
        const node=power
          ? element('span','math-power',[numerator,element('sup','',arg)])
          : element('span','math-fraction',[element('span','numerator',[numerator]),element('span','denominator',arg)]);
        const op=items[i];
        if (op.i!==undefined) {
          const mark=power ? node.lastElementChild : node.firstElementChild;
          mark.dataset.opFrom=op.i; mark.dataset.opTo=op.end;
        }
        items.splice(left,right-left+1,{atom:true,node});
        return left;
      }
      for (let i=items.length-1;i>=0;i--) {
        if (['^','**'].includes(items[i]?.s)) {
          const index=combine(i,true);
          if (index!==undefined) i=index;
        }
      }
      for (let i=0;i<items.length;i++) {
        if (['/','÷'].includes(items[i].s)) {
          const index=combine(i,false);
          if (index!==undefined) i=index;
        }
      }
      return items.map(item=>item.node).filter(Boolean);
    }
    return expression();
  }

  function attach(area) {
    const host=area.parentElement, line=host.querySelector('.math-line'), caret=host.querySelector('.math-caret');
    let glyphs=[],marks=[],rows=[],anchor=null,affinity=null;
    function selection() {
      const active=document.activeElement===area, left=area.selectionStart, right=area.selectionEnd;
      const range=active && left!==right;
      let before, after, inside;
      for (const g of glyphs) {
        const a=+g.dataset.from, b=+g.dataset.to;
        g.classList.toggle('selected',range && a<right && b>left);
        if (b<=left) before=g;
        else if (a<left) inside=g;
        else if (!after) after=g;
      }
      for (const mark of marks) {
        mark.classList.toggle('op-selected',range && +mark.dataset.opFrom<right && +mark.dataset.opTo>left);
      }
      if (!active || range || affinity?.pos!==left) affinity=null;
      caret.hidden=!active || range;
      if (caret.hidden) return;
      const parent=host.getBoundingClientRect();
      const preceding=before && (!after || left-(+before.dataset.to)<=(+after.dataset.from)-left);
      const target=affinity?.glyph || inside || (preceding ? before : after);
      const rect=target?.getBoundingClientRect();
      let x=3;
      if (rect) {
        const a=+target.dataset.from, b=+target.dataset.to;
        const fraction=Math.max(0,Math.min(1,(left-a)/(b-a)));
        x=rect.left-parent.left+rect.width*fraction;
        // Preserve separate insertion points in the hidden spaces around a fraction bar.
        if (left<a || left>b) x+=left<a ? -2 : 2;
      }
      const y=rect ? rect.top+rect.height/2-parent.top : parent.height/2;
      const height=rect ? Math.min(21,Math.max(13,rect.height)) : 19;
      caret.style.left=`${Math.max(1,Math.min(parent.width-2,x))}px`;
      caret.style.top=`${y-height/2}px`;
      caret.style.height=`${height}px`;
      const pane=host.closest('.scroll');
      if (pane && pane.scrollHeight>pane.clientHeight) {
        const bounds=pane.getBoundingClientRect(), center=parent.top+y;
        if (center+height/2>bounds.bottom-6) pane.scrollTop+=center+height/2-bounds.bottom+12;
        else if (center-height/2<bounds.top+35) pane.scrollTop-=bounds.top+41-center+height/2;
      }
    }
    function refresh() {
      line.replaceChildren(...render(area.value));
      glyphs=Array.from(line.querySelectorAll('.glyph'));
      marks=line.querySelectorAll('[data-op-from]');
      rows=Array.from(line.querySelectorAll('.numerator,.denominator'));
      affinity=null;
      selection();
    }
    function where(e) {
      const x=e.clientX, y=e.clientY;
      const row=rows.findLast(node=>{
        const r=node.getBoundingClientRect();
        return x>=r.left && x<=r.right && y>=r.top && y<r.bottom;
      });
      let nearest=Infinity, hit={pos:0};
      for (const g of glyphs) {
        if (row && !row.contains(g)) continue;
        const r=g.getBoundingClientRect();
        const dx=Math.max(r.left-x,0,x-r.right), dy=Math.max(r.top-y,0,y-r.bottom);
        const d=dx*dx+dy*dy;
        if (d<nearest) {
          nearest=d;
          hit={glyph:g,pos:+(x<r.left+r.width/2 ? g.dataset.from : g.dataset.to)};
          if (!d) break;
        }
      }
      return hit;
    }
    function select(hit) {
      const end=hit.pos;
      affinity=hit;
      area.setSelectionRange(Math.min(anchor,end),Math.max(anchor,end),end<anchor?'backward':'forward');
      selection();
    }
    area.addEventListener('pointerdown',e=>{
      if (e.button!==0 || !area.value || host.classList.contains('composing')) return;
      e.preventDefault();
      const hit=where(e);
      anchor=e.shiftKey ? (area.selectionDirection==='backward' ? area.selectionEnd : area.selectionStart) : hit.pos;
      area.focus({preventScroll:true}); area.setPointerCapture(e.pointerId);
      select(hit);
    });
    area.addEventListener('pointermove',e=>{ if (anchor!==null && area.hasPointerCapture(e.pointerId)) select(where(e)); });
    area.addEventListener('lostpointercapture',()=>anchor=null);
    area.addEventListener('dblclick',e=>{
      const {glyph}=where(e), text=area.value;
      if (!glyph || !/[\w.]/.test(glyph.textContent)) return;
      let a=+glyph.dataset.from,b=+glyph.dataset.to;
      const part=glyph.closest('.variable,sup,sub,.numerator,.denominator') || line;
      const chars=part.querySelectorAll('.glyph');
      const first=+chars[0].dataset.from, last=+chars[chars.length-1].dataset.to;
      while (a>first && /[\w.]/.test(text[a-1])) a--;
      while (b<last && /[\w.]/.test(text[b])) b++;
      area.setSelectionRange(a,b);
    });
    for (const name of ['selectionchange','select','focus','blur','keyup']) area.addEventListener(name,selection);
    area.addEventListener('input',refresh);
    area.addEventListener('compositionstart',()=>host.classList.add('composing'));
    area.addEventListener('compositionend',()=>{host.classList.remove('composing');refresh();});
    refresh();
    return selection;
  }
  return {attach};
})();
