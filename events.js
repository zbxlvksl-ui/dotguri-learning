// 로컬 플레이와 동기화의 공통 규칙. 날짜는 KST, 시각은 epoch ms.
const LearningEvents = (() => {
  const day=at=>Study.day(new Date(at));
  const key=(date,lang)=>date+'/'+lang;
  const order=(a,b)=>a.at-b.at || (a.id<b.id?-1:a.id>b.id?1:0);
  const check=ok=>{if (!ok) throw Error('Invalid learning event');};
  const question=({sense,example,type})=>({sense,example,type});
  const fields=(obj,names)=>check(Object.keys(obj).length===names.split(' ').length &&
    names.split(' ').every(k=>Object.hasOwn(obj,k)));

  // 수신 경계에서 알 수 없는 필드(답안 원문 등)와 버전·참조 불일치를 거부한다.
  function validate(e,plans,byId) {
    check(typeof e.id==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(e.id) && Number.isSafeInteger(e.at) && e.at>0 && e.at<253402200000000);
    if (e.kind==='plan') {
      fields(e,'kind id at version lang questions extra');
      check(e.version===Lessons.version && ['en','ja'].includes(e.lang) && typeof e.extra==='boolean');
      check(Array.isArray(e.questions) && e.questions.length && e.questions.length<=Study.config[e.lang].total);
      for (const q of e.questions) {
        fields(q,'sense example type');
        check(Study.words.get(q.sense)?.lang===e.lang && Study.examples.get(q.example)?.sense===q.sense &&
          ['blank','meaning'].includes(q.type));
      }
    } else if (e.kind==='review') {
      fields(e,'kind id at answer');
      check(byId.get(e.answer)?.kind==='answer');
    } else {
      fields(e,'kind id at plan slot result');
      const p=plans.get(e.plan);
      check(e.kind==='answer' && p && Number.isInteger(e.slot) && p.questions[e.slot]);
      const r=e.result;
      fields(r,'kind ok first clean help pending retries');
      check(['target','alternative','pending','skip','wrong','form'].includes(r.kind) &&
        [r.ok,r.first,r.clean,r.help,r.pending].every(v=>typeof v==='boolean') &&
        Number.isInteger(r.retries) && r.retries>=0 && r.retries<Study.config.attempts &&
        r.ok===['target','alternative'].includes(r.kind) && r.pending===(r.kind==='pending') &&
        (!r.clean || (r.first && r.kind==='target' && !r.help && !r.retries)));
    }
  }

  // JSON 객체 키 순서는 전송/DB 왕복에서 바뀔 수 있다.
  function same(a,b) {
    if (a===b) return true;
    if (!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false;
    return Object.keys(a).length===Object.keys(b).length &&
      Object.keys(a).every(k=>Object.hasOwn(b,k) && same(a[k],b[k]));
  }
  function merge(current,incoming) {
    const byId=new Map(current.map(e=>[e.id,e]));
    for (const e of incoming) {
      const previous=byId.get(e.id);
      if (previous && !same(previous,e)) throw Error('Event ID conflict');
      byId.set(e.id,e);
    }
    const events=[...byId.values()].sort(order);
    const plans=new Map(events.filter(e=>e.kind==='plan').map(p=>[p.id,p]));
    for (const e of incoming) validate(e,plans,byId);
    return events;
  }

  // 정렬된 불변 이력에서 다시 계산한다. 슬롯을 차지한 풀이와 기억에 반영할 풀이를 구분한다.
  function project(events,date) {
    const plans=new Map(), sessions=new Map(), seen=new Set(), rows=[];
    const state=Study.initial(), counts=Study.initial();
    for (const p of events) if (p.kind==='plan') {
      const start=day(p.at), k=p.extra?p.id:key(start,p.lang);
      if (!sessions.has(k)) {
        const h={start,goal:p.questions.length,extra:p.extra,results:[]};
        sessions.set(k,{plan:p,done:new Set(),h});
        counts[p.lang].history.push(h);
      }
      plans.set(p.id,{original:p,session:sessions.get(k)});
    }
    const reviews=new Set(events.filter(e=>e.kind==='review').map(e=>e.answer));
    for (const e of events) if (e.kind==='answer') {
      const {original:p,session:{plan,done,h}}=plans.get(e.plan);
      const q=p.questions[e.slot], s=state[p.lang], id=Study.words.get(q.sense).id;
      const identity=JSON.stringify([plan.id,e.slot,q.sense]);
      if (seen.has(identity)) continue;
      seen.add(identity);
      const r={...q,...e.result,at:e.at,day:day(e.at),newWord:!s.found[id]};
      if (reviews.has(e.id)) r.pending=true;
      s.found[id] ??= r.day;
      s.memory[q.sense]=Study.schedule(s.memory[q.sense],r);
      rows.push({...r,slot:e.slot,answerId:e.id,session:plan.id,lang:p.lang,studyDay:h.start,extra:p.extra});
      if (!done.has(e.slot) && e.slot<h.goal) h.results.push({...r,day:h.start,newWord:false});
      done.add(e.slot);
    }
    for (const lang of ['en','ja']) {
      // 기존 출제기의 예문 순서와 직전 회차 난이도를 위한 이력.
      const history=new Map();
      for (const r of rows.filter(r=>r.lang===lang)) {
        if (!history.has(r.session)) history.set(r.session,{results:[]});
        history.get(r.session).results.push(r);
      }
      state[lang].history=[...history.values()];
    }
    Progress.collect(state,date);
    const {now,target,score,streak}=Progress.daily(counts,date);
    const card={date,en:{completed:now.en,goal:target.en},ja:{completed:now.ja,goal:target.ja},
      score,streak,found:rows.filter(r=>r.newWord && r.day===date).length};
    return {state,rows,card,sessions};
  }
  // 기존 회차는 로컬 스냅샷으로만 보관한다. 누락된 시각과 문항 순서를 만들지 않는다.
  function attach(a,lang,at=Date.now()) {
    if (!a || a.plan || a.legacy || a.localOnly) return;
    a.plan={kind:'plan',id:crypto.randomUUID(),at,lang,version:Lessons.version,
      extra:a.extra,questions:a.questions.map(question)};
    a.start=day(at);
  }
  function eventsFor(h) {
    if (!h.plan) return [];
    const plan=h.plan.id, events=[h.plan];
    h.results.forEach((r,slot)=>{
      if (r.remote) return;
      const {kind,ok,first,clean,help,retries}=r, id=r.answerId ?? plan+'_'+slot;
      events.push({kind:'answer',id,at:r.at,plan,slot,
        result:{kind,ok,first,clean,help,retries,pending:kind==='pending'}});
      if (r.pending && kind!=='pending')
        events.push({kind:'review',id:id+'_review',at:r.reviewAt,answer:id});
    });
    return events;
  }
  return {day,key,question,merge,project,attach,eventsFor};
})();
