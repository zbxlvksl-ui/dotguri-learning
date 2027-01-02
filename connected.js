// 연결된 기기 전용. 로컬 전용 회차와 미전송 큐는 별도 DB에 둔다.
const ConnectedStudy=(()=>{
  function rebuild(previous,view) {
    const result={...previous};
    const grouped=new Map();
    for (const row of view.rows) {
      if (!grouped.has(row.session)) grouped.set(row.session,[]);
      grouped.get(row.session).push(row);
    }
    for (const lang of ['en','ja']) {
      const s=result[lang]={...view.state[lang],history:[],paused:[],active:null};
      const old=previous[lang], byPlan=new Map(Study.sessions(old).map(h=>[h.plan?.id,h]));
      for (const {plan,h} of view.sessions.values()) {
        if (plan.lang!==lang) continue;
        const prior=byPlan.get(plan.id), slots=new Map(), other=[];
        for (const row of grouped.get(plan.id) || []) {
          const r={...row,remote:true};
          if (slots.has(row.slot) || row.slot>=h.goal) other.push(r);
          else slots.set(row.slot,r);
        }
        // 동시 계획의 추가 발견은 보존하고 기본 진도에서 제외한다.
        if (other.length) s.history.push({start:h.start,extra:true,results:other,ms:0,awards:[],day:other.at(-1).day});
        const results=[];
        while (slots.has(results.length)) {
          const r=slots.get(results.length), local=prior?.results[results.length];
          if (local && local.sense===r.sense && local.at===r.at && local.kind===r.kind && local.pending===r.pending)
            results.push({...local,newWord:r.newWord,pending:r.pending});
          else results.push(r);
        }
        const a={...h,results,plan,ms:prior?.ms || 0,awards:prior?.awards || []};
        const explaining=prior?.questions?.[prior.index]?.result && prior.results.length===results.length &&
          !results.at(-1)?.remote;
        if (results.length===h.goal && !explaining) {
          a.day=results.at(-1).day;
          s.history.push(a);
          continue;
        }
        a.index=results.length-Number(!!explaining);
        a.questions=plan.questions.map((q,i)=>{
          const local=prior?.questions?.[i];
          if (local && (!results[i] || !results[i].remote)) return local;
          return {...q,tries:[],raw:'',help:0,corrected:false,feedback:'',result:results[i]};
        });
        if (old.active?.plan?.id===plan.id) s.active=a;
        else s.paused.push(a);
      }
      if (!s.active) s.active=s.paused.pop() || null;
      // The server catalog contains only the original course. Keep local practice on this device.
      if (lang==='en' && Lessons.core?.length) {
        const local=Study.sessions(old).filter(h=>h.localOnly);
        for (const h of local) {
          if (h===old.active) {
            if (s.active) s.paused.push(s.active);
            s.active=h;
          } else if (h.questions) s.paused.push(h);
          else s.history.push(h);
        }
        for (const w of Lessons.core) {
          if (old.found[w.id]) s.found[w.id]=old.found[w.id];
          if (old.memory[w.sense]) s.memory[w.sense]=old.memory[w.sense];
        }
        if (local.length) s.history.sort((a,b)=>a.results.at(-1)?.at-b.results.at(-1)?.at);
      }
    }
    result.stamps={...view.state.stamps,...previous.stamps};
    return result;
  }

  function api(endpoint,request=fetch) {
    const url=new URL(endpoint);
    if ((url.protocol!=='https:' && !(url.protocol==='http:' && url.hostname==='127.0.0.1')) ||
        url.username || url.password || url.search || url.hash) throw Error('Invalid endpoint');
    return async (action,params={},secret)=>{
      const headers={'Content-Type':'application/json'};
      if (secret) headers.Authorization='Bearer '+secret;
      const response=await request(url,{method:'POST',headers,body:JSON.stringify({...params,action}),
        cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw Object.assign(Error('Device request failed'),{status:response.status});
      return response.json();
    };
  }

  async function open(endpoint) {
    if (Lessons.course) endpoint=endpoint.replace(/(?:\/learning\/v1)?\/?$/,'/learning/v1/course/');
    const store=await LearningRepository.indexed(Lessons.course?
      'dotguri.learning.devices.'+Lessons.version:'dotguri.learning.devices.v1');
    const call=api(endpoint);
    const identity=fn=>store('device:'+endpoint,fn);
    let device=await identity(data=>data.current);
    const journal=()=>LocalStudy.journal+'.device.'+device.id;
    const request=(action,params)=>call(action,params,device.secret);
    async function connect(code,snapshot) {
      if (device) throw Error('Already linked');
      const next=code===null?await call('create'):await call('join',{code});
      if (code===null && snapshot) {
        const clean=Study.initial();
        if (Lessons.course) {
          clean.focus=snapshot.focus;
          clean.still=snapshot.still;
          clean.furigana=snapshot.furigana;
          clean.furiganaDefaultApplied=snapshot.furiganaDefaultApplied;
          clean.directJapanese=snapshot.directJapanese;
          clean.picks=snapshot.picks;
          clean.stamps=snapshot.stamps;
        }
        for (const lang of ['en','ja']) {
          const s=snapshot[lang];
          clean[lang].history=s.history.filter(h=>h.plan || h.localOnly);
          clean[lang].paused=(s.paused || []).filter(h=>h.plan || h.localOnly);
          if (s.active?.plan || s.active?.localOnly) clean[lang].active=s.active;
        }
        for (const w of Lessons.core || []) {
          if (snapshot.en.found[w.id]) clean.en.found[w.id]=snapshot.en.found[w.id];
          if (snapshot.en.memory[w.sense]) clean.en.memory[w.sense]=snapshot.en.memory[w.sense];
        }
        clean.serial=1;
        const repo=LearningRepository.client(store,{owner:next.id});
        await repo.checkpoint(clean);
        const copy=rebuild(clean,await repo.read());
        await repo.checkpoint({...copy,serial:2});
      }
      await identity(data=>{
        if (data.current) throw Error('Already linked');
        data.current=next;
      });
    }
    async function forget() {
      await identity(data=>{if (data.current?.id===device.id) delete data.current;});
    }
    function repository() {
      const scoped=(_,fn)=>store(device.id,fn);
      return LearningRepository.client(scoped,{owner:device.owner,async exchange(events) {
        const reply=await request('sync',{events});
        if (reply.owner!==device.owner) throw Error('Account mismatch');
        if (device.role!==reply.role) {
          device.role=reply.role;
          await identity(data=>{if (data.current?.id===device.id) data.current.role=reply.role;});
        }
        return reply;
      }});
    }
    return {device,connect,forget,request,repository,journal};
  }
  return {open,rebuild,api};
})();
