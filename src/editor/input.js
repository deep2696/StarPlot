"use strict";
const EquationInput = (() => {
  const pairs={'(':')','[':']','{':'}'};
  const operators=/^(?:[+\-−–*/%×·÷<>=≤≥]|[<>!=]=)$/;
  const signs=/^[+\-−–]$/;
  const functions=/(?:sinh?|sinc|cosh?|tanh?|sec|csc|cot|log(?:2|10)?|ln|sqrt|cbrt|exp|abs|floor|ceil|round|sign|sgn|trunc|√)$/i;
  // Keep the sign in a scientific literal together, even before its first exponent digit.
  const tokens=/(?:\d+\.?\d*|\.\d+)(?:e(?:[+\-−–]?\d+|[+\-−–](?=\s*(?:$|[)\]},:|+*/%<>=]))))?|[<>!=]=|\*\*|\S/gi;

  function* scan(text) {
    let end=0, operand=false, tight=false, space=false, bars=0;
    for (const match of text.matchAll(tokens)) {
      const key=match[0], start=match.index;
      const argument=signs.test(key) && functions.test(text.slice(0,end));
      const unary=signs.test(key) && (!operand || argument);
      const binary=!unary && operators.test(key);
      const separator=key===',' || key===':';
      const power=key==='^' || key==='**';
      const open=!!pairs[key] || (key==='|' && (!bars || !operand));
      const close=')]}'.includes(key) || (key==='|' && !open);
      if (key==='|') bars+=open ? 1 : -1;
      // An intentional gap can change the meaning of x 2, log 2x or 1 e.
      const gap=space || binary || argument || (key==='{' && operand) ||
        (start>end && !tight && !close && !separator && !power && key!=='!');
      end=start+key.length;
      space=binary || separator;
      tight=open || unary || power;
      operand=!space && !tight;
      yield {key,start,end,open,close,binary,separator,gap,space,tight};
    }
  }

  function layout(text,editing=false,pending=-1) {
    const offsets=[0];
    let result='', last;
    for (const part of scan(text)) {
      const typedSpace=last && !last.tight && last.end<pending && pending<=part.start;
      if (result && (part.gap || typedSpace)) result+=' ';
      // A caret immediately after an operator travels with its right-hand space.
      if (last?.space) offsets[last.end]=result.length;
      while (offsets.length<=part.start) offsets.push(result.length);
      for (let i=1;i<=part.key.length;i++) offsets.push(result.length+i);
      result+=part.key;
      last=part;
    }
    if (editing && last && (last.space || (!last.tight && last.end<text.length))) result+=' ';
    if (last?.space) offsets[last.end]=result.length;
    while (offsets.length<=text.length) offsets.push(result.length);
    return {value:result,offsets};
  }
  const format=text=>text.split(/\r?\n/).map(line=>layout(line).value).join('\n');

  function matches(text) {
    const stack=[], mate=[];
    for (let i=0;i<text.length;i++) {
      if (pairs[text[i]]) stack.push(i);
      else if (stack.length && pairs[text[stack.at(-1)]]===text[i]) {
        const open=stack.pop();
        mate[open]=i;
        mate[i]=open;
      }
    }
    return mate;
  }

  // Skip nested groups when looking for an unmatched or enclosing bracket.
  function boundary(text,mate,pos,step) {
    for (let i=pos;i>=0 && i<text.length;i+=step) {
      if (!pairs[text[i]] && !')]}'.includes(text[i])) continue;
      if ((mate[i]-i)*step>0) i=mate[i];
      else return i;
    }
    return -1;
  }

  function poweredBase(text,start,mate) {
    const group='(['.includes(text[start]);
    const atom=/^(?:theta|tau|pi|[a-zθπτ]|(?:\d+\.?\d*|\.\d+)(?:e[+\-−–]?\d+)?)/i.exec(text.slice(start))?.[0];
    if (group ? mate[start]===undefined : !atom) return;
    const end=group ? mate[start]+1 : start+atom.length;
    const suffix=text.slice(end);
    const short=(group || /^(?:[xytθ]|theta)$/i.test(atom)) && /^[1-9]\d*(?![\d.]|e[+\-−–]?\d)/i.test(suffix);
    if (short || /^\s*(?:\^|\*\*|[²³⁴⁵])/.test(suffix)) return {start,end,short};
  }

  function afterGroup(text,close) {
    const end=close+1;
    if (text[close]==='}') return end;
    // A preserved exponent belongs to the group, not to the next term typed.
    const power=/^(?:[²³⁴⁵]|[1-9]\d*(?![\d.]|e[+\-−–]?\d)|(?:\^|\*\*)[+\-−–]?(?:\d+\.?\d*|\.\d+)(?:e[+\-−–]?\d+)?)/i.exec(text.slice(end));
    return end+(power?.[0].length||0);
  }

  function termEnd(text,start,opener) {
    let end=start, depth=0;
    for (const part of scan(text)) {
      if (part.end<=start) continue;
      if (!depth && (part.close || part.key==='{' ||
        (opener!=='{' && (part.binary || part.separator)))) break;
      if (part.open) depth++;
      if (part.close) depth--;
      if (!depth) end=part.end;
    }
    return end;
  }

  const fits=(area,size)=>area.maxLength<0 || size<=area.maxLength;
  const notify=area=>area.dispatchEvent(new Event('input',{bubbles:true}));
  function replace(area,from,to,value,start,end=start) {
    const direction=area.selectionDirection;
    area.setRangeText(value,from,to,'end');
    area.setSelectionRange(start,end,direction);
    notify(area);
  }

  function pair(area,opener) {
    if (!Object.hasOwn(pairs,opener)) throw new TypeError('Expected an opening bracket.');
    const text=area.value, a=area.selectionStart, b=area.selectionEnd;
    const close=pairs[opener], mate=matches(text), right=boundary(text,mate,a,1);
    const reuse=a===b && text[right]===close && mate[right]===undefined;
    const prefix=text.slice(0,a);
    const call=a===b && (functions.test(prefix) || /(?:atan2|pow|mod|root|min|max|hypot)$/i.test(prefix));
    const left=a===b && /(?:theta|[xytθ])$/i.exec(prefix);
    const base=opener!=='{' && !reuse && !call &&
      ((left && poweredBase(text,left.index,mate)) || poweredBase(text,a,mate));
    const wrap=base && (a===b || b===base.end);
    const from=wrap ? base.start : a;
    const end=wrap ? base.end : a===b && !reuse ? termEnd(text,a,opener) : b;
    // Moving a shorthand exponent outside the group must not turn it into a factor.
    const suffix=reuse ? '' : wrap && base.short ? close+'^' : close;
    if (!fits(area,text.length+1+suffix.length)) return false;
    area.focus();
    const pos=wrap ? end+1 : a+1;
    replace(area,from,end,opener+text.slice(from,end)+suffix,pos,wrap ? pos : b+1);
    return true;
  }

  const spaced=/[+\-−–*/%×·÷<>=≤≥,:]/;
  function attach(area) {
    let composing=false;
    function refresh(pending) {
      const raw=area.value;
      if (/[\r\n]/.test(raw)) return false;
      const {value,offsets}=layout(raw,true,pending);
      if (!fits(area,value.length)) return false;
      const a=offsets[area.selectionStart], b=offsets[area.selectionEnd];
      const direction=area.selectionDirection;
      if (raw!==value) area.value=value;
      if (a!==area.selectionStart || b!==area.selectionEnd) area.setSelectionRange(a,b,direction);
      return raw!==value;
    }
    area.addEventListener('compositionstart',()=>{composing=true;});
    area.addEventListener('compositionend',()=>{
      composing=false;
      if (refresh()) notify(area);
    });
    area.addEventListener('input',e=>{
      if (composing || e.isComposing || e.inputType?.startsWith('history')) return;
      refresh(e.data===' ' ? area.selectionStart : -1);
    });
    area.addEventListener('beforeinput',e=>{
      if (composing || e.isComposing || e.defaultPrevented || !e.cancelable) return;
      const text=area.value, a=area.selectionStart, b=area.selectionEnd, key=e.data;
      if (e.inputType==='insertText' && key?.length===1) {
        if (pairs[key]) {
          e.preventDefault();
          pair(area,key);
        } else if (')]}'.includes(key)) {
          const mate=matches(text), open=boundary(text,mate,a-1,-1);
          if (a!==b && (open!==a-1 || mate[open]!==b)) return;
          if (pairs[text[open]]===key && mate[open]===undefined) return;
          e.preventDefault();
          const close=text[b]===key ? b : mate[open];
          if (text[close]===key) {
            const end=afterGroup(text,close);
            area.setSelectionRange(end,end);
            if (refresh()) notify(area);
          }
        } else if (a===b && text[a-1]===' ' &&
          ((key==='=' && /[<>=]/.test(text[a-2])) || (key==='*' && text[a-2]==='*'))) {
          e.preventDefault();
          replace(area,a-1,a,key,a);
        }
        return;
      }
      const back=e.inputType==='deleteContentBackward';
      if (!back && e.inputType!=='deleteContentForward') return;
      let lo=a, hi=b;
      if (a===b) {
        lo=back ? a-1 : a;
        if (text[lo]===' ' && (spaced.test(text[lo-1]) || spaced.test(text[lo+1]) || text[lo+1]==='{')) {
          lo+=back ? -1 : 1;
        }
        if (lo<0 || lo>=text.length) return;
        hi=lo+1;
      }
      if (hi===lo+1 && (pairs[text[lo]] || ')]}'.includes(text[lo]))) {
        const other=matches(text)[lo];
        if (other!==undefined) {
          e.preventDefault();
          const open=Math.min(lo,other), close=Math.max(lo,other);
          const content=text.slice(open+1,close);
          const from=!content && text[open]==='{' && text[open-1]===' ' ? open-1 : open;
          replace(area,from,close+1,content,lo===open ? from : from+content.length);
          return;
        }
      }
      if (spaced.test(text[lo]) || text[lo]==='{' || text.slice(lo,hi)==='!=') {
        if (text[lo-1]===' ') lo--;
        if (text[hi]===' ') hi++;
      }
      if (lo!==(a===b && back ? a-1 : a) || hi!==(a===b && !back ? b+1 : b)) {
        e.preventDefault();
        replace(area,lo,hi,'',lo);
      }
    });
  }
  return {attach,format,pair};
})();
