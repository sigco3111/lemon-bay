(()=>{
  'use strict';
  const $=(sel,base=document)=>base.querySelector(sel), $$=(sel,base=document)=>[...base.querySelectorAll(sel)];
  const html=document.documentElement,{root,page}=html.dataset;
  const goto=(slug,id='')=>root+(slug==='index'?'':'articles/')+slug+'.html'+(id?'#'+id:'');
  // Articles carry their own content and fallback links. Share the controls across pages.
  $('#mast').innerHTML=`<div class="topbar">
      <button class="button nav-toggle" aria-expanded="false" aria-label="문서 둘러보기" aria-controls="browse"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M3 5h18M3 12h18M3 19h18"/></svg></button>
      <a href="${root}index.html" class="brand"><img class="art " src="${root}../art/crest.svg?v=3" width="40" height="40" alt=""><span>레몬 베이 <b>위키</b></span></a>
      <form id="search" role="search" autocomplete="off" action="${root}articles/all-pages.html">
        <div class="search-box"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z"/></svg><input type="search" id="query" name="q" spellcheck="false" aria-label="위키 검색" placeholder="위키 검색" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="matches" maxlength="120"><kbd>/</kbd>
        <button type="button" aria-label="Close search" class="search-close"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="m5 5 14 14M5 19 19 5"/></svg></button></div>
        <div id="search-panel" hidden><div class="search-heading" role="status"></div><div id="matches" role="listbox" aria-label="Search results"></div></div>
      </form>
      <div class="top-tools">
        <a href="${root}articles/all-pages.html" class="all-link"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4h10a1 1 0 0 1 1 1v15H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm11 3h4v12a1 1 0 0 1-1 1h-3M8 9h4m-4 4h4m-4 4h3"/></svg><span>전체 문서</span></a>
        <button class="button mobile-find" aria-label="위키 검색" aria-controls="search"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z"/></svg></button>
        <button class="button theme" aria-label="Switch to night mode" title="Switch to night mode"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M20.6 14a9 9 0 0 1-11-11A9 9 0 1 0 20.6 14Z"/></svg><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M16.8 12a4.8 4.8 0 1 1-9.6 0 4.8 4.8 0 1 1 9.6 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg></button>
      </div>
    </div>
    <div class="reading-line"></div>`;
  $('#browse').innerHTML=`<div class="browse-head"><span>위키 목차</span><button type="button" class="button" aria-label="Close navigation" data-close-nav><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="m5 5 14 14M5 19 19 5"/></svg></button></div>
 <nav aria-label="Topics"><div class="nav-page"><a href="${root}index.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="m2 11 10-8 10 8m-17-2v11h5v-7h4v7h5V9"/></svg><span>홈</span></a></div>
    <div class="branch"><a href="${root}articles/game.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6h12q2 0 3 4l1 7q0 5-5 0l-2-2H9l-2 2q-5 5-5 0l1-7q1-4 3-4ZM6 11h4M8 9v4m8-1h.2m2-2h.2"/></svg><span>게임 소개</span></a><details class="category"><summary aria-label="Articles in The Game"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/getting-started.html"><span>게임 방법</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/controls.html"><span>조작</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/icons.html"><span>아이콘과 버튼</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/glade.html"><span>숲터</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/villagers.html"><span>주민</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/saves.html"><span>저장</span></a></div></li></ul></details></div>
    <div class="branch"><a href="${root}articles/money.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M16 8a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-9 8a7 7 0 1 0 11-9M10 5v6"/></svg><span>돈</span></a><details class="category"><summary aria-label="Articles in Money"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/income.html"><span>판매와 수익</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/collection.html"><span>수금</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/capacity.html"><span>계산대 용량</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/offline.html"><span>오프라인 수익</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/vault.html"><span>마을 회관과 금고</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/vault-levels.html"><span>금고 레벨</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/number-names.html"><span>큰 수 표기</span></a></div></li></ul></details></div>
    <div class="branch"><a href="${root}articles/businesses.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M4 11v9h16v-9M2 11l2-7h16l2 7q-3 4-5 0-2 4-5 0-3 4-5 0-2 4-5 0Zm7 9v-5h6v5"/></svg><span>가게</span></a><details class="category"><summary aria-label="Articles in Businesses"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/shop.html"><span>상점</span></a></div></li>
      <li>
    <div class="branch"><a href="${root}articles/business-types.html"><span>가게 종류</span></a><details class="category"><summary aria-label="Articles in Business Types"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/lemonade-stand.html"><span class="portrait " style="--x:0%;--y:0%" aria-hidden="true"></span><span>레몬에이드 가판대</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/newspaper-stall.html"><span class="portrait " style="--x:25%;--y:0%" aria-hidden="true"></span><span>신문 가판대</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/pizza-shop.html"><span class="portrait " style="--x:50%;--y:0%" aria-hidden="true"></span><span>피자 가게</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/coffee-shop.html"><span class="portrait " style="--x:75%;--y:0%" aria-hidden="true"></span><span>커피숍</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/supermarket.html"><span class="portrait " style="--x:100%;--y:0%" aria-hidden="true"></span><span>슈퍼마켓</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/factory.html"><span class="portrait " style="--x:0%;--y:100%" aria-hidden="true"></span><span>공장</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/corporate-tower.html"><span class="portrait " style="--x:25%;--y:100%" aria-hidden="true"></span><span>기업 타워</span></a></div></li></ul></details></div></li>
      <li><div class="nav-page"><a href="${root}articles/building-costs.html"><span>건설 비용</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/placement.html"><span>건설과 배치</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/moving.html"><span>이동과 철거</span></a></div></li>
      <li>
    <div class="branch"><a href="${root}articles/crew.html"><span>직원</span></a><details class="category"><summary aria-label="Articles in Crew"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/roster.html"><span>직원 명부</span></a></div></li></ul></details></div></li>
      <li><div class="nav-page"><a href="${root}articles/upgrades.html"><span>업그레이드</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/milestones.html"><span>레벨 마일스톤</span></a></div></li></ul></details></div>
    <div class="branch"><a href="${root}articles/perks.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M10 3q0 8 8 9-8 1-8 9-1-8-8-9 7-1 8-9Zm8-1v6m-3-3h6"/></svg><span>특전</span></a><details class="category"><summary aria-label="Articles in Perks"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/perk-mechanics.html"><span>특전 작동 방식</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/who-benefits.html"><span>가게별 특전</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/layouts.html"><span>이웃 효과</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/stacking.html"><span>특전 조합</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/next-3.html"><span>다음 3개</span></a></div></li>
      <li>
    <div class="branch"><a href="${root}articles/drop-rates.html"><span>특전 확률</span></a><details class="category"><summary aria-label="Articles in Drop Rates"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/odds.html"><span>전설 확률</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/combinations.html"><span>특전 중복 획득</span></a></div></li></ul></details></div></li>
      <li>
    <div class="branch"><a href="${root}articles/individual-perks.html"><span>개별 특전</span></a><details class="category"><summary aria-label="Articles in Individual Perks"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/lucky-lemon.html"><span>행운의 레몬</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/lemonade-row.html"><span>레몬에이드 거리</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/lunch-rush.html"><span>점심 러시</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/morning-edition.html"><span>조간 신문</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/local-supply.html"><span>지역 공급</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/industrial-supply.html"><span>산업 공급</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/corporate-sponsorship.html"><span>기업 후원</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/legendary.html"><span>전설</span></a></div></li></ul></details></div></li></ul></details></div>
    <div class="branch"><a href="${root}articles/rush-hour.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 9v4l3 2M3 5l3-3m12 0 3 3M7 20l-2 2m12-2 2 2"/></svg><span>러시 아워</span></a><details class="category"><summary aria-label="Articles in Rush Hour"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/coach.html"><span>코치 방문</span></a></div></li>
      <li>
    <div class="branch"><a href="${root}articles/mini-games.html"><span>미니게임</span></a><details class="category"><summary aria-label="Articles in Mini-games"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/citrus-splash.html"><span class="portrait " style="--x:0%;--y:0%" aria-hidden="true"></span><span>시트러스 스플래시</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/paper-round.html"><span class="portrait " style="--x:25%;--y:0%" aria-hidden="true"></span><span>신문 배달</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/pizza-parade.html"><span class="portrait " style="--x:50%;--y:0%" aria-hidden="true"></span><span>피자 퍼레이드</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/perfect-pour.html"><span class="portrait " style="--x:75%;--y:0%" aria-hidden="true"></span><span>완벽한 따르기</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/market-pairs.html"><span class="portrait " style="--x:100%;--y:0%" aria-hidden="true"></span><span>마켓 짝 맞추기</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/crate-crane.html"><span class="portrait " style="--x:0%;--y:100%" aria-hidden="true"></span><span>상자 크레인</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/express-lift.html"><span class="portrait " style="--x:25%;--y:100%" aria-hidden="true"></span><span>급행 엘리베이터</span></a></div></li></ul></details></div></li>
      <li><div class="nav-page"><a href="${root}articles/streaks.html"><span>점수와 연속</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/boosts.html"><span>러시 아워 보상</span></a></div></li></ul></details></div></nav>
 <nav aria-label="Reference and development" class="nav-reference">
    <div class="branch"><a href="${root}articles/reference.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h.1M4 12h.1M4 18h.1M8 6h12M8 12h12M8 18h12"/></svg><span>참고 자료</span></a><details class="category"><summary aria-label="Articles in Reference"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/glossary.html"><span>용어집</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/all-pages.html"><span>전체 문서</span></a></div></li></ul></details></div>
    <div class="branch"><a href="${root}articles/developer-console.html"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v16H3zM7 9l3 3-3 3m6 0h4"/></svg><span>개발자 콘솔</span></a><details class="category"><summary aria-label="Articles in Developer Console"><svg class="ico caret" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><ul>
      <li><div class="nav-page"><a href="${root}articles/commands.html"><span>명령어</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/village-management.html"><span>마을 관리</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/records.html"><span>기록</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/replays.html"><span>리플레이</span></a></div></li>
      <li><div class="nav-page"><a href="${root}articles/leaderboard.html"><span>리더보드</span></a></div></li></ul></details></div></nav>`;
  $('#viewer').innerHTML=`<div class="view-tools"><span id="image-number"></span><a class="button original" target="_blank" rel="noopener" title="Open the full image" aria-label="Open the full image" href="#top"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="M14 4h6v6M4 14v6h6M20 4l-6 6M4 20l6-6"/></svg></a><button class="button exit" aria-label="Close screenshot" autofocus><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="m5 5 14 14M5 19 19 5"/></svg></button></div>
     <div class="view-body"><button class="button prev" aria-label="Previous screenshot"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button><div class="view-img"><img alt=""></div><button class="button next" aria-label="Next screenshot"><svg class="ico " aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div>
     <p id="image-caption"></p>`;
  const target=$(`#browse a[href="${goto(page)}"]`);
  if(target){
    target.setAttribute('aria-current','page');
    for(let branch=target.closest('.branch');branch;branch=branch.parentElement.closest('.branch')){
      branch.classList.add('current');
      $(':scope > details',branch).open=true;
    }
  }
  // One set of headings and facts serves both layouts.
  const icon=(path,cls='')=>`<svg class="ico ${cls}" aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  const link=(href,label)=>{
    const a=document.createElement('a');
    a.href=href;
    a.textContent=label;
    return a;
  };
  for(const a of $$('.crumb > a'))a.insertAdjacentHTML('afterend',icon('m9 5 7 7-7 7'));
  const rail=$('.rail');
  if(rail){
    const list=icon('M4 6h.1M4 12h.1M4 18h.1M8 6h12M8 12h12M8 18h12');
    const toc=document.createElement('nav');
    toc.className='on-this-page';
    toc.setAttribute('aria-label','On this page');
    toc.innerHTML=`<b>${list}On this page</b><ol></ol>`;
    const ol=$('ol',toc);
    for(const h of $$('.prose h2[id]')){
      const label=h.textContent;
      const li=document.createElement('li');
      li.append(link('#'+h.id,label));
      ol.append(li);
      const anchor=link('#'+h.id,'');
      anchor.className='anchor';
      anchor.setAttribute('aria-label','Link to '+label);
      anchor.innerHTML=icon('m9 15 6-6m-3-2 2-2a4 4 0 0 1 6 6l-2 2m-6 4-2 2a4 4 0 0 1-6-6l2-2');
      h.append(anchor);
    }
    rail.append(toc);
    const tools=document.createElement('div');
    tools.className='phone-tools';
    $('article h1').after(tools);
    function disclosure(content,glyph){
      const details=document.createElement('details');
      const summary=document.createElement('summary');
      summary.innerHTML=glyph;
      summary.append(content.getAttribute('aria-label'));
      summary.insertAdjacentHTML('beforeend',icon('m6 9 6 6 6-6','caret'));
      details.append(summary,content);
      tools.append(details);
    }
    const small=toc.cloneNode(true);
    small.classList.add('small-toc');
    disclosure(small,list);
    const facts=$('.fact-card',rail);
    if(facts)disclosure(facts.cloneNode(true),icon('M5 4h10a1 1 0 0 1 1 1v15H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm11 3h4v12a1 1 0 0 1-1 1h-3M8 9h4m-4 4h4m-4 4h3'));
  }
  const footer=$('footer');
  footer.insertAdjacentHTML('afterbegin',`<div><a href="${goto('glossary')}">Glossary</a> <a href="${goto('all-pages')}">All Pages</a> <a href="${goto('developer-console')}">Developer Console</a></div>`);
  $('a[href="#top"]',footer).insertAdjacentHTML('beforeend',' '+icon('M12 20V4M5 11l7-7 7 7'));
  const mobile=window.matchMedia('(max-width:1110px)');
  const theme=$('.theme');
  const themeLabel=()=>{theme.title=html.dataset.theme==='dark'?'Switch to day mode':'Switch to night mode';theme.setAttribute('aria-label',theme.title)};
  themeLabel();
  theme.addEventListener('click',()=>{
    html.dataset.theme=html.dataset.theme==='dark'?'light':'dark';themeLabel();
    try{localStorage.setItem('lbWikiTheme',html.dataset.theme)}catch{}
  });
  const browse=$('#browse'),openNav=$('.nav-toggle');
  function bringIntoView(){
    if(!target||!browse.offsetHeight)return;
    const b=browse.getBoundingClientRect(),a=target.getBoundingClientRect();
    if(a.bottom>b.bottom-10||a.top<b.top)browse.scrollTop+=a.top-b.top-b.height*.47;
  }
  function nav(open){
    const was=html.classList.contains('nav-open');
    html.classList.toggle('nav-open',open);
    $('.screen').hidden=!open;
    openNav.setAttribute('aria-expanded',open);
    for(const e of [$('#article'),$('#mast'),$('.skip')])e.inert=open;
    if(open){hideSearch();$('[data-close-nav]',browse).focus({preventScroll:true});bringIntoView()}
    else if(was)openNav.focus({preventScroll:true});
  }
  openNav.addEventListener('click',()=>nav(true));
  $$('[data-close-nav]').forEach(btn=>btn.addEventListener('click',()=>nav(false)));
  mobile.addEventListener('change',()=>nav(false));
  document.fonts.ready.then(bringIntoView);
  $$('.phone-tools details').forEach(el=>el.addEventListener('toggle',()=>{
    if(el.open)for(const other of $$('.phone-tools details'))if(other!==el)other.open=false;
  }));
  $$('.small-toc a').forEach(a=>a.addEventListener('click',()=>{
    a.closest('details').open=false;
  }));

  const form=$('#search'),q=$('#query'),panel=$('#search-panel'),matches=$('#matches'),label=$('.search-heading'),find=$('.mobile-find');
  let active=-1;
  function choose(idx,scroll=true){
    const list=$$('a[role=option]',matches);
    if(!list.length){active=-1;q.removeAttribute('aria-activedescendant');return}
    active=(idx+list.length)%list.length;
    list.forEach((a,i)=>a.setAttribute('aria-selected',i===active?'true':'false'));
    const a=list[active];
    q.setAttribute('aria-activedescendant',a.id);
    if(scroll){
      const frame=panel.getBoundingClientRect(),r=a.getBoundingClientRect();
      if(r.bottom>frame.bottom-4)panel.scrollTop+=r.bottom-frame.bottom+4;
      if(r.top<frame.top+4)panel.scrollTop-=frame.top-r.top+4;
    }
  }
  let loading=false,submitOnLoad=false;
  function results(){
    if(!globalThis.BayIndex){
      if(!loading){
        loading=true;
        const script=document.createElement('script');
        script.src=root+'assets/search-index.js';
        script.onload=()=>{if(document.activeElement===q){results();if(submitOnLoad){submitOnLoad=false;form.requestSubmit()}}};
        script.onerror=()=>{loading=false;label.textContent='Search index unavailable. Browse All pages instead.';panel.hidden=false};
        document.head.append(script);
      }
      return;
    }
    if(!q.value.trim()){panel.hidden=true;q.setAttribute('aria-expanded','false');matches.replaceChildren();choose(-1);return}
    panel.hidden=false;q.setAttribute('aria-expanded','true');
    const list=BaySearch.search(q.value);
    label.textContent=list.length?'Articles and sections':'No matching articles';
    matches.replaceChildren();
    for(const [idx,{page,section}] of list.entries()){
      const a=document.createElement('a'),title=document.createElement('b'),sub=document.createElement('span');
      a.id='match-'+idx;a.href=goto(page.slug,section?.id);
      a.setAttribute('role','option');a.tabIndex=-1;
      title.textContent=page.title;
      sub.textContent=section?section.label:page.title!==page.section?page.section:'';
      if(!sub.textContent)sub.hidden=true;
      a.append(title,sub);matches.append(a);
      a.addEventListener('pointermove',()=>choose(idx,false));
      a.addEventListener('click',()=>hideSearch());
    }
    if(!list.length){
      const p=document.createElement('p'),a=document.createElement('a');
      a.href=goto('all-pages');a.textContent='all pages';
      p.append('Try a shop name, a perk or a shorter phrase. You can also browse ',a,'.');
      matches.append(p);
    }
    choose(0,false);panel.scrollTop=0;
  }
  function showSearch(){
    html.classList.add('search-open');q.focus({preventScroll:true});q.select();results();
  }
  function hideSearch(focus=false){
    submitOnLoad=false;panel.hidden=true;html.classList.remove('search-open');q.setAttribute('aria-expanded','false');
    q.removeAttribute('aria-activedescendant');active=-1;
    if(document.activeElement===q)q.blur();
    if(focus&&find.offsetWidth)find.focus({preventScroll:true});
  }
  find.addEventListener('click',showSearch);
  q.addEventListener('focus',()=>{html.classList.add('search-open');results()});
  q.addEventListener('input',results);
  q.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(panel.hidden)results();choose(active+(e.key==='ArrowDown'?1:-1))}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();q.value='';hideSearch(true)}
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(!q.value.trim())return;
    if(!globalThis.BayIndex){submitOnLoad=true;results();return}
    const a=$('a[aria-selected="true"]',matches)||$('a',matches);
    if(a){hideSearch();location.assign(a.href)}
  });
  $('.search-close').addEventListener('click',()=>{q.value='';hideSearch(true)});
  document.addEventListener('pointerdown',e=>{if(html.classList.contains('search-open')&&!form.contains(e.target)&&!find.contains(e.target))hideSearch()});
  document.addEventListener('focusin',e=>{if(html.classList.contains('search-open')&&!form.contains(e.target)&&e.target!==find)hideSearch()});
  window.addEventListener('pageshow',e=>{if(e.persisted){hideSearch();nav(false)}});

  const shots=$$('a.photo'),viewer=$('#viewer'),zoom=$('.view-img',viewer),big=$('img',viewer);
  for(const a of shots){
    a.setAttribute('aria-label','Enlarge screenshot. '+$('img',a).alt);
    a.insertAdjacentHTML('beforeend','<span>'+icon('M14 4h6v6M4 14v6h6M20 4l-6 6M4 20l6-6')+'</span>');
  }
  let pic=0;
  function displayShot(n){
    pic=(n+shots.length)%shots.length;
    const a=shots[pic];
    big.src=a.href;big.alt=$('img',a).alt;
    big.style.setProperty('--native-size',$('img',a).getAttribute('width')+'px');
    zoom.classList.remove('magnify');zoom.scrollTop=zoom.scrollLeft=0;
    $('.original',viewer).href=a.href;
    $('#image-number').textContent=shots.length===1?'Screenshot':(pic+1)+' / '+shots.length;
    $('#image-caption').textContent=$('figcaption',a.closest('figure')).textContent;
    for(const b of $$('.prev,.next',viewer))b.hidden=shots.length<2;
  }
  if(viewer.showModal)shots.forEach((a,i)=>a.addEventListener('click',e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();displayShot(i);viewer.showModal();
  }));
  $('.exit',viewer).addEventListener('click',()=>viewer.close());
  $('.prev',viewer).addEventListener('click',()=>displayShot(pic-1));
  $('.next',viewer).addEventListener('click',()=>displayShot(pic+1));
  viewer.addEventListener('click',e=>{if([viewer,zoom,$('.view-body')].includes(e.target))viewer.close()});
  big.addEventListener('click',e=>{
    const box=big.getBoundingClientRect(),x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height;
    if(zoom.classList.toggle('magnify')){
      zoom.scrollLeft=big.offsetWidth*x-zoom.clientWidth/2;
      zoom.scrollTop=big.offsetHeight*y-zoom.clientHeight/2;
    }
  });
  let firstTouch;
  zoom.addEventListener('touchstart',e=>{firstTouch=e.touches.length===1?e.touches[0]:null},{passive:true});
  zoom.addEventListener('touchend',e=>{
    if(!firstTouch||zoom.classList.contains('magnify'))return;
    const end=e.changedTouches[0],diff=end.pageX-firstTouch.pageX;
    if(Math.abs(diff)>58&&Math.abs(diff)>Math.abs(end.pageY-firstTouch.pageY)*2)displayShot(pic+(diff<0?1:-1));
    firstTouch=null;
  },{passive:true});
  document.addEventListener('keydown',e=>{
    if(viewer.open){
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();displayShot(pic+(e.key==='ArrowLeft'?-1:1))}
      return;
    }
    if(html.classList.contains('nav-open')){if(e.key==='Escape')nav(false);return}
    if(e.key==='Escape'&&html.classList.contains('search-open'))hideSearch(true);
    const typing=e.target.matches('input,select,textarea,[contenteditable]');
    if((!typing&&e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey)||((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')){
      e.preventDefault();showSearch();
    }
  });

  const roster=$('.crew-search input');
  if(roster){
    const people=$$('#portraits figure'),who=$('.who');
    roster.addEventListener('input',()=>{
      const name=roster.value.trim().toLowerCase();
      for(const person of people)person.hidden=!person.dataset.person.toLowerCase().includes(name);
      who.hidden=people.some(person=>!person.hidden);
      who.textContent='No match. Try the first few letters of their name.';
    });
  }
  for(const plate of $$('.plate')){
    for(const btn of $$('[data-zone]',plate)){
      btn.addEventListener('click',()=>{
        const number=btn.dataset.zone;
        for(const zone of $$('[data-zone]',plate))zone.setAttribute('aria-pressed',zone.dataset.zone===number?'true':'false');
        for(const info of $$('[data-info]',plate))info.classList.toggle('selected',info.dataset.info===number);
        const text=$('.plate-text',plate);
        if(text.getBoundingClientRect().bottom>innerHeight)text.scrollIntoView({block:'nearest'});
      });
    }
  }

  const tabs=$$('.table-box'),line=$('.reading-line');
  const links=$$('.rail .on-this-page li a').map(a=>[a,document.getElementById(a.hash.slice(1))]);
  let here=null,pending=false;
  function reading(){
    pending=false;
    const total=html.scrollHeight-innerHeight;
    const progress=total>0?Math.max(0,Math.min(1,scrollY/total)):0;
    line.style.setProperty('--read',progress);
    let next=null;
    for(const [a,section] of links)if(section&&section.getBoundingClientRect().top<=130)next=a;
    if(links.length&&progress>=.998)next=links[links.length-1][0];
    if(here===next)return;
    here?.classList.remove('here');here=next;
    if(here){
      here.classList.add('here');
      const side=here.closest('nav');
      if(!side.clientHeight)return;
      const bound=side.getBoundingClientRect(),r=here.getBoundingClientRect();
      if(r.top<bound.top||r.bottom>bound.bottom)side.scrollTop+=r.top-bound.top-side.clientHeight/2;
    }
  }
  const refresh=()=>{if(!pending){pending=true;requestAnimationFrame(reading)}};
  const controls=new Map();
  function tableTools(t,index){
    const top=document.createElement('div'),btn=document.createElement('button'),guide=document.createElement('span');
    top.className='table-tools';btn.type='button';btn.textContent='Show as list';
    btn.setAttribute('aria-pressed','false');
    t.id=t.id||'table-'+index;btn.setAttribute('aria-controls',t.id);
    guide.textContent='Scroll across ↔';
    top.append(guide,btn);t.before(top);
    const cols=[...t.querySelectorAll('thead th')].map(x=>x.textContent.trim());
    for(const cell of t.querySelectorAll('td')){
      cell.dataset.column=cols[cell.cellIndex];
      // Keep multiple inline links or superscripts in a single column in list view.
      const group=document.createElement('div');
      while(cell.firstChild)group.append(cell.firstChild);
      cell.append(group);
    }
    btn.addEventListener('click',()=>{
      const list=t.classList.toggle('as-list');
      t.scrollLeft=t.scrollTop=0;
      btn.textContent=list?'Show as table':'Show as list';
      guide.textContent=list?'One row at a time':'Scroll across ↔';
      btn.setAttribute('aria-pressed',String(list));sizeTables();
    });
    controls.set(t,top);return top;
  }
  const sizeTables=()=>{
    for(const [i,t] of tabs.entries()){
      const more=t.scrollWidth>t.clientWidth+2,list=t.classList.contains('as-list');
      let top=controls.get(t);
      if(more&&!top)top=tableTools(t,i);
      if(top)top.hidden=!list&&!more;
      t.classList.toggle('h-scroll',more&&!list);
      t.tabIndex=more||t.scrollHeight>t.clientHeight+2?0:-1;
    }
    refresh();
  };
  $$('.fold').forEach(el=>el.addEventListener('toggle',sizeTables));
  window.addEventListener('scroll',refresh,{passive:true});
  window.addEventListener('resize',sizeTables);
  document.fonts.ready.then(sizeTables);
  window.addEventListener('load',sizeTables);
  const expanded=[];
  window.addEventListener('beforeprint',()=>{for(const d of $$('.fold:not([open])')){d.open=true;expanded.push(d)}});
  window.addEventListener('afterprint',()=>{expanded.splice(0).forEach(d=>d.open=false)});
  for(const el of $$('[data-lot]')){
    const paired=$$('[data-lot="'+el.dataset.lot+'"]');
    for(const ev of ['focus','mouseenter','blur','mouseleave'])el.addEventListener(ev,()=>paired.forEach(a=>a.classList.toggle('lit',ev==='focus'||ev==='mouseenter')));
  }
})();
