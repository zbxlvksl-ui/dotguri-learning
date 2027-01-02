'use strict';
const $ = sel => document.querySelector(sel);
const app = $('#app');

const names = {en:'영어',ja:'일본어'};
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>Study.day();
const languages=['en','ja'];
let state=Study.initial(), locked=false;
function warn(message) {$('#notice').hidden=false; $('#notice').textContent=message;}
const demo=location.search==='?demo=1';
let client, writer, ready=false, link, journal=LocalStudy.journal;
function boot(stored,failed=false) {
  if (demo) {
    locked=true;
    state=sampleHistory(today());
    warn('합성 이력 체험 · 실제 진도를 읽거나 저장하지 않아요. 새로고침하면 처음부터 시작해요.');

  } else if (!failed) {
    try {
      if (link?.device) {
        const pending=JSON.parse(localStorage.getItem(journal) || 'null');
        state=LocalStudy.validate(pending && pending.serial>(stored?.serial ?? -1)?pending:
          stored || {...Study.initial(),serial:0});
      } else state=LocalStudy.recover(localStorage,stored);
      writer=crypto.randomUUID();
    } catch {failed=true;}
  }
  if (failed) {
    locked=true;
    warn('기존 저장본을 확인하지 못했어요. 덮어쓰지 않고 이 탭에서만 연습해요. 새로고침으로 다시 시도해 주세요.');
  }
  // Apply the new default once, including devices that saved the old off setting.
  const applyReadingDefault=!state.furiganaDefaultApplied;
  if (applyReadingDefault) {
    state.furigana=true;
    state.furiganaDefaultApplied=true;
  }
  Progress.collect(state,today());
  document.body?.classList.toggle('still',!!state.still);
  ready=true;
  if (client && (applyReadingDefault || !stored || state.serial>stored.serial)) save();
  if (!demo && !locked && !client) warn('IndexedDB를 사용할 수 없어 이 브라우저의 임시 저장본만 사용해요.');
  const entry=(!demo && history.state) || {view:'home',l:'en'};
  try { history.replaceState(entry,'',location.href); } catch { /* file: */ }
  restoreView(entry);
}
function save(schedule=true) {
  if (locked || !ready) return;
  state.serial++;
  state.writer=writer;
  const raw=JSON.stringify(state);
  let journaled=false;
  try {
    localStorage.setItem(journal,raw);
    journaled=true;
  } catch {warn('임시 저장 공간이 부족해요. 저장이 끝날 때까지 기다려 주세요.');}
  if (!client) {
    if (!journaled) warn('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
    return;
  }
  const serial=state.serial;
  client.checkpoint(JSON.parse(raw)).then(()=>{
    if (serial!==state.serial || locked) return;
    if (schedule && link?.device) scheduleSync();
    $('#notice').hidden=true;
    if (journaled && localStorage.getItem(journal)===raw) localStorage.removeItem(journal);
  }).catch(()=>{
    if (serial===state.serial && !locked) warn(journaled?'임시 저장했어요. 새로고침하면 다시 저장해요.':'저장하지 못했어요. 탭을 닫기 전에 저장 공간을 확인해 주세요.');
  });
}
let lang='en', screen='home', tick=null;
const active=()=>state[lang].active;
const question=()=>Study.current(state[lang]);
let month=today().slice(0,7), visibility='all', group='', selectedSense='', newAwards=[];

function pause() {
  if (tick!==null && active()) active().ms+=Math.max(0,performance.now()-tick);
  tick=null;
}
function resume() {
  if (screen==='play' && !document.hidden && tick===null && active()) tick=performance.now();
}
let origin;
function position() {
  return {view:screen,l:lang,sense:selectedSense,origin,group,visibility,month,
    search:screen==='collection'?$('#search').value:'',scroll:$('main')?.scrollTop || 0,
    focus:Array.from(app.querySelectorAll?.('button') || []).indexOf(document.activeElement)};
}
function restoreView(entry) {
  origin=entry.origin;
  show(entry.view,entry.l,entry.sense,entry);
}
function route(view,l=lang,replace=false,sense='') {
  pause(); save();
  const from=position();
  origin=['detail','settings','awards'].includes(view)?from:null;
  const entry={view,l,sense,origin};
  try {
    if (!replace) history.replaceState(from,'',location.href);
    history[replace?'replaceState':'pushState'](entry,'','#'+view+'-'+l);
  } catch { /* file: */ }
  restoreView(entry);
}
function show(view,l,sense='',entry={}) {
  if (!languages.includes(l)) l='en';
  if (sense && Study.words.get(sense)?.lang===l && state[l].found[Study.words.get(sense).id]) view='detail';
  else if (view==='detail') view='collection';
  selectedSense=sense;
  if (view!=='collection' || lang!==l || sense) {visibility='all'; group='';}
  if (view==='stats' && screen!=='stats') month=today().slice(0,7);
  if (entry.visibility) {
    group=entry.group;
    visibility=entry.visibility;
    month=entry.month;
  }
  composing=false; compositionEnd=-Infinity;
  lang=l;
  if (view==='finish' && !state[l].history.length) view='home';
  if (view==='play' && !active()) view=state[l].history.length?'finish':'home';
  screen=view;
  if (view==='play' && l==='ja') {
    const q=question();
    if (q.type==='blank' && !q.result && q.showChoices===undefined && !q.raw && !q.tries.length && !state.directJapanese) {
      const options=Study.choices(q);
      if (options.length===3) {
        q.choices=options;
        q.showChoices=true;
        save();
      }
    }
  }
  app.innerHTML=render();
  newAwards=[];
  document.title=({home:'학습',play:names[l]+' 풀이',finish:'학습 완료',collection:'도감',stats:'통계',detail:'단어 상세',awards:'수집 도장',settings:'설정'})[view]+' · 돝구리 어학';
  if (view==='play') {
    if (!question().result) feedback(question());
    resume();
    if (question().result) $('#next').focus({preventScroll:true});
    else if (question().showChoices) $('[data-action=choice]').focus({preventScroll:true});
    else if (state.focus) focusAnswer();
    else $('.sentence').focus({preventScroll:true});
  } else {
    const title=$('h1');
    title.tabIndex=-1;
    if (view==='collection' && entry.search) {
      $('#search').value=entry.search;
      filterWords(entry.search);
    }
    const target=entry.focus>=0?app.querySelectorAll('button')[entry.focus]:null;
    (target || title).focus({preventScroll:true});
    if (entry.scroll) $('main').scrollTop=entry.scroll;
  }
}
function feedback(q) {
  $('#clue').textContent=q.showChoices?'보기를 사용하면 힌트로 기록돼요.':q.help?'힌트 '+q.help+' / '+Study.config.hints.length+'　'+Study.hint(q):'';
  if (!q.showChoices) {
    $('[data-action=hint]').disabled=q.help>=Study.config.hints.length;
    $('[data-action=hint]').innerHTML=icon('light')+(q.help===1?'다음 힌트':'힌트');
    $('#answer').setAttribute('aria-invalid',String(!!q.feedback));
  }
  const remaining=Study.config.attempts-q.tries.length;
  $('#feedback').textContent=q.feedback;
  $('#remaining').textContent=q.lastWrong && q.feedback?'남은 기회 '+remaining+'회':'';
  $('#report').innerHTML=q.lastWrong?reviewButton(q):'';
}
function reviewButton(q) {
  return q.result?.pending?'':btn('flag','다른 답도 가능해요'+(q.result?' · '+esc(q.lastWrong):''),'link');
}
function focusAnswer() {
  const input=$('#answer');
  if (!input) return;
  input.focus();

}
let composing=false, compositionEnd=-Infinity, lastTap=-Infinity;
function submitArrow() {
  const input=$('#answer');
  if (!input) return;
  if (!composing) {
    submit('submit');
    return;
  }
  // Commit the IME text before reading the field, even on keyboards that omit compositionend on blur.
  input.blur();
  setTimeout(()=>{
    if (input!==$('#answer')) return;
    composing=false;
    compositionEnd=performance.now();
    submit('submit');
  },0);
}
function submit(action,option) {
  if (screen!=='play' || question()?.result || composing) return;
  const q=question();
  if (q.showChoices && action==='submit' && !option) return;
  pause();
  const at=Date.now();
  const draft=q.raw;
  const outcome=Progress.submit(state,lang,option ?? $('#answer')?.value ?? draft,LearningEvents.day(at),action,at);
  if (option && outcome==='retry') q.raw=draft;
  save();
  if (outcome==='explain') show('play',lang);
  else { feedback(question()); focusAnswer(); resume(); }
}
app.addEventListener('compositionstart',()=>{composing=true;});
app.addEventListener('compositionend',e=>{
  composing=false;
  compositionEnd=performance.now();
  if (e.target.id==='answer') typingEffect(e);
});
function typingEffect({target:input,data}) {
  if (!data?.trim() || state.still || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const text=input.value.slice(0,input.selectionEnd);
  const measure=document.createElement('canvas').getContext('2d');
  measure.font=getComputedStyle(input).font;
  const x=measure.measureText(text).width-input.scrollLeft;
  const spark=document.createElement('span');
  spark.className='typing-spark';
  spark.setAttribute('aria-hidden','true');
  spark.style.left=input.offsetLeft+Math.max(0,Math.min(x,input.clientWidth))+'px';
  spark.addEventListener('animationend',()=>spark.remove(),{once:true});
  spark.addEventListener('animationcancel',()=>spark.remove(),{once:true});
  input.after(spark);
}
app.addEventListener('change',e=>{
  if (['motion','focus','furigana','directJapanese'].includes(e.target.id)) {
    if (e.target.id==='motion') {
      state.still=e.target.checked;
      document.body?.classList.toggle('still',state.still);
    } else state[e.target.id]=e.target.checked;
    save();
    return;
  }
  if (e.target.id!=='group' && e.target.id!=='visibility') return;
  const search=$('#search').value;
  group=$('#group').value;
  visibility=$('#visibility').value;
  app.innerHTML=render();
  if (search) {$('#search').value=search; filterWords(search);}
  $('#'+e.target.id).focus({preventScroll:true});
});
app.addEventListener('input',e=>{
  if (e.target.id==='search') filterWords(e.target.value);
  if (e.target.id==='answer') {
    if (!composing && !e.isComposing && e.inputType==='insertText') typingEffect(e);
    question().raw=e.target.value;
    save();
  }
});
app.addEventListener('submit',e=>{
  e.preventDefault();
  if (!composing && performance.now()-compositionEnd>70) submit('submit');
});
document.addEventListener('keydown',e=>{
  if (e.key==='Escape' && ['settings','awards','detail'].includes(screen)) {
    e.preventDefault(); $('[data-action=close]').click(); return;
  }
  if (e.key!=='Enter' || screen!=='play') return;
  if (e.isComposing || e.keyCode===229 || composing || e.repeat || performance.now()-compositionEnd<70) {
    if (!e.isComposing && !composing && e.keyCode!==229) e.preventDefault();
    return;
  }
  if (e.target.id==='answer' || (e.target===document.body && $('#answer'))) {
    e.preventDefault(); submit('submit');
  } else if (question().result && (e.target===document.body || e.target.id==='next')) {
    e.preventDefault(); $('#next').click();
  }
});
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if (!button || button.disabled) return;
  if (app.inert) return;
  const action=button.dataset.action, l=button.dataset.lang || lang;
  if (action==='submit-answer') {
    if (e.detail<=1) submitArrow();
    return;
  }
  if (['hint','skip','next','start','today','resume','flag','choice','choices','core'].includes(action)) {
    if (performance.now()-lastTap<220 && e.detail>1) return;
    lastTap=performance.now();
  }
  if (action?.startsWith('device-')) {deviceAction(action,button);return;}
  switch (action) {
    case 'course':
      pause();
      save();
      location.assign(location.pathname+'?course='+(Lessons.course?10:Lessons.courseSize));
      break;
    case 'settings': route('settings'); break;
    case 'core':
      if (Study.startCore(state.en,today())) route('play','en');
      break;
    case 'close':
      if (origin && history.back) history.back();
      else restoreView(origin || {view:'home',l:lang});
      break;
    case 'resume': case 'today': case 'start': case 'practice': {
      const at=Date.now(), date=LearningEvents.day(at);
      const owner=link?.device?.owner;
      const a=action==='today' || action==='resume'?
        Progress.selectSession(state,l,date,button.dataset.index,owner):
        Progress.begin(state,l,date,action==='practice'?button.dataset.sense:null,owner);
      if (a) {
        if (!locked) LearningEvents.attach(a,l,at);
        route('play',l);
      }
      break;
    }
    case 'choices': {
      if (screen!=='play' || composing || question().result) break;
      const q=question();
      q.choices ??= Study.choices(q);
      if (!q.choices.length) {
        delete q.choices;
        q.feedback='이 문항은 직접 입력해 주세요.';
        feedback(q);
        break;
      }
      q.showChoices=!q.showChoices;
      save();
      show('play',lang);
      if (!q.showChoices) focusAnswer();
      break;
    }
    case 'choice':
      if (screen==='play' && question()?.showChoices) submit('submit',question().choices[button.dataset.index]);
      break;
    case 'hint':
      if (composing || !$('#answer')) break;
      Study.giveHint(question()); feedback(question()); save(); focusAnswer(); break;
    case 'skip': submit('skip'); break;
    case 'flag':
      if (!question().result) submit('review');
      else { Study.flag(state[lang]); question().result.reviewAt=Date.now(); save(); show('play',lang); }
      break;
    case 'next':
      if (screen!=='play' || !question().result) break;
      pause();
      const h=Progress.next(state,lang,today());
      if (h) {
        newAwards=h.awards;
        route('finish',lang,true);
      }
      else {save();show('play',lang);}
      break;
    case 'word': route('detail',l,false,button.dataset.sense); break;
    case 'awards': route('awards'); break;
    case 'prev': case 'forward': {
      if (action==='forward' && month>=today().slice(0,7)) break;
      const date=month+'-01';
      month=Study.later(date,action==='prev'?-1:32).slice(0,7);
      app.innerHTML=render();
      $('[data-action='+action+']').focus({preventScroll:true});
      break;
    }
    case 'switch': route(screen,l,true); break;
    case 'home': case 'collection': case 'stats': case 'finish': route(action,l); break;
  }
});
addEventListener('popstate',e=>{
  if (!ready) return;
  pause(); save(); restoreView(e.state || {view:'home',l:'en'});
});
document.addEventListener('visibilitychange',()=>{
  if (!ready) return;
  if (document.hidden) {pause();save();}
  else {resume(); if (['home','stats','finish'].includes(screen)) show(screen,lang);}
});
addEventListener('pagehide',()=>{pause();save();});
addEventListener('pageshow',resume);
addEventListener('storage',e=>{
  if (!ready || locked || demo || !e.newValue) return;
  if (e.key===journal) {
    // A reload can deliver the departing document's pagehide write after recovery.
    try {
      const incoming=JSON.parse(e.newValue);
      if (incoming.serial<state.serial ||
          (incoming.serial===state.serial && incoming.writer===state.writer)) return;
    } catch { /* An unreadable write must still stop competing saves. */ }
  } else if (Lessons.course || link?.device || e.key!==LocalStudy.legacy) return;
  locked=true; pause();
  app.inert=true;
  warn('다른 탭에서 학습 기록이 바뀌었어요. 새로고침해서 최근 진도를 불러오세요.');
});
setInterval(()=>{if (tick!==null) {pause();save();resume();}},10000);
let renderedDay=today();
setInterval(()=>{
  if (renderedDay===today()) return;
  renderedDay=today();
  if (['home','stats','finish'].includes(screen) && !document.hidden) {
    month=renderedDay.slice(0,7);
    show(screen,lang);
  }
},15000);
function resize() {
  const viewport=window.visualViewport;
  if (viewport?.scale===1) document.body.style.height=viewport.height+'px';
}
window.visualViewport?.addEventListener('resize',resize);
resize();
if (demo || typeof indexedDB==='undefined') boot();
else initialize();
async function initialize() {
  try {
    const endpoint=document.querySelector('meta[name="learning-api"]')?.content;
    if (endpoint) link=await ConnectedStudy.open(endpoint);
    if (link?.device) journal=link.journal();
    client=link?.device?link.repository():await LocalStudy.open();
    const stored=await client.restore();
    boot(stored);
    if (link?.device && !locked) startSync();
  } catch {boot(null,true);}
}
if (!demo && ['http:','https:'].includes(location.protocol) && 'serviceWorker' in navigator) {
  const manifest=document.createElement('link');
  manifest.rel='manifest';
  manifest.href='manifest.webmanifest';
  document.head.append(manifest);
  const workers=navigator.serviceWorker;
  let controller=workers.controller;
  let updateReady=false;
  function refreshHome(){
    if (!updateReady || !ready || locked || screen!=='home' || document.hidden) return;
    updateReady=false;
    location.reload();
  }
  workers.addEventListener('controllerchange',()=>{
    // The initial offline install also claims the page. Only refresh on replacement.
    updateReady=!!controller && controller!==workers.controller;
    controller=workers.controller;
    refreshHome();
  });
  const registration=workers.register('./sw.js',{updateViaCache:'none'});
  registration.catch(()=>warn('오프라인 화면을 준비하지 못했어요. 연결 후 다시 열어 주세요.'));
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) return;
    refreshHome();
    registration.then(r=>r.update()).catch(()=>{});
  });
}
