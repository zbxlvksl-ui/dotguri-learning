// 보상과 출석은 복습 단계와 무관하다. 풀이 원본은 언어별 세션 한 곳에만 둔다.
const Progress = (() => {
  const langs=['en','ja'];
  const rules={longGap:30, failures:3, perSession:2, recent:7, marks:[1,100,500,1000]};
  const gap=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
  const idOf=r=>Study.words.get(r.sense).id;
  function daily(state,date) {
    const days=new Map();
    function get(d) {
      if (!days.has(d)) days.set(d,{en:0,ja:0,found:0});
      return days.get(d);
    }
    const goals={};
    for (const l of langs) {
      const s=state[l];
      goals[l]=Study.goal(l);
      for (const h of Study.sessions(s)) {
        if (!h) continue;
        const size=h.goal ?? h.questions?.length ?? h.results.length;
        if (!h.extra && size && h.start) {
          const start=get(h.start);
          start.goal ??= {};
          start.goal[l] ??= size;
        }
        for (const r of h.results) {
          if (r.newWord) get(r.day).found++;
          const d=get(h.start || r.day);
          if (!h.extra) {
            d.goal ??= {};
            d.goal[l] ??= size;
            d[l]++;
          }
        }
      }
    }
    const active=d=>!!d && d.en+d.ja>0;
    for (const d of days.values()) {
      d.complete=langs.every(l=>d.goal?.[l]>0 && d[l]>=d.goal[l]);
    }
    const now=get(date);
    const target={...goals,...now.goal};
    const complete=l=>target[l]>0 && now[l]>=target[l];
    const score=Math.floor(langs.reduce((sum,l)=>sum+(target[l]?50*Math.min(1,now[l]/target[l]):0),0));
    let streak=0, cursor=active(now)?date:Study.later(date,-1);
    while (active(days.get(cursor))) {streak++; cursor=Study.later(cursor,-1);}
    return {days,now,target,score,streak,complete,active};
  }

  // 같은 의미의 과거 결과를 시간 순으로 전달한다. 도움/판정이 불명확하면 성공으로 추정하지 않는다.
  function evidence(past,r) {
    const previous=past.at(-1);
    if (!previous || r.help || !r.clean || r.pending || r.kind!=='target' || !r.first) return {};
    const days=gap(previous.day,r.day);
    const failures=past.filter(x=>!x.pending && x.ok===false).length;
    const overcome=failures>=rules.failures && !past.some(x=>x.clean && !x.pending);
    const long=Number.isFinite(days) && days>=rules.longGap;
    const comeback=previous.ok===false && !previous.pending;
    let message='';
    if (overcome) message='이전에 '+failures+'번 놓친 표현을 처음으로 도움 없이 맞혔어요.';
    else if (long) message=days+'일 만에 다시 만났어요. '+
      (previous.help && !previous.pending?'지난번엔 힌트를 봤고, ':comeback?'지난번엔 놓쳤고, ':'')+'오늘은 한 번에 맞혔어요.';
    else if (comeback) message='지난번에 놓친 표현을 이번엔 한 번에 맞혔어요.';
    return {overcome,long,message};
  }
  function remember(s) {
    const a=s.active, r=a.results.at(-1);
    if (a.results.filter(x=>x.reunion).length>=rules.perSession) return;
    const rows=Study.rows(s);
    const past=rows.slice(0,rows.indexOf(r)).filter(x=>x.sense===r.sense);
    if (past.some(x=>x.day===r.day && x.reunion)) return;
    const {message}=evidence(past,r);
    if (message) r.reunion=message;
  }
  function choose(state,date) {
    const recent=new Set(Object.entries(state.picks || {}).filter(([d])=>{
      const n=gap(d,date);
      return n>0 && n<=rules.recent;
    }).map(([,p])=>p.id));
    const candidates=[];
    for (const l of langs) {
      const past=new Map();
      for (const r of Study.rows(state[l])) {
        if (!past.has(r.sense)) past.set(r.sense,[]);
        const prev=past.get(r.sense);
        if (r.day===date) {
          const {overcome,long}=evidence(prev,r);
          const rank=overcome?0:long?1:r.newWord?2:3;
          const why=['여러 번 놓친 뒤 처음으로 도움 없이 맞혔어요.','오랜만에 도움 없이 떠올렸어요.',
            '오늘 처음 만난 표현이에요.','오늘 다시 만난 표현이에요.'][rank];
          const id=idOf(r);
          candidates.push({id,example:r.example,why,rank,recent:recent.has(id),at:r.at ?? Infinity});
        }
        prev.push(r);
      }
    }
    candidates.sort((a,b)=>a.rank-b.rank || Number(a.recent)-Number(b.recent) || a.at-b.at || a.id.localeCompare(b.id));
    if (!candidates.length) return null;
    const {id,example,why}=candidates[0];
    return {id,example,why};
  }
  function settle(state,date) {
    state.picks ??= {};
    if (!state.picks[date]) {
      const pick=choose(state,date);
      if (pick) state.picks[date]=pick;
    }
    return state.picks[date];
  }

  // 공개 완료 목록은 콘텐츠가 명시한다. 시범/부분 공개는 분모를 전부 찾아도 도장을 지급하지 않는다.
  function groups(words) {
    const map=new Map();
    for (const w of words) for (const field of ['category','level']) {
      const id=w.lang+':'+field+':'+w[field];
      if (!map.has(id)) map.set(id,{id,field,value:w[field],ids:new Set(),ready:true});
      const g=map.get(id);
      g.ids.add(w.id);
      if (!w.examples.some(e=>e.status==='published')) g.ready=false;
    }
    return [...map.values()];
  }
  const label=g=>g.field==='category'?g.value:'난이도 '+g.value;
  function collect(state,date,session=null,words=Lessons.words,closed=Lessons.closedGroups || []) {
    const found=new Map(langs.flatMap(l=>Object.entries(state[l].found)));
    const dates=[...found.values()].sort();
    state.stamps ??= {};
    function award(id,title,day) {
      if (Object.hasOwn(state.stamps,id)) return;
      state.stamps[id]={title,day:day || date};
      if (session) (session.awards ??= []).push(id);
    }
    for (const n of rules.marks) if (found.size>=n)
      award('count:'+n,n===1?'첫 발견':n+'개 발견',dates[n-1]);
    for (const g of groups(words)) {
      if (!g.ready || !closed.includes(g.id)) continue;
      const ids=[...g.ids];
      if (ids.every(id=>found.has(id)))
        award(g.id,(g.id.startsWith('en:')?'영어':'일본어')+' · '+label(g)+' 완성',ids.map(id=>found.get(id)).sort().at(-1));
    }
  }
  // 화면을 통하지 않는 합성 계정과 실제 앱에 동일한 세션 규칙을 적용한다.
  function selectSession(state,l,date,index,owner) {
    const s=state[l], paused=s.paused ??= [];
    const i=index ?? paused.findIndex(a=>a.start===date);
    if (index==null && s.active?.start===date) return s.active;
    if (index!=null && !paused[i]) return null;
    const next=i<0?null:paused.splice(i,1)[0];
    if (s.active) paused.push(s.active);
    s.active=next;
    return next || begin(state,l,date,null,owner);
  }
  function begin(state,l,date,sense,owner) {
    const s=state[l];
    if (sense) {
      const w=Study.words.get(sense);
      if (!w || w.lang!==l || s.active || !s.found[w.id]) return null;
      return Study.start(s,l,date,true,w);
    }
    if (s.active) return s.active;
    const p=daily(state,date);
    const a=Study.start(s,l,date,p.complete(l),null,owner);
    if (a && !a.extra) {
      // 시작일이 없는 이전 기록은 기존 날짜별 잔여 목표를 유지한다.
      a.goal=p.target[l];
      a.questions=a.questions.slice(0,a.goal-p.now[l]);
    }
    return a;
  }
  function submit(state,l,raw,date,action,at) {
    const s=state[l],outcome=Study.answer(s,raw,date,action,at);
    if (outcome==='explain') {
      // 같은 계획을 두 기기에서 동시에 풀어도 전송 ID가 겹치지 않게 한다.
      if (s.active.plan) s.active.results.at(-1).answerId=crypto.randomUUID();
      remember(s);
      if (s.active.results.at(-1).newWord) collect(state,date,s.active);
    }
    return outcome;
  }
  function next(state,l,date) {
    if (!Study.advance(state[l],date)) return null;
    const h=state[l].history.at(-1);
    // 결과 보기만 자정 이후에 눌러도 새 날짜에 풀이 없는 카드를 만들지 않는다.
    if (h.results.some(r=>r.day===date)) settle(state,date);
    return h;
  }
  function monthView(progress,month) {
    const start=month+'-01',offset=new Date(start+'T00:00Z').getUTCDay();
    const length=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
    let partial=0,full=0;
    const dates=Array.from({length},(_,i)=>{
      const day=Study.later(start,i),row=progress.days.get(day);
      const mark=row?.complete?'full':progress.active(row)?'partial':'';
      if (mark==='full') full++;
      if (mark==='partial') partial++;
      return {day,mark};
    });
    return {offset,dates,partial,full};
  }
  function summary(h) {
    return {found:h.results.filter(r=>r.newWord),
      recalled:h.results.filter(r=>r.clean && !r.pending && r.type==='blank')};
  }
  function catalog(s,l,group,visibility) {
    const pool=[...new Map(Study.eligible(l).map(w=>[w.id,w])).values()];
    if (l==='en' && Lessons.core) pool.push(...Lessons.core);
    const count=ws=>ws.filter(w=>s.found[w.id]).length;
    const filtered=pool.filter(w=>(!group || group===l+':category:'+w.category || group===l+':level:'+w.level) &&
      (visibility==='all' || Boolean(s.found[w.id])===(visibility==='found')));
    return {pool,count,filtered,groups:groups(pool)};
  }
  function wordHistory(s,w,rows) {
    const seen=rows.filter(r=>r.sense===w.sense);
    const examples=[...new Set(seen.map(r=>r.example))];
    return {seen,examples,m:s.memory[w.sense]};
  }
  function statistics(s) {
    const times=s.history.filter(h=>!h.extra).map(h=>h.ms).sort((a,b)=>a-b);
    const mid=Math.floor(times.length/2);
    const medianMs=times.length?(times[mid]+times[Math.floor((times.length-1)/2)])/2:null;
    const weak=Object.keys(s.memory).filter(id=>Study.weak(s.memory[id])).map(id=>Study.words.get(id));
    return {medianMs,weak,rows:Study.rows(s)};
  }
  return {selectSession,monthView,begin,submit,next,summary,catalog,wordHistory,statistics,rules,daily,evidence,remember,choose,settle,groups,label,collect};
})();
