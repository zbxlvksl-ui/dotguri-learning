const icons={
 gear:'<path d="M10 2h4l.7 2.7 2.3 1.4 2.7-.8 2 3.5-2 2v2.5l2 2-2 3.5-2.7-.9-2.3 1.4L14 22h-4l-.7-2.7L7 18l-2.7.8-2-3.5 2-2v-2.6l-2-2 2-3.5 2.7.9 2.3-1.4Z"/><circle cx="12" cy="12" r="3.6"/>',
 book:'<path d="M3 5Q8 3 12 6Q16 3 21 5V20Q16 18 12 21Q8 18 3 20ZM12 6V21"/>',
 stats:'<path d="M4 20v-7h3v7ZM10.5 20V4h3v16ZM17 20V9h3v11Z"/>',
 home:'<path d="M3 10 12 3l9 7v10h-6v-6H9v6H3Z"/>',
 drawer:'<path d="M3 4h18v16H3zM3 12h18M10 8h4m-4 8h4"/>',
 fire:'<path fill="#ff873f" stroke="none" d="M13 1C15 9 5 9 7 3 2 8 1 13 3 17a10 10 0 0 0 18-5q-1-5-4-6c1 4-2 5-2 5s2-5-2-10Z"/><path fill="#ffde73" stroke="none" d="M13 12c0 3-5 3-4 7s8 3 7-2c0-2-1-4-3-5Z"/>',
 leaf:'<path d="M20 3C15 6 7 2 4 10c-3 9 9 14 14 5 2-4 2-9 2-12ZM3 21l12-11"/>',
 next:'<path d="M4 12h16m-7-7 7 7-7 7"/>', back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
 right:'<path d="m9 6 6 6-6 6"/>', close:'<path d="M6 6l12 12M6 18 18 6"/>',
 light:'<path d="M9 17c0-3-4-4-4-8a7 7 0 0 1 14 0c0 4-4 5-4 8Zm1 4h4"/>',
 check:'<path d="m4 12 5 5L20 6"/>',enter:'<path d="M20 5v10H4m6-6-6 6 6 6"/>',
 expand:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
 star:'<path fill="currentColor" stroke="none" d="M12 0Q13 11 24 12 13 13 12 24 11 13 0 12 11 11 12 0Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 erase:'<path d="M2 12l6-7h14v14H8ZM12 9l6 6m0-6-6 6"/>',
 down:'<path d="m5 9 7 7 7-7"/>'
};
function icon(n){return `<svg viewBox="0 0 24 24" stroke-width="1.85" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]}</svg>`}
const art=k=>`<img class="${k}" src="dot_${k}.png" alt="">`;
function btn(command,body,cls='',name='') {
 const [action,arg]=command.split(/:(.*)/);
 const key=['practice','word'].includes(action)?'sense':action==='resume'?'index':'lang';
 const value=action==='word'?` data-lang="${Study.words.get(arg).lang}"`:'';
 return `<button type="button" data-action="${action}" ${arg?`data-${key}="${esc(arg)}"`:''}${value} class="${cls}" ${name?'aria-label="'+name+'"':''}>${body}</button>`;
}
function meter(n,total,segments=false) {
 const inside=segments?Array.from({length:total},(_,i)=>`<span class="${i<n?'filled':''}"></span>`).join(''):
   `<svg width="100%" height="100%" viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true"><rect width="${total?100*n/total:0}" height="1" fill="var(--tone)"/></svg>`;
 return `<div class="meter" role="progressbar" aria-label="완료 수" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${total}">${inside}</div>`;
}
const daily=()=>Progress.daily(state,today());
const head=()=>`<header class="head"><div class="brand">${icon('star')}돝구리 어학</div>${btn('settings',icon('gear'),'setting','학습 설정')}</header>`
const nav=()=>`<nav class="foot" aria-label="주 메뉴">${['home','collection','stats'].map((v,i)=>btn(v,icon(v==='collection'?'book':v)+['학습','도감','통계'][i]).replace('<button','<button '+(screen===v?'aria-current="page"':''))).join('')}</nav>`
const back=title=>`<div class="topline">${btn('close',icon('back'),'','뒤로')}<b>${title}</b></div>`
const line=(k,v)=>`<div class="line"><span class="muted">${k}</span><b>${v}</b></div>`
const tabs=()=>`<div class="tabs">${['en','ja'].map(l=>btn('switch:'+l,names[l]).replace('<button',`<button aria-pressed="${lang===l}"`)).join('')}</div>`
const spark=()=>'<div class="sparkle">'+icon('star').repeat(4)+'</div>'
const score=p=>`<div class="metrics">${[['오늘 달성도',p.score,'점'],['연속 학습',p.streak,'일'],['오늘 발견',p.now.found,'개']].map(([k,v,u])=>`<div><span>${k}</span><b>${v}<small>${u}</small></b></div>`).join('')}</div>`
function previous(k) {
 const s=state[k];
 const resume=(a,command)=>btn(command,names[k]+' '+esc(a.start || '이전')+(a.extra?' 추가':'')+' 이어서 풀기 · '+a.results.length+'/'+a.questions.length,'history');
 return (s.active && s.active.start!==today()?resume(s.active,'start:'+k):'')+
   (s.paused || []).map((a,i)=>a.start===today()?'':resume(a,'resume:'+i).replace('<button','<button data-lang="'+k+'"')).join('');
}
function home(){
 const date=today();
 const formatted=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'long'}).format(new Date());
 const current=k=>[state[k].active,...(state[k].paused || [])].find(a=>a?.start===date);
 const start=k=>(state[k].active && state[k].active.start!==date || !state[k].active && current(k)?'today:':'start:')+k;

 const p=daily(),done=p.score===100,l=(p.complete('en')&&!done || !p.target.en && p.target.ja)?'ja':'en',other=l==='en'?'ja':'en'
 const label=k=>!p.target[k]&&!current(k)?names[k]+' 준비된 문제가 없어요':names[k]+' '+(current(k)?(current(k).extra?'추가 학습 이어서':'이어서 풀기'):p.complete(k)?'추가 학습':previous(k)?'오늘 새로 시작':'시작하기')
 const course=Lessons.hasCourse && !demo?btn('course',Lessons.course?'기존 10개 과정 열기':'영어·일본어 각 '+Lessons.courseSize+'개 시범 학습'+icon('right'),'actionTwo'):''
 const startButton=(k,text,cls)=>btn(start(k),text,cls).replace('<button',!p.target[k]&&!current(k)?'<button disabled':'<button');
 const last=k=>state[k].history.at(-1)?.day===date?btn('finish:'+k,names[k]+' 최근 결과 보기'+icon('right'),'history'):''
  const rays=Array.from({length:40},(_,i)=>`<path transform="rotate(${-140+i*280/39} 120 120)" d="M120 12v${i%5?8:12}" opacity="${i<Math.round(p.score*.4)?1:.26}" stroke="${i<Math.round(p.score*.4)?'#94f2d5':'#bac4f7'}" stroke-width="4" stroke-linecap="round"/>`).join('');

 return `<main class="home">${head()}<div class="stage"><div class="streak">${icon('fire')}${p.streak?p.streak+'일 연속 학습':'오늘의 첫 학습'}</div>
 <div class="orbit">${spark()}<svg class="arc" viewBox="0 0 240 240" aria-hidden="true">${rays}</svg>${art(done?'cheer':'laptop')}</div>
 <div class="dayPoints">오늘 달성도 <b>${p.score}</b><small>/ 100점</small></div></div>
 <div class="focus"><div class="pairTitle"><span>${Lessons.course?Lessons.courseSize+'개 시범 · '+(link?.device?'기기 연결됨':'이 기기에 저장'):done?'목표 달성':'오늘의 학습'}</span><small>오늘 발견 ${p.now.found}개</small></div>
 <h1>${done?'두 언어 모두 마쳤어요':!p.target[l]?'문항을 준비하고 있어요':p.now[l]?names[l]+' '+(p.target[l]-p.now[l])+'문제 남았어요':names[l]+'부터 시작할까요?'}</h1>
 <div class="enProgress"><span>${names[l]}</span><strong>${p.now[l]} / ${p.target[l]}문항</strong></div>${meter(p.now[l],p.target[l])}
 ${startButton(l,label(l)+icon('next'),'mainBtn')+previous(l)+last(l)}
 ${startButton(other,`<span><b class="miniFlag">${other==='ja'?'あ':'A'}</b>${label(other)}</span><span><small>${p.now[other]} / ${p.target[other]}문항</small>${icon('right')}</span>`,'actionTwo')+previous(other)+last(other)}
 ${Lessons.core?.length && !state.en.active?btn('core','영어 핵심 동사 6개 연습 · 이 기기에 저장'+icon('right'),'actionTwo'):''}
 ${course}${pick()||'<div class="row small"><span>'+formatted+'</span><span>'+languages.filter(p.complete).length+' / 2 완료</span></div>'}</div></main>${nav()}`
}
function blanks(target,lang){
 const parts=target.trim().split(/\s+/u)
 const lines=parts.map(word=>{
   const letters=[...word].filter(c=>/\p{L}/u.test(c)).length
   const size=Math.min(6,lang==='ja'?letters:Math.ceil(letters/2))
   return `<span class="blank size-${size}" role="img" aria-label="빈칸"></span>`
 }).join('')
 return parts.length===1?lines:`<span class="phrase-blanks">${lines}</span>`
}
function furigana(text,reading){
 if(!state.furigana || !reading) return text
 const parts=text.split(/([\p{Script=Han}々]+)/u)
 // Match kana outside the kanji runs to keep okurigana out of the ruby.
 const pattern=parts.map((part,i)=>i%2?'(.+?)':part.replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-96))).join('')
 const match=reading.match(new RegExp('^'+pattern+'$','u'))
 if(!match) return text
 return parts.map((part,i)=>i%2?`<ruby>${part}<rt>${match[(i+1)/2]}</rt></ruby>`:part).join('')
}
const wordLabel=w=>w.lang==='ja'?furigana(w.base,w.reading):w.base
const plainReading=w=>state.furigana && w.lang==='ja'?'':w.reading
function sentence(e,show=true){
 const target=e.targets[0]
 const language=e.sense.slice(0,2)
 const reading=language==='ja' && show?e.targets.find(t=>/^[ぁ-ゖー]+$/u.test(t)):''
 const answer=show?`<mark>${furigana(target,reading)}</mark>`:blanks(target,language)
 return e.sentence.slice(0,e.start)+answer+e.sentence.slice(e.end)
}
function play(){
 const a=active(),q=question(),{w,e}=Study.item(q),r=q.result,meaning=q.type==='meaning',total=a.questions.length
 const title=meaning?'뜻 맞히기':'빈칸 채우기'
 const report=q.lastWrong?reviewButton(q):''
 const choiceToggle=lang==='ja' && !meaning?btn('choices',q.showChoices?'직접 입력':'보기로 풀기','hint'):''
 const choices=q.showChoices?`<div class="choices">${q.choices.map((text,i)=>
   `<button type="button" data-action="choice" data-index="${i}" lang="ja">${esc(text)}</button>`).join('')}</div>`:''
 const field=`<form id="form" class="entry"><div class="tools">${(q.showChoices?'':btn('hint',icon('light')+'힌트','hint'))+choiceToggle+btn('skip','모르겠어요')}</div>
 ${choices}
 ${q.showChoices?'':`
 <div class="field"><input id="answer" lang="${meaning?'ko':lang}" maxlength="150" aria-label="답 입력" aria-describedby="feedback clue remaining" placeholder="${meaning?'한국어 뜻을 입력하세요':lang==='ja'?'히라가나만 입력해도 돼요':'영어 표현을 입력하세요'}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" value="${esc(q.raw)}">
 <button type="button" data-action="submit-answer" class="submit" aria-label="제출하기">${icon('next')}</button></div>`}</form>`
 const status=r?.pending?'검토 대기 · 정답률에서 제외':r?.kind==='alternative'?'다른 표현도 맞아요':r?.clean?'정답이에요':r?.ok?r.retries?'다시 맞혔어요':'힌트로 맞혔어요':r?.kind==='skip'?'표현을 확인해요':'정답을 확인해요'
 const review=r?`<div class="review" role="status"><div class="eyebrow">${r.ok?icon('check'):icon('book')} ${status}</div>
 <strong lang="${lang}">${wordLabel(w)}</strong> ${plainReading(w)} · ${esc(Study.meanings(w,e)[0])}
 <p>${['alternative','pending','form'].includes(r.kind) || (r.kind==='wrong' && Object.values(e.errors).includes(q.feedback))?esc(q.feedback):e.note}</p>${q.raw?'<p>내 답 · '+esc(q.raw)+'</p>':''}
 ${r.reunion&&!r.pending?`<div class="reunion"><b class="gold">${icon('star')} 기억의 재회</b><p>${esc(r.reunion)}</p></div>`:''}
 ${report+btn('next',(a.index+1===total?'결과 보기':'다음 문제')+icon('next'),'mainBtn').replace('<button','<button id="next"')}</div>`:''
 return `<main class="quiz"><div class="qhead">${btn('home',icon('back'),'','학습 메인으로')+meter(a.results.length,total,true)}<strong>${a.index+1} <span>/ ${total}</span></strong></div>
 <div class="work"><div class="prompt"><div class="qtop"><b>${names[lang]} · ${a.start!==today()?esc(a.start || '이전')+' · ':''}${a.extra?'추가 · ':''}${title}</b><span>${meaning&&!r?e.scene.split(' · ')[0]:e.scene}</span></div>
 <div tabindex="-1" class="sentence ${lang}" lang="${lang}">${meaning&&!r?wordLabel(w):sentence(e,!!r)}</div>
 <p class="context" lang="${meaning&&!r?lang:'ko'}">${meaning&&!r?sentence(e):e.translation}</p>
 ${r?'':`<div role="status"><p class="aux" id="clue"></p><p class="warn" id="feedback"></p><small class="warn" id="remaining"></small><div id="report"></div></div>`}</div>${review||field}</div></main>`
}
function example(e,label=e.scene){
 return `<div class="example"><small class="accent">${label}</small><b lang="${e.sense.slice(0,2)}">${sentence(e)}</b><p>${e.translation}</p></div>`
}
function pick(){
 const x=state.picks?.[today()]
 if(!x)return ''
 const e=Study.examples.get(x.example),w=Study.words.get(e?.sense)
 if(!w||!state[w.lang].found[w.id])return ''
 return `<section class="pick"><div class="gold">${icon('star')} 오늘의 단어</div><h2>${wordLabel(w)} <small class="muted">${esc(Study.meanings(w,e)[0])}</small></h2><p>${esc(x.why)}</p>${example(e)+btn('word:'+w.sense,'도감 상세 보기'+icon('next'),'link')}</section>`
}
const token=w=>btn('word:'+w.sense,wordLabel(w),'token')
const duration=ms=>Math.floor(ms/60000)+'분 '+Math.floor(ms/1000)%60+'초'
function metrics(rows){
 const m=Study.stats(rows)
 return line('첫 정답률',m.count?Math.round(100*m.first/m.count)+'% · '+m.first+' / '+m.count:'—')+line('도움 사용',m.helped+'문항')+line('재시도 성공',m.retried?m.recovered+' / '+m.retried:'—')+line('검토 대기',m.pending+'문항')
}
function newContext(r){
 const past=Study.rows(state[Study.words.get(r.sense).lang])
 return !r.newWord&&!past.slice(0,past.indexOf(r)).some(x=>x.example===r.example)
}
function finish(){
 const h=state[lang].history.at(-1),{found,recalled}=Progress.summary(h)
 const list=rows=>rows.map(r=>token(Study.words.get(r.sense))).join('')
 const fresh=h.results.filter(newContext)
 return `<div class="split"><section><div class="hero"><div><span class="eyebrow">${names[lang]} · ${h.extra?'추가 학습':esc(h.start || h.day)+' 기본 학습'}</span><h1>${h.results.length}문제 다 풀었어요!</h1><p class="muted">${duration(h.ms)} · 새 단어 ${found.length}개</p></div>${art('cheer')}</div>
 ${score(daily())}${h.extra?'<p class="muted">추가 학습은 오늘 점수에 더하지 않아요.</p>':''}
 ${celebration(newAwards,found)}
 ${pick()}</section><section><h2>이번 학습에서 발견한 단어 ${found.length}개</h2>${list(found)}
 ${fresh.map(r=>`<section class="fresh"><h3 class="gold">${icon('star')} 새 상황 발견 · ${Study.words.get(r.sense).base}</h3>${example(Study.examples.get(r.example))+btn('word:'+r.sense,'만난 예문 비교하기'+icon('right'),'link')}</section>`).join('')}
 <h3>도움 없이 떠올린 표현 ${recalled.length}개</h3>${list(recalled)}
 ${metrics(h.results)+btn('home','학습으로 돌아가기','mainBtn')+btn('collection','도감 열기'+icon('right'),'link')}</section></div>`
}
function collection(){
 const s=state[lang],{pool,count,groups,filtered}=Progress.catalog(s,lang,group,visibility)
 const examples=new Map();
 for (const r of Study.rows(s)) {
   if (!examples.has(r.sense)) examples.set(r.sense,new Set());
   examples.get(r.sense).add(r.example);
 }
 const option=(v,t,x)=>`<option value="${v}" ${x===v?'selected':''}>${t}</option>`
 const total=Object.keys(state.en.found).length+Object.keys(state.ja.found).length
 return `<div class="split"><section><div class="hero"><div><span class="eyebrow">두 언어 합산 ${total}개</span><h1>단어 도감</h1>${meter(count(pool),pool.length)}<b>${names[lang]} ${count(pool)} / ${pool.length}개 발견</b></div>${art('memo')}</div>
 ${btn('awards',icon('star')+' 수집 도장 · '+Object.keys(state.stamps||{}).length+'개 '+icon('right'),'link')}</section>
 <section>${tabs()}<div class="filters"><select id="group" aria-label="분류">${option('','전체 분류',group)+groups.map(g=>option(g.id,Progress.label(g)+' · '+[...g.ids].filter(id=>s.found[id]).length+'/'+g.ids.size,group)).join('')}</select><select id="visibility" aria-label="상태">${['전체','발견','미발견'].map((v,i)=>option(['all','found','hidden'][i],v,visibility)).join('')}</select></div>
 <input type="search" id="search" class="search" aria-label="발견한 표현 검색" placeholder="발견한 표현, 읽기 또는 뜻 검색" value=""><p class="muted" id="matches" role="status">${filtered.length?filtered.length+'개':'조건에 맞는 표현이 없어요.'}</p>
 ${filtered.map(w=>s.found[w.id]?btn('word:'+w.sense,`<span><strong lang="${lang}">${wordLabel(w)}</strong><small>${plainReading(w)} ${w.meanings[0]} · 만난 예문 ${examples.get(w.sense)?.size || 0}개</small></span>${icon('right')}`,'listrow'):`<div class="listrow muted"><span>미발견<small>${w.category} · 난이도 ${w.level}</small></span>${icon('book')}</div>`).join('')}</section></div>`
}
function historyResult(r) {
 const result=r.pending?'검토 대기':r.kind==='alternative'?'대체 정답':r.clean?'첫 정답':
   r.ok?r.retries?'재시도 성공':'도움 사용 정답':r.kind==='skip'?'모르겠어요':'오답';
 return result+(r.help?' · 힌트':'')+(r.retries?' · 재시도 '+esc(r.retries)+'회':'');
}
function detail(){
 const sense=selectedSense,date=today()
 const w=Study.words.get(sense),s=state[w.lang],{seen,examples,m}=Progress.wordHistory(s,w,Study.rows(s))
 return back('단어 상세')+`<div class="split"><section><span class="eyebrow">${names[w.lang]} · ${w.category} · 난이도 ${w.level}</span>
 <h1 lang="${w.lang}">${wordLabel(w)}</h1><p class="muted">${plainReading(w)} ${w.pos}</p><p>${w.meanings.join(' / ')}</p>
 ${line('첫 발견',esc(s.found[w.id]))+line('회상 단계',esc(m.stage)+'단계'+(Study.weak(m)?' · 취약':''))+line('복습 예정',esc(m.due))}
 ${s.active || s.paused?.length?btn(s.active?'start:'+w.lang:'resume:0','진행 중인 학습 이어서 풀기','mainBtn')+'<p class="muted">학습을 마치면 이 단어만 다시 풀 수 있어요.</p>':btn('practice:'+sense,'다시 풀기'+icon('next'),'mainBtn')}</section>
 <section><h2>만난 예문 ${examples.length}개</h2>${examples.map((id,i)=>{
 const e=Study.examples.get(id),fresh=i>0&&seen.find(r=>r.example===id).day===date
 return example(e,(fresh?'✦ 새 상황 발견 · ':'')+e.scene)
 }).join('')}<h2>학습 이력 ${seen.length}회</h2>${seen.reverse().map(r=>line(esc(r.day)+' · '+(r.type==='blank'?'빈칸':'뜻'),historyResult(r))).join('')}</section></div>`
}
function stats(){
 const date=today()
 const p=daily(),s=state[lang],{rows,medianMs,weak}=Progress.statistics(s)
 const {offset,dates,partial,full}=Progress.monthView(p,month)
 return `<div class="split"><section><h1>학습 통계</h1>${score(p)}
 <div class="row calendar-head">${btn('prev',icon('back'),'setting','이전 달')}<b>${month.slice(0,4)}년 ${Number(month.slice(5))}월</b>${btn('forward',icon('next'),'setting','다음 달').replace('<button',month===date.slice(0,7)?'<button disabled':'<button')}</div>
 <div class="calendar">${[...'일월화수목금토'].map(c=>'<b class="muted">'+c+'</b>').join('')+'<i></i>'.repeat(offset)+dates.map(({day,mark})=>`<span class="${mark==='full'?'full':mark}" ${day===date?'aria-current="date"':''} aria-label="${day} ${mark==='full'?'두 목표 달성':mark?'학습':'기록 없음'}">${Number(day.slice(-2))}</span>`).join('')}</div>
 <div class="legend"><span><i class="partial"></i>기본 학습 ${partial}일</span><span><i class="full"></i>두 목표 달성 ${full}일</span></div></section>
 <section>${tabs()+line('누적 발견',Object.keys(s.found).length+'개')+metrics(rows)+line('기본 학습 시간 중앙값',medianMs===null?'—':duration(medianMs))}
 <h2>취약 표현</h2><p class="muted">최근 채점 3회 중 2회 이상 놓친 표현이에요.</p>${weak.map(token).join('')||'<p>아직 없어요.</p>'}
 <h2>완료한 학습</h2>${s.history.slice().reverse().map(h=>line(esc(h.start || h.day)+' · '+(h.extra?'추가':'기본'),h.results.length+'문항 · '+duration(h.ms)+' · 재시도 '+Study.stats(h.results).retries+'회')).join('')||'<p>학습을 마치면 기록이 쌓여요.</p>'}</section></div>`
}

function celebration(ids,found,earned=false) {
  if (!ids?.length) return '';
  const id=['count:1000','count:500','count:100','count:1'].find(k=>ids.includes(k)) || ids[0];
  const badge={
    'count:1':art('drawer')+(found.length?Study.words.get(found[0].sense).base:''),
    'count:100':'<div class="medal">100</div>',
    'count:500':art('cheer'),
    'count:1000':'<div class="medal">1,000</div>밤의 공부방 · 기념 카드'
  }[id] || '<div class="medal">✓</div>';
  return '<section class="award'+(earned?' earned':'')+'"><div class="eyebrow">'+icon('star')+
    (earned?' 획득한 기념 도장':' 새로 받은 기념 도장')+'</div>'+
    badge+'<h2>'+esc(state.stamps[id].title)+'</h2>'+
    ids.filter(k=>k!==id).map(k=>esc(state.stamps[k].title)).join(' · ')+'</section>';
}
function awards() {
  const latest=Object.keys(state.stamps).at(-1);
  const first=languages.flatMap(l=>Study.rows(state[l])).filter(r=>r.newWord)
    .sort((a,b)=>a.day.localeCompare(b.day) || a.at-b.at);
  return back('수집 도장')+'<h1>내 도장</h1>'+
    (Object.values(state.stamps).map(x=>line(icon('star')+esc(x.title),esc(x.day))).join('') ||
    '<p>첫 단어를 만나면 도장이 생겨요.</p>')+
    '<p class="muted">검수 세트는 분류 완성 도장 대상에서 제외돼요.</p>'+
    (latest?celebration([latest],first,true):'');
}
function filterWords(raw) {
  const query=Study.normalize(raw,'en');
  let count=0;
  for (const el of app.querySelectorAll('.listrow')) {
    const w=Study.words.get(el.dataset.sense);
    el.hidden=!!query && (!w || !Study.normalize([w.base,w.reading,...w.meanings].join(' '),'en').includes(query));
    if (!el.hidden) count++;
  }
  $('#matches').textContent=count?count+'개':'검색 결과가 없어요.';
}
function render() {
  if (screen==='home') return home();
  if (screen==='play') return play();
  const root=['collection','stats'].includes(screen);
  const content=({settings,collection,stats,detail,finish,awards})[screen]();
  return '<main>'+(root?head():'')+'<div class="page '+(['settings','awards'].includes(screen)?'narrow':'')+'">'+
    (screen==='finish'?'<div class="topline">'+btn('home',icon('back'),'','학습으로')+'학습 결과</div>':'')+
    content+'</div></main>'+(root?nav():'');
}
function settings() {
  const goals=daily().target;
  return back('설정')+`<h1>학습 설정</h1>
    <label class="line">문제를 열면 입력창에 바로 포커스<input class="toggle" type="checkbox" id="focus" ${state.focus?'checked':''}></label>
    <label class="line">모션 줄이기<input class="toggle" type="checkbox" id="motion" ${state.still?'checked':''}></label>
    <label class="line">일본어 학습 단어에 히라가나 표시<input class="toggle" type="checkbox" id="furigana" ${state.furigana?'checked':''}></label>
    <label class="line">일본어 빈칸은 직접 입력부터<input class="toggle" type="checkbox" id="directJapanese" ${state.directJapanese?'checked':''}></label>
    <h2>오늘의 기본 목표</h2>${line('영어 · 일본어',goals.en===goals.ja?'각 '+goals.en+'문항':goals.en+' · '+goals.ja+'문항')+line('하루 기준','한국 시간 · 시작일')}
    <p class="muted">검수용 문항으로 구성했어요. 언어마다 최대 50점이고, 추가 학습은 점수에 더하지 않아요.</p>
    ${link && !locked ? deviceSettings() : `<h2>계정 미연결 · 로컬 학습</h2><p class="muted">${locked?'이 탭에서만 연습해요. 기록을 저장하지 않아요.':'답안과 검토 후보는 이 브라우저에만 저장돼요. 같은 주소를 열어 이어서 풀어 주세요.'}</p>`}
    ${btn('close','확인','mainBtn')}`;
}
