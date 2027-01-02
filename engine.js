const Study = (() => {
  const config = {
    en: {total:20, fresh:12, review:4, weak:4, level:2},
    ja: {total:15, fresh:9, review:3, weak:3, level:1},
    intervals:[1,3,7,14,30,60], attempts:3, hints:[1,0.5], typoLength:5,
    // 한 글자 차이라도 실제 단어인 경우에는 오타로 단정하지 않는다.
    otherWords:['ran','rain','run','worth','worse','north','forth','mouth','earth',
      'rule','put','out','of','rules','wait','weight','word','world','work','works','track','trick']
  };
  const vocabulary=[...Lessons.words,...(Lessons.core || [])];
  const words = new Map(vocabulary.map(w => [w.sense,w]));
  const examples = new Map(vocabulary.flatMap(w => w.examples.map(e => [e.id,e])));
  const priority=new Set(Lessons.priority);
  const fresh = () => ({memory:{}, found:{}, history:[], active:null});
  const initial = () => ({version:1, en:fresh(), ja:fresh(), focus:true});
  const day = (date = new Date()) => new Date(date.getTime() + 9*3600000).toISOString().slice(0,10);
  function later(today,n) {
    const d = new Date(today+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()+n);
    return d.toISOString().slice(0,10);
  }
  const item = q => ({w:words.get(q.sense), e:examples.get(q.example)});
  function normalize(s, lang) {
    const v = s.normalize('NFKC').trim().replace(/\s+/gu,' ');
    if (lang === 'ko') return v.replace(/ /g,'');
    if (lang === 'en') return v.toLowerCase().replace(/[‘’ʼ]/gu,"'");
    return v;
  }
  // 오타 기회는 긴 영어 표현의 한 글자 탈자·삽입·인접 전도만. 짧은 단어의 교체는 제외.
  function slip(a,b) {
    if (Math.min(a.length,b.length)<config.typoLength || Math.abs(a.length-b.length)>1) return false;
    if (a.length<b.length) return slip(b,a);
    let i=0;
    while (i < b.length && a[i]===b[i]) i++;
    if (a.length>b.length) return a.slice(i+1)===b.slice(i);
    return a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2);
  }
  function meanings(w,e) {
    const list=e.meanings;
    return Array.isArray(list) && list.length && list.every(v=>typeof v==='string' && v.trim())
      ?list:w.meanings;
  }
  // 한 글자 차이로 오타 면제를 받을 수 있는 규칙 활용을 구 단위에서도 구분한다.
  function endingChange(target,input) {
    const a=target.split(' '), b=input.split(' ');
    if (a.length!==b.length) return false;
    const i=a.findIndex((word,j)=>word!==b[j]);
    if (i<0 || a.slice(i+1).join(' ')!==b.slice(i+1).join(' ')) return false;
    const [short,long]=a[i].length<b[i].length?[a[i],b[i]]:[b[i],a[i]];
    return long===short+'s' || (short.endsWith('e') && long===short+'d');
  }
  function judge(q, raw) {
    const {w,e}=item(q);
    const meaning=q.type==='meaning';
    const lang=meaning?'ko':w.lang;
    const n=s=>normalize(s,lang);
    const input=n(raw);
    if (!input) return {kind:'empty',message:'답을 입력해 주세요.'};
    const targets=meaning?meanings(w,e):e.targets;
    if (targets.some(a=>n(a)===input)) return {kind:'target',message:e.note};
    if (!meaning) {
      const find = table => Object.entries(table).find(([k])=>n(k)===input)?.[1];
      const alt=find(e.alternatives);
      if (alt) return {kind:'alternative',message:alt};
      const error=find(e.errors);
      if (error) return {kind:'wrong',message:error};
      if (lang==='ja' && [w.base,w.reading,...w.examples.flatMap(ex=>ex.targets)].includes(input))
        return {kind:'form',message:'단어는 맞아요. 문장에 맞는 활용형으로 바꿔 보세요.'};
      if (lang==='en' && targets.some(t=>endingChange(n(t),input)))
        return {kind:'form',message:'문장에 맞는 어미를 확인해 보세요.'};
      if (lang==='en' && !q.corrected && !config.otherWords.includes(input) &&
          !wordsByForm.has(input) && targets.some(t=>slip(n(t),input) && safeEdit(n(t),input)))
        return {kind:'typo',message:'철자를 한 번 확인해 보세요. 이번에는 기회를 차감하지 않아요.'};
    }
    return {kind:'wrong',message:meaning?'이 문장에서 쓰인 뜻을 다시 적어 보세요.':'문맥에 맞는 표현을 다시 떠올려 보세요.'};
  }
  const wordsByForm = new Set(vocabulary.filter(w=>w.lang==='en').flatMap(w=>
    [w.base,...w.examples.flatMap(e=>[...e.targets,...Object.keys(e.alternatives || {})])]).map(x=>normalize(x,'en')));
  function safeEdit(target,input) {
    const a=target.split(' '), b=input.split(' ');
    return a.length===b.length && b.every((v,i)=>v===a[i] ||
      (Math.min(a[i].length,v.length)>=config.typoLength && !config.otherWords.includes(v)));
  }
  function hint(q) {
    const {w,e}=item(q);
    const meaning=q.type==='meaning', lang=meaning?'ko':w.lang;
    const answers=meaning?meanings(w,e):[...e.targets,...Object.keys(e.alternatives || {})];
    const answer=answers[0];
    const compact=text=>normalize(text,lang).replace(/\s/gu,'');
    const accepted=answers.map(compact);
    const safe=text=>!accepted.some(a=>compact(text).includes(a));
    const chars=Array.from(answer);
    if (chars.length<=2) {
      const length=chars.length+'글자';
      const first=[w.pos+' · '+length,length].find(safe) || '□'.repeat(chars.length);
      if (q.help<2) return first;
      const script=/[가-힣]/u.test(answer)?'한글':/[一-龯]/u.test(answer)?'한자 포함':
        /[ぁ-ん]/u.test(answer)?'히라가나 포함':/[ァ-ン]/u.test(answer)?'가타카나 포함':'영문';
      for (const clue of [e.hint,script]) {
        if (clue && safe(first+' · '+clue)) return first+' · '+clue;
      }
      return first+' · '+'○'.repeat(chars.length);
    }
    const step=config.hints[q.help-1];
    let count=Math.min(chars.length-1,step===1?1:Math.ceil(step*chars.length));
    // A multi-word target can start with an entire accepted alternative.
    while (count>0 && !safe(chars.slice(0,count).join(''))) count--;
    const mask=chars.map((c,i)=>i<count || c===' '?c:'·').join(' ');
    const clue=q.help>1 && e.hint && safe(e.hint)?e.hint:'';
    return mask+'  '+clue;
  }
  const weak = m => m.outcomes.filter(x=>!x).length>=2;
  const usable=e=>e.status==='pilot' || e.status==='published' || (Lessons.course && e.status==='draft');
  const eligible=lang=>Lessons.words.filter(w=>w.lang===lang && w.examples.some(e=>usable(e) && (e.level ?? w.level)<=w.level));
  const goal=lang=>Math.min(config[lang].total,eligible(lang).length);
  const sessions=s=>[...s.history,...(s.paused || []),...(s.active?[s.active]:[])];
  // 전날과 오늘 세션을 번갈아 푼 경우에도 실제 풀이 순서를 유지한다.
  const rows=s=>sessions(s).flatMap(h=>h.results).sort((a,b)=>
    a.day.localeCompare(b.day) || (a.at ?? 0)-(b.at ?? 0) || (a.sequence ?? 0)-(b.sequence ?? 0));
  // 연결된 두 기기가 첫 계획을 받기 전에 동시에 시작해도 같은 순서로 뽑는다.
  function dailyRandom(owner,lang,today) {
    let seed=2166136261;
    for (const c of [owner,Lessons.version,lang,today].join('|'))
      seed=Math.imul(seed^c.charCodeAt(0),16777619);
    return ()=>{
      seed=(seed+0x6D2B79F5)|0;
      let t=Math.imul(seed^(seed>>>15),seed|1);
      t^=t+Math.imul(t^(t>>>7),t|61);
      return ((t^(t>>>14))>>>0)/4294967296;
    };
  }
  function plan(s,lang,today,extra=false,owner) {
    const rule=config[lang];
    const pool=eligible(lang);
    const size=Math.min(pool.length,rule.total);
    if (!size) return [];
    const types=Array.from({length:size},(_,i)=>(i+1)%5===0?'meaning':'blank');
    const last=s.history.at(-1);
    const level=rule.level+(last != null && last.results.filter(r=>r.first===true && !r.pending).length>=last.results.length*.8?1:0);
    const mem=w=>s.memory[w.sense];
    const due=pool.filter(w=>mem(w) && mem(w).due<=today).sort((a,b)=>
      mem(a).due.localeCompare(mem(b).due) || Number(mem(b).priority)-Number(mem(a).priority));
    const unseen=pool.filter(w=>!mem(w));
    const random=owner && !extra?dailyRandom(owner,lang,today):Math.random;
    for (let i=unseen.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [unseen[i],unseen[j]]=[unseen[j],unseen[i]];
    }
    // 안정 정렬로 목표 난이도부터 채우고, 거리가 같은 후보끼리만 섞인 순서를 유지한다.
    unseen.sort((a,b)=>Math.abs(a.level-level)-Math.abs(b.level-level) ||
      Number(priority.has(b.id))-Number(priority.has(a.id)));
    const hard=due.filter(w=>weak(mem(w))), review=due.filter(w=>!weak(mem(w)));
    const picked=new Set();
    function take(list,count) {
      for (const w of list) {
        if (picked.size>=size || count<=0) break;
        if (!picked.has(w)) {picked.add(w); count--;}
      }
    }
    // 세 묶음의 목표를 먼저 확보한 뒤 빈자리만 밀린 복습과 신규로 보충한다.
    take(hard,rule.weak); take(review,rule.review); take(unseen,rule.fresh);
    take(due,size); take(unseen,size);
    // 검수 세트가 작아 예정 복습이 부족한 경우, 이미 본 항목 중 오래된 것부터 연습.
    take(pool.filter(mem).sort((a,b)=>mem(a).due.localeCompare(mem(b).due)),size);
    // 마지막 한 자리에 직전 뜻 문항이 강제로 남지 않도록 뜻 슬롯을 먼저 채운다.
    const candidates=[...picked].reverse().sort((a,b)=>
      Number(mem(a)?.type==='meaning' || !!mem(a)?.priority) -
      Number(mem(b)?.type==='meaning' || !!mem(b)?.priority));
    const meaningCount=types.filter(t=>t==='meaning').length;
    const recognition=new Set(candidates.slice(0,meaningCount));
    const queue={meaning:[...recognition],blank:[...picked].filter(w=>!recognition.has(w))};
    const seen=lastSeen(s);
    return types.map(type=>makeQuestion(queue[type].shift(),type,Math.max(rule.level,level),seen));
  }
  // 해설을 마친 예문만 사용 이력에 포함한다. 미사용 → 마지막으로 본 지 오래된 순.
  const lastSeen=s=>new Map(rows(s).map((r,i)=>[r.example,i]));
  function makeQuestion(w,type,level,seen) {
    const available=w.examples.filter(e=>usable(e) && (e.level ?? w.level)<=Math.max(w.level,level));
    const ex=available.sort((a,b)=>(seen.get(a.id) ?? -1)-(seen.get(b.id) ?? -1))[0];
    return {sense:w.sense,example:ex.id,type,raw:'',tries:[],help:0,corrected:false,feedback:''};
  }
  const practice=(s,w)=>makeQuestion(w,'blank',w.level,lastSeen(s));
  function start(s,lang,today,extra=false,word=null,owner) {
    if (s.active) return s.active;
    const questions=word?[practice(s,word)]:plan(s,lang,today,extra,owner);
    if (!questions.length) return null;
    s.active={start:today,extra,questions,index:0,results:[],ms:0};
    if (word && Lessons.core?.includes(word)) s.active.localOnly=true;
    return s.active;
  }
  function startCore(s,today) {
    if (s.active || !Lessons.core?.length) return null;
    const seen=lastSeen(s);
    const questions=Lessons.core.map(w=>makeQuestion(w,'blank',w.level,seen));
    s.active={start:today,extra:true,localOnly:true,questions,index:0,results:[],ms:0};
    return s.active;
  }
  const current=s=>s.active.questions[s.active.index];
  function giveHint(q) {
    if (!q.result) q.help=Math.min(config.hints.length,q.help+1);
  }
  // Rare inflections have few peers in the course, so use matching forms explicitly.
  const rareChoices={
    開けて:['しめて','おして'],近い:['とおい','ひろい'],近かった:['とおかった','ひろかった'],
    返します:['かります','かします'],
    休みましょう:['あそびましょう','あつまりましょう'],忘れないで:['かえないで','きめないで'],
    急ぎません:['もどりません','かえりません'],遅れないで:['やすまないで','わすれないで'],
    手伝いましょう:['おしえましょう','つくりましょう'],届かない:['みえない','きえない'],
    安くない:['たかくない','ひくくない'],間に合わない:['しゅっぱつしない','とうちゃくしない'],
    尋ねても:['かいても','よんでも'],出発しよう:['うんどうしよう','べんきょうしよう'],
    分かりません:['えらびません','おしえません'],申し込んで:['ていしゅつして','かくにんして'],
    負けない:['たたかわない','やすまない']
  };
  const kana=e=>e.targets.find(t=>/^[ぁ-ゖー]+$/u.test(t));
  function form(w,e) {
    if (w.pos==='명사') return /^(する|した|して|できる|します)/u.test(e.sentence.slice(e.end))?'action':'noun';
    if (w.base===e.targets[0]) return 'base';
    return kana(e)?.match(/(ました|ます|ません|ましょう|ないで|ない|かった|たい|う|ても|て|で|た|だ)$/u)?.[0] || 'other';
  }
  function choices(q) {
    const {w,e}=item(q);
    const right=kana(e);
    if (w.lang!=='ja' || q.type!=='blank' || !right) return [];
    const blocked=new Set([...e.targets,...Object.keys(e.alternatives || {}),...Object.keys(e.errors || {})]);
    const meaningsHere=new Set([...w.meanings,...meanings(w,e)].map(t=>normalize(t,'ko')));
    const candidates=new Map();
    const shape=form(w,e);
    for (const other of eligible('ja')) {
      if (other.id===w.id || other.pos!==w.pos || other.meanings.some(t=>meaningsHere.has(normalize(t,'ko')))) continue;
      for (const ex of other.examples) {
        const text=kana(ex);
        if (!text || blocked.has(text) || blocked.has(ex.targets[0]) || e.sentence.includes(ex.targets[0]) ||
            e.sentence.includes(text) || form(other,ex)!==shape) continue;
        const distance=Math.abs(text.length-right.length)+Math.abs(ex.targets[0].length-e.targets[0].length);
        const rank=distance*4+Math.abs(w.level-other.level)+Number(w.category!==other.category);
        if (rank<(candidates.get(text) ?? Infinity)) candidates.set(text,rank);
      }
    }
    const options=rareChoices[e.targets[0]] || [...candidates].sort((a,b)=>a[1]-b[1]).slice(0,2).map(([text])=>text);
    if (options.length<2) return [];
    const result=[right,...options];
    for (let i=result.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    return result;
  }
  function schedule(prev,r) {
    const m=prev || {stage:0,outcomes:[],recall:0,recognition:0,help:0};
    const next={...m,example:r.example,type:r.type,last:r.day};
    if (r.pending) return {...next,due:m.due || later(r.day,1)};
    next.help+=Number(r.help);
    next.outcomes=[...m.outcomes,r.ok].slice(-3);
    next.priority=!r.ok || (m.priority && r.type==='meaning');
    let days=1;
    if (r.clean) {
      const field=r.type==='blank'?'recall':'recognition';
      next[field]++;
      if (r.type==='blank') {
        if (m.raised!==r.day) {
          next.stage=Math.min(config.intervals.length,m.stage+1);
          next.raised=r.day;
        }
        days=config.intervals[Math.max(0,next.stage-1)];
      }
    } else if (!r.ok) next.stage=Math.max(0,m.stage-1);
    next.due=later(r.day,days);
    return next;
  }
  function answer(s,raw,today,action='submit',at=Date.now()) {
    const session=s.active, q=current(s);
    if (q.result) return 'saved';
    q.raw=raw;
    const skip=action==='skip', pending=action==='review';
    const verdict=skip?{kind:'skip',message:item(q).e.note}:pending?
      {kind:'pending',message:'검토 전까지 정답률과 기억 단계에 반영하지 않아요.'}:judge(q,raw);
    q.feedback=verdict.message;
    if (verdict.kind==='empty') return 'empty';
    if (verdict.kind==='typo') {q.corrected=true; return 'typo';}
    const ok=['target','alternative'].includes(verdict.kind);
    const helped=q.help>0 || !!q.choices;
    if (!pending) q.tries.push({raw,kind:verdict.kind});
    if (!ok && !pending && !skip && q.tries.length<config.attempts) {
      q.lastWrong=raw;
      q.help=Math.min(config.hints.length,Math.max(q.help,q.tries.length));
      return 'retry';
    }
    const w=item(q).w;
    const r={day:today,at,sense:q.sense,example:q.example,type:q.type,kind:verdict.kind,
      first:['target','alternative'].includes(q.tries[0]?.kind),ok,help:helped,
      clean:verdict.kind==='target' && !helped && q.tries.length===1,
      retries:Math.max(0,q.tries.length-1-Number(skip)),newWord:!s.found[w.id],pending};
    r.sequence=s.sequence=(s.sequence || 0)+1;
    q.result=r;
    q.previous=s.memory[q.sense];
    s.found[w.id] ??= today;
    s.memory[q.sense]=schedule(q.previous,r);
    session.results.push(r);
    if (pending) r.candidate=q.lastWrong || raw;
    return 'explain';
  }
  function flag(s) {
    const q=current(s);
    if (!q.lastWrong || !q.result || q.result.pending) return;
    const r=q.result;
    r.pending=true;
    r.candidate=q.lastWrong;
    // JSON 복원 후에는 문항 해설과 결과 배열이 동일 객체가 아니다.
    s.active.results[s.active.index]=r;
    const same=rows(s).filter(x=>x.sense===q.sense);
    s.memory[q.sense]=same.slice(same.indexOf(r)).reduce(schedule,q.previous);
  }
  function advance(s,today) {
    const a=s.active;
    if (!a || !current(s).result) return false;
    if (a.index+1<a.questions.length) {a.index++; return false;}
    s.history.push({plan:a.plan,start:a.start,day:today,goal:a.goal,extra:a.extra,results:a.results,ms:a.ms,awards:a.awards || []});
    if (a.localOnly) s.history.at(-1).localOnly=true;
    s.active=null;
    return true;
  }
  function stats(results) {
    const valid=results.filter(r=>!r.pending);
    const retried=valid.filter(r=>r.retries);
    return {count:valid.length,first:valid.filter(r=>r.first).length,
      helped:valid.filter(r=>r.help).length, retried:retried.length,
      recovered:retried.filter(r=>r.ok).length, pending:results.length-valid.length,
      retries:valid.reduce((n,r)=>n+r.retries,0)};
  }
  function validProgress(s,lang) {
    if (!s || !Array.isArray(s.history) || !s.memory || !s.found) return false;
    const valid=q=>words.get(q.sense)?.lang===lang && examples.get(q.example)?.sense===q.sense;
    if (!Object.keys(s.memory).every(id=>words.get(id)?.lang===lang) ||
        !s.history.every(h=>Array.isArray(h.results) && h.results.every(valid))) return false;
    const a=s.active;
    if (!a) return true;
    return Number.isInteger(a.index) && a.index>=0 && !!a.questions[a.index] &&
      a.questions.every(q=>valid(q) && Array.isArray(q.tries) && typeof q.raw==='string') &&
      a.results.length===a.index+Number(!!a.questions[a.index].result) && a.results.every(valid);
  }
  return {meanings,sessions,eligible,practice,goal,rows,validProgress,config,words,examples,initial,day,later,item,normalize,judge,hint,plan,start,startCore,current,giveHint,choices,schedule,answer,flag,advance,stats,weak};
})();
