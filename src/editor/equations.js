"use strict";
function createEquationEditor({notice,onEdit,onChange}) {
  const editor=document.getElementById('expressions');
  const colors=['#45ead4','#c39aff','#ff83ba','#68b9ff','#ff9a63','#beed75','#85a0ff','#fb85f6','#86f0ff','#ffb7a4','#c6e5ad','#eae8ff'];
  let entries=[], selected=0, undo=[], redo=[], lastEdit='', editTime=0, lastWidth=0;
  const visibleRows=()=>entries.filter(row=>row.visible && row.model);

  function modelsForLaunch() {
    const bad=entries.find(row=>row.visible && row.text.trim() && (!row.model || row.error));
    if (bad) {
      bad.node.querySelector('textarea').focus();
      notice('Check the highlighted equation first.');
      return null;
    }
    return visibleRows().map(row=>row.model);
  }

  function snapshot() {
    return entries.map(({text,values,visible,color,limits})=>({text,values:{...values},visible,color,limits:{...limits}}));
  }
  function buttons() {
    document.getElementById('undo').disabled=!undo.length;
    document.getElementById('redo').disabled=!redo.length;
    document.getElementById('add').disabled=entries.length>=colors.length;
  }
  function beforeEdit(group='') {
    onEdit();
    const now=performance.now();
    if (!group || group!==lastEdit || now-editTime>700) {
      undo.push({rows:snapshot(),selected});
      if (undo.length>70) undo.shift();
    }
    lastEdit=group; editTime=now; redo=[];
  }
  function restore(back) {
    const source=back ? undo : redo, target=back ? redo : undo;
    if (!source.length) return;
    onEdit(); lastEdit='';
    target.push({rows:snapshot(),selected});
    const state=source.pop();
    render(state.rows,state.selected);
    focusRow(selected);
  }
  function select(i) {
    selected=i;
    entries.forEach((row,j)=>row.node.classList.toggle('active',i===j));
  }
  function errorFor(row,message,emptyView=false) {
    if (row.error===message && row.emptyView===emptyView) return;
    row.error=message; row.emptyView=emptyView;
    const node=row.node, error=node.querySelector('.row-error'), area=node.querySelector('textarea');
    clearTimeout(row.errorTimer);
    const display=()=>{
      error.textContent=emptyView ? 'No curve in view. Check the domain or zoom out.' : message;
      error.hidden=!message && !emptyView;
      error.classList.toggle('info',emptyView);
      node.classList.toggle('invalid',!!message);
      area.setAttribute('aria-invalid',String(!!message));
    };
    // Don't move the next row while the user is still filling a bracket or operator.
    if (message && document.activeElement===area) row.errorTimer=setTimeout(display,420);
    else display();
  }
  function update() {
    buttons();
    const curves=visibleRows().map(row=>({
      model:row.model,color:colors[row.color],restricted:row.text.includes('{') || Object.values(row.limits).some(Boolean),
      report:(message,emptyView)=>errorFor(row,message,emptyView)
    }));
    onChange(snapshot(),curves);
  }
  function knobs(row,index) {
    const host=row.node.querySelector('.controls');
    const names=row.model?.variables || [];
    if (host.dataset.names===names.join(',')) return;
    host.dataset.names=names.join(',');
    host.replaceChildren();
    for (const name of names) {
      const group=document.createElement('div'), ident=`param-${index}-${name}`;
      group.className='knob';
      group.innerHTML=`<label for="${ident}">${name}</label><input type="range" id="${ident}" step="0.1"><input type="number" aria-label="Value of ${name}, equation ${index+1}" step="any">`;
      const [range,number]=group.querySelectorAll('input');
      const refresh=value=>{
        const extent=Math.max(name==='c'?15:10,Math.ceil(Math.abs(value)));
        range.min=-extent; range.max=extent; range.value=value;
        range.style.setProperty('--fill',`${(Number(range.value)/extent+1)*50}%`);
      };
      number.value=row.values[name]; refresh(row.values[name]);
      function input(value) {
        if (!Number.isFinite(value) || value===row.values[name]) return;
        beforeEdit(ident); select(index); row.values[name]=value; refresh(value); update();
      }
      range.addEventListener('pointerdown',()=>lastEdit='');
      range.oninput=()=>{number.value=range.value; input(range.valueAsNumber);};
      number.oninput=()=>input(number.valueAsNumber);
      number.onblur=()=>{
        if (!Number.isFinite(number.valueAsNumber)) {
          number.value=row.values[name];
          notice('Enter a number for the slider. The previous value was kept.');
        }
      };
      host.append(group);
    }
  }
  function limitsFor(row) {
    const summary=row.node.querySelector('.limits-summary');
    const toggle=row.node.querySelector('.limits-toggle');
    const parts=[];
    function number(name) {
      const text=(row.limits[name]||'').trim().replace('−','-');
      if (!text) return null;
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text) || !Number.isFinite(Number(text))) {
        throw new SyntaxError('Use numbers for limits. Leave a side blank for no limit.');
      }
      return Number(text);
    }
    summary.hidden=true;
    for (const axis of ['x','y']) {
      const lo=number(axis+'min'), hi=number(axis+'max');
      if (lo===null && hi===null) continue;
      if (lo!==null && hi!==null && lo>=hi) throw new SyntaxError(`The minimum ${axis} must be below the maximum.`);
      parts.push(`${lo===null?'':lo+' ≤ '}${axis}${hi===null?'':' ≤ '+hi}`);
    }
    toggle.classList.toggle('applied',parts.length>0);
    summary.textContent=parts.join('  ·  ');
    summary.hidden=!parts.length || !row.node.querySelector('.limits').hidden;
    return parts.map(part=>` {${part}}`).join('');
  }
  function parse(row,index) {
    row.model=null;
    errorFor(row,'');
    try {
      const suffix=limitsFor(row);
      if (row.text.trim()) row.model=Plotter.compile(row.text+suffix,row.values);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      errorFor(row,error.message);
    }
    knobs(row,index);
  }
  function focusRow(i) {
    const field=entries[i].node.querySelector('textarea');
    field.focus({preventScroll:true}); field.setSelectionRange(field.value.length,field.value.length);
    entries[i].node.scrollIntoView({block:'nearest'});
  }
  const rgb=colors.map(color=>color.slice(1).match(/../g).map(n=>parseInt(n,16)));
  function randomColor(used) {
    const available=colors.map((_,i)=>i).filter(i=>!used.has(i));
    const contrast=available.filter(i=>[...used].every(j=>
      Math.hypot(...rgb[i].map((n,k)=>n-rgb[j][k]))>100));
    const pool=contrast.length ? contrast : available;
    const pick=pool[Math.floor(Math.random()*pool.length)];
    used.add(pick);
    return pick;
  }
  const blank=()=>({text:'',values:{},limits:{}});
  function render(rows,index=0) {
    editor.replaceChildren();
    const reserved=new Set(rows.map(r=>r.color).filter(c=>colors[c]));
    entries=rows.map(({text,values,visible=true,color,limits},i)=>{
      const node=document.getElementById('row-template').content.firstElementChild.cloneNode(true);
      const row={text:EquationInput.format(text),values:{...values},visible,color:color??randomColor(reserved),limits:{...limits},node};
      const area=node.querySelector('textarea'), toggle=node.querySelector('.visibility'), remove=node.querySelector('.remove');
      const bounds=node.querySelector('.limits'), editBounds=node.querySelector('.limits-toggle');
      node.style.setProperty('--color',colors[row.color]);
      area.value=row.text; area.setAttribute('aria-label',`Equation ${i+1}`);
      EquationInput.attach(area);
      row.syncCaret=MathLine.attach(area);
      area.addEventListener('pointerdown',()=>lastEdit='');
      area.addEventListener('keydown',e=>{
        if (/^(Arrow|Home|End)/.test(e.key) || ((e.ctrlKey || e.metaKey) && e.key==='a')) lastEdit='';
      });
      bounds.id=`limits-${i}`;
      editBounds.setAttribute('aria-controls',bounds.id);
      editBounds.setAttribute('aria-label',`X and Y limits for equation ${i+1}`);
      editBounds.onclick=()=>{
        bounds.hidden=!bounds.hidden;
        editBounds.setAttribute('aria-expanded',String(!bounds.hidden));
        parse(row,i); update();
        if (!bounds.hidden) node.scrollIntoView({block:'nearest'});
      };
      for (const field of bounds.querySelectorAll('input')) {
        const key=field.dataset.bound;
        field.value=row.limits[key]||'';
        field.oninput=()=>{
          beforeEdit(`limit-${i}-${key}`);
          row.limits[key]=field.value; row.visible=true; showState(); parse(row,i); update();
        };
      }
      node.onfocusin=()=>select(i);
      node.onclick=()=>{ if (node.isConnected) select(i); };
      area.onbeforeinput=e=>{
        if (!e.isComposing && (e.inputType==='insertLineBreak' || e.inputType==='insertParagraph')) {
          e.preventDefault(); commitRow(i);
        }
      };
      area.oninput=()=>{
        beforeEdit(`edit-${i}`); row.text=area.value; row.visible=true;
        showState(); parse(row,i); update();
      };
      area.onpaste=e=>{
        const content=e.clipboardData.getData('text/plain');
        if (!/[\r\n]/.test(content)) return;
        e.preventDefault();
        const lines=content.split(/\r?\n/).map(EquationInput.format).filter(Boolean);
        if (!lines.length) return;
        if (lines.length+entries.length-1>colors.length || lines.some(s=>s.length>area.maxLength)) {
          notice(`Use up to ${colors.length} equations, each up to ${area.maxLength} characters.`); return;
        }
        beforeEdit();
        const list=snapshot();
        list.splice(i,1,...lines.map((text,j)=>({...blank(),text,color:j ? undefined : row.color})));
        render(list,i+lines.length-1); focusRow(selected);
      };
      function showState() {
        toggle.setAttribute('aria-label',`Show curve ${i+1}`);
        toggle.setAttribute('aria-pressed',String(row.visible));
        toggle.title=row.visible ? 'Hide curve' : 'Show curve';
      }
      showState();
      toggle.onclick=()=>{
        beforeEdit(); row.visible=!row.visible;
        if (row.emptyView) errorFor(row,'');
        showState(); update();
      };
      remove.setAttribute('aria-label',`Remove equation ${i+1}`);
      remove.onclick=()=>{
        beforeEdit();
        const list=snapshot(); list.splice(i,1);
        if (!list.length) list.push(blank());
        render(list,Math.min(i,list.length-1));
      };
      editor.append(node); parse(row,i);
      return row;
    });
    select(index); update();
  }
  new ResizeObserver(items=>{
    const width=items[0].contentRect.width;
    if (lastWidth===width) return;
    lastWidth=width;
    entries.forEach(row=>row.syncCaret());
  }).observe(editor);
  function addAt(index) {
    if (entries.length>=colors.length) { notice(`You can plot up to ${colors.length} equations.`); return; }
    beforeEdit();
    const list=snapshot();
    list.splice(index,0,blank());
    render(list,index); focusRow(index);
  }
  function commitRow(index=selected) {
    const row=entries[index];
    if (!row.text.trim() || !row.model || row.error) { focusRow(index); return; }
    if (!row.visible) row.node.querySelector('.visibility').click();
    if (entries[index+1] && !entries[index+1].text.trim()) focusRow(index+1);
    else addAt(index+1);
  }
  document.getElementById('add').onclick=()=>addAt(entries.length);
  document.getElementById('undo').onclick=()=>restore(true);
  document.getElementById('redo').onclick=()=>restore(false);
  function insert(pattern) {
    const field=entries[selected].node.querySelector('textarea');
    if (pattern==='(@)' || pattern===' {@}') {
      if (!EquationInput.pair(field,pattern.trim()[0])) notice('Split a long expression into shorter equations.');
      return;
    }
    const a=field.selectionStart, b=field.selectionEnd, selection=field.value.slice(a,b);
    if (pattern==='square') {
      pattern=selection ? `(${selection})²` : /[\da-z)\]πθ]$/i.test(field.value.slice(0,a)) ? '²' : 'x²';
    }
    const index=pattern.indexOf('@');
    const text=pattern.replace('@',()=>selection);
    if (field.value.length+text.length-(b-a)>field.maxLength) {
      notice('Split a long expression into shorter equations.'); return;
    }
    field.focus(); field.setRangeText(text,a,b,'end');
    if (index>=0 && !selection) field.setSelectionRange(a+index,a+index);
    field.dispatchEvent(new Event('input'));
  }
  const expand=document.getElementById('math'), keypad=document.getElementById('math-panel');
  function keys(title,list) {
    const group=document.createElement('div');
    group.className='keys';
    if (title) {
      const heading=document.createElement('h3');
      heading.textContent=title; keypad.append(heading);
    } else group.classList.add('symbols');
    keypad.append(group);
    for (const [face,pattern,title] of list) {
      const key=document.createElement('button');
      key.textContent=face; key.title=title || face;
      key.setAttribute('aria-label',title || `Insert ${face}`);
      key.onpointerdown=e=>e.preventDefault();
      key.onclick=()=>insert(pattern); group.append(key);
    }
  }
  keys('',[['x','x'],['y','y'],['x²','square','Square'],['xⁿ','^','Power'],['√','sqrt(@)','Square root'],
    ['|x|','|@|','Absolute value'],['π','π','Pi'],['e','e'],['τ','τ'],['θ','θ'],
    ['( )','(@)'],['{ }',' {@}','Domain restriction'],['≤','<='],['≥','>='],['!','!'],
    ['×','*'],['÷','/'],['%','%'],['t','t'],['r','r']]);
  const functions=names=>names.split(' ').map(name=>[name,name+'(@)']);
  keys('Trigonometry',functions('sin cos tan sec csc cot asin acos atan atan2 sinh cosh tanh asinh acosh atanh sinc'));
  keys('Powers and logs',functions('exp ln log log2 log10 sqrt cbrt root pow'));
  keys('More functions',functions('min max abs sign hypot floor ceil round trunc mod'));
  expand.onpointerdown=e=>e.preventDefault();
  expand.onclick=()=>{
    keypad.hidden=!keypad.hidden;
    expand.setAttribute('aria-expanded',String(!keypad.hidden));
    if (!keypad.hidden) keypad.scrollIntoView({block:'nearest'});
  };

  function closeKeypad() {
    if (keypad.hidden) return false;
    expand.click();
    return true;
  }
  function load(rows) {
    closeKeypad();
    undo=[]; redo=[]; lastEdit='';
    render(rows || [blank()]);
    document.getElementById('scroll').scrollTop=0;
    if (matchMedia('(pointer:fine)').matches) focusRow(0);
  }
  function clear() {
    beforeEdit();
    render([blank()]);
    document.getElementById('scroll').scrollTop=0;
    focusRow(0);
    notice('Equations cleared. Use Undo to restore them.',2200);
  }
  return {load,clear,modelsForLaunch,commitRow,restore,closeKeypad};
}
