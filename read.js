(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const get = key => { try { return localStorage.getItem('sn.' + key); } catch {} };
  const save = (key, value) => { try { localStorage.setItem('sn.' + key, value); } catch {} };
  const home = $('latest');
  if (home) {
    if (['#buyback','#ppi','#housing'].includes(location.hash)) {
      location.replace('reader.html?doc=brief-2026-12-16'+location.hash);
      return;
    }
    try {
      const last = JSON.parse(get('recent'));
      if ($('resume').dataset.docs.split(' ').includes(last.doc)) {
        const resume = $('resume');
        resume.href = 'reader.html?doc='+last.doc+'&resume=1';
        resume.textContent = '继续阅读　'+last.title+' · '+last.chapter+' ›';
        resume.hidden = false;
      }
    } catch {}
    return;
  }
  const page = $('page'), outline = $('outline'), toc = $('toc'), full = $('full');
  const params = new URLSearchParams(location.search);
  const id = params.get('doc') || '';
  const palm = /^topic-palm-oil-(primer|chain|market|forces|companies)$/.exec(id);
  if (palm) return location.replace('reader.html?doc=topic-palm-oil#palm-'+palm[1]);
  if (id === 'elnino-valuation') return location.replace('reader.html?doc=2026-12-10-palm-oil-stock-and-profit#valuation');
  if (id === 'palm-malaysia')
    return location.replace('reader.html?doc=elnino#棕榈油产区验证');
  const doc = $('doc-'+id);
  if (!doc) {
    for (const el of document.querySelectorAll('button')) el.hidden = true;
    return;
  }
  history.scrollRestoration = 'manual';
  const meta = doc.dataset;
  document.title = meta.title+' · StockNotebook';
  const blocks = Array.from(doc.content.cloneNode(true).children);
  const headings = blocks.filter(b => b.dataset.anchor);
  const chapters = headings.map(h => h.dataset.anchor);
  const chapterName = h => h.tagName === 'HEADER' ? '开篇' : h.textContent;
  const positionKey = 'position.'+id;
  const desktop = matchMedia('(min-width:1050px)');
  let saved = {};
  try { saved = JSON.parse(get(positionKey)) || {}; } catch {}
  const requested = params.get('industry') || (params.has('resume') && saved.parent);
  const parent = meta.parents.split(' ').includes(requested) && requested ? requested : '';
  function addLink(container, title, href) {
    const a = document.createElement('a');
    a.textContent = title;
    a.href = href;
    container.append(a);
    return a;
  }
  addLink($('path'), meta.label, './#'+(meta.group ? 'industry-'+meta.group : meta.shelf));
  if (parent) addLink($('path'), $('doc-'+parent).dataset.title, 'reader.html?doc='+parent+'#分析专题');
  const current = document.createElement('span');
  current.textContent = meta.title;
  $('path').append(current);
  for (const h of headings) addLink(outline, chapterName(h), '#'+encodeURIComponent(h.dataset.anchor));
  if (meta.shelf === 'briefings') {
    addLink(outline,'跨产业专题','./#studies');
    addLink(outline,'产业导读','./#industries');
  }

  let pages = [], index = 0, resizeTimer, hintTimer;
  let volume = get('volume') !== 'off', rest = 0, scrollTimer, ignoreUntil = 0;
  function center() {
    clearTimeout(scrollTimer);
    rest = volume ? Math.round((document.scrollingElement.scrollHeight - innerHeight)/2) : 0;
    window.scrollTo(0, rest);
  }
  function setVolume() {
    root.classList.toggle('volume', volume);
    $('volume').setAttribute('aria-pressed', String(volume));
    center();
  }
  function hint(text) {
    clearTimeout(hintTimer);
    $('hint').textContent = text;
    $('hint').hidden = false;
    hintTimer = setTimeout(() => { $('hint').hidden = true; }, 3000);
  }
  $('volume').onclick = () => {
    volume = !volume;
    save('volume',volume ? 'on' : 'off');
    setVolume();
    hint(volume ? '已开启。请在浏览器中将音量键设为上下翻页。' : '已关闭浏览器滚动翻页，仍可使用下方按钮。');
  };
  const open = () => root.classList.contains('open');
  function menu(value) {
    root.classList.toggle('open',value && !desktop.matches);
    toc.setAttribute('aria-expanded', String(open()));
    toc.textContent = open() ? '收起' : '目录';
    page.inert = open();
    if (value) outline.querySelector('[aria-current]')?.focus({preventScroll:true});
    if (open()) outline.scrollTop = Math.max(0,outline.querySelector('[aria-current]').offsetTop-70);
  }
  toc.onclick = () => menu(!open());
  $('position').onclick = toc.onclick;

  function fragment() {
    try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; }
  }
  function display(n) {
    index = Math.max(0,Math.min(n,pages.length-1));
    const part = pages[index];
    page.replaceChildren(...part.nodes);
    page.scrollTop = 0;
    $('prev').disabled = !index;
    $('next').disabled = index === pages.length-1;
    $('position').textContent = (index+1)+' / '+pages.length+'　'+chapterName(part.chapter);
    for (const [i,a] of Array.from(outline.children).entries()) {
      if (headings[i] === part.chapter) {
        a.setAttribute('aria-current','location');
      } else a.removeAttribute('aria-current');
    }
    const state = {anchor:part.chapter.dataset.anchor, block:part.block, offset:part.offset, parent};
    history.replaceState(state,'');
    save(positionKey, JSON.stringify(state));
    save('recent',JSON.stringify({doc:id,title:meta.title,chapter:chapterName(part.chapter)}));
    center();
  }

  // Measure in the actual reading area. Keep headings with the next block.
  function paginate(target, forceAnchor = false) {
    const anchor = chapters.includes(target.anchor) ? target.anchor : 'start';
    const start = headings[chapters.indexOf(anchor)];
    const validBlock = Number.isInteger(target.block) && blocks[target.block] &&
      blocks.slice(0,target.block+1).reverse().find(b=>b.dataset.anchor) === start;
    const wanted = validBlock ? target.block : blocks.indexOf(start);
    const selected = forceAnchor || blocks[wanted] === start ? start : null;
    pages = [];
    page.replaceChildren();
    let chapter = headings[0], selectedPage = 0;
    function begin(block,offset=0) {
      page.replaceChildren();
      pages.push({nodes:[],chapter,block,offset});
    }
    function fits(...items) {
      page.append(...items);
      const ok = page.scrollHeight <= page.clientHeight;
      for (const item of items) item.remove();
      return ok;
    }
    function put(item,i,offset=0) {
      const part = pages[pages.length-1];
      if (i < wanted || (i === wanted && offset <= (target.offset || 0))) selectedPage = pages.length-1;
      page.append(item);
      part.nodes.push(item);
    }
    for (const [i,b] of blocks.entries()) {
      if (b.dataset.anchor) chapter = b;
      const together = [b];
      while (/^H[23]$/.test(together[together.length-1].tagName) && blocks[i+together.length])
        together.push(blocks[i+together.length]);
      if (!i || b === selected || !fits(...together)) {
        if (b.tagName !== 'P' || !/^H[23]$/.test(page.lastElementChild?.tagName)) begin(i);
      }
      if (b.tagName !== 'P' || fits(b)) {
        put(b,i);
        continue;
      }
      const chars = Array.from(b.textContent);
      let offset = 0;
      while (offset < chars.length) {
        const p = document.createElement('p');
        let lo = offset, hi = chars.length;
        while (lo < hi) {
          const mid = Math.ceil((lo+hi)/2);
          p.textContent = chars.slice(offset,mid).join('');
          if (fits(p)) lo = mid;
          else hi = mid-1;
        }
        lo = Math.max(lo,offset+1);
        p.textContent = chars.slice(offset,lo).join('');
        put(p,i,offset);
        offset = lo;
        if (offset < chars.length) begin(i,offset);
      }
    }
    display(selectedPage);
  }
  function turn(delta) {
    if (open()) { menu(false); return; }
    if (index+delta < 0 || index+delta >= pages.length) return;
    const anchor = pages[index+delta].chapter.dataset.anchor;
    history.replaceState(null,'','#'+encodeURIComponent(anchor));
    display(index+delta);
  }
  $('prev').onclick = () => turn(-1);
  $('next').onclick = () => turn(1);
  outline.onclick = e => {
    const a = e.target.closest('a');
    if (!a || !a.getAttribute('href').startsWith('#') || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    menu(false);
    if (a.hash !== location.hash) history.pushState(null,'',a.hash);
    paginate({anchor:fragment()},true);
    page.focus({preventScroll:true});
  };
  addEventListener('popstate', e => {
    menu(false);
    paginate(e.state || {anchor:fragment()},!e.state);
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') menu(false);
    if (open() || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.defaultPrevented) return;
    const down = ['ArrowRight','PageDown','VolumeDown','AudioVolumeDown'].includes(e.key)
      || /^(Audio)?VolumeDown$/.test(e.code) || e.keyCode === 174;
    const up = ['ArrowLeft','PageUp','VolumeUp','AudioVolumeUp'].includes(e.key)
      || /^(Audio)?VolumeUp$/.test(e.code) || e.keyCode === 175;
    if (!up && !down) return;
    e.preventDefault();
    ignoreUntil = performance.now()+300;
    clearTimeout(scrollTimer);
    if (!e.repeat) turn(down ? 1 : -1);
  });

  // Some WebViews consume the key and scroll the document instead.
  addEventListener('scroll', () => {
    if (!volume || Math.abs(scrollY-rest)<8) return;
    clearTimeout(scrollTimer);
    const ignored = open() || performance.now()<ignoreUntil;
    scrollTimer = setTimeout(() => {
      const delta = scrollY-rest;
      center();
      if (!ignored && !open() && Math.abs(delta)>=8) turn(Math.sign(delta));
    },100);
  },{passive:true});
  function relayout() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      menu(open());
      paginate(history.state || {});
    },110);
  }
  addEventListener('resize',relayout);
  const sizes = {small:'小',large:'大',mini:'更小'};
  function font(size) {
    root.dataset.size = size;
    $('font').textContent = '字号·'+sizes[size];
  }
  font(Object.keys(sizes).includes(get('size')) ? get('size') : 'small');
  $('font').onclick = () => {
    const list = Object.keys(sizes);
    font(list[(list.indexOf(root.dataset.size)+1)%list.length]);
    save('size',root.dataset.size);
    paginate(history.state || {});
  };
  if (document.fullscreenEnabled && root.requestFullscreen) {
    full.hidden = false;
    full.onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await root.requestFullscreen();
      } catch { hint('请使用浏览器的全屏选项。'); }
    };
    document.addEventListener('fullscreenchange', () => {
      full.textContent = document.fullscreenElement ? '退出' : '全屏';
      relayout();
    });
  }
  setVolume();
  const restore = history.state || (!fragment() && params.has('resume') && saved);
  paginate(restore || {anchor:fragment()},!restore && !!fragment());
  addEventListener('pageshow',center);
})();
