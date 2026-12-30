const LearningRepository = (() => {
  const empty=()=>({events:[],pending:[],drafts:new Map(),revision:0,updatedAt:null});

  // 한 계정의 계획·시도·해설·큐를 한 트랜잭션에서 변경한다. 네트워크는 트랜잭션 밖에서만 호출한다.
  function memory() {
    const accounts=new Map();
    return async (owner,change)=>{
      const data=structuredClone(accounts.get(owner) ?? empty());
      const value=change(data);
      accounts.set(owner,structuredClone(data));
      return value;
    };
  }
  async function indexed(name='dotguri.learning.sync.v1') {
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open(name,1);
      req.onupgradeneeded=()=>req.result.createObjectStore('accounts');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    db.onversionchange=()=>db.close();
    const update=(owner,change)=>new Promise((resolve,reject)=>{
      const tx=db.transaction('accounts','readwrite'), store=tx.objectStore('accounts');
      let value, failure;
      tx.oncomplete=()=>resolve(value);
      tx.onabort=()=>reject(failure || tx.error);
      const req=store.get(owner);
      req.onsuccess=()=>{
        try {
          const data=req.result ?? empty();
          value=change(data);
          store.put(data,owner);
        } catch (error) {failure=error;tx.abort();}
      };
    });
    update.close=()=>db.close();
    return update;
  }

  function client(store,session,{clock=Date.now,uuid=()=>crypto.randomUUID()}={}) {
    const {owner,exchange}=session;
    if (!owner) throw Error('Account required');
    const {day,key,question,merge,project}=LearningEvents;
    let closed=false, retry, detach;
    const run=fn=>store(owner,data=>{
      if (closed) throw Error('Signed out');
      return fn(data);
    });
    function append(data,event) {
      data.events=merge(data.events,[event]);
      data.pending.push(event.id);
    }
    async function write(fn) {
      const value=await run(fn);
      retry?.();
      return value;
    }
    function start(lang,extra=false) {
      return write(data=>{
        const at=clock(), date=day(at), view=project(data.events,date);
        const existing=view.sessions.get(key(date,lang));
        if (!extra && existing) return existing.plan.id;
        const questions=Study.plan(view.state[lang],lang,date,extra).map(question);
        const id=uuid();
        append(data,{kind:'plan',id,at,lang,version:Lessons.version,extra,questions});
        return id;
      });
    }
    function cursor(data,id) {
      const view=project(data.events,day(clock()));
      const p=data.events.find(e=>e.kind==='plan' && e.id===id);
      if (!p) throw Error('Unknown plan');
      const {plan,done}=view.sessions.get(p.extra?id:key(day(p.at),p.lang));
      const slot=plan.questions.findIndex((_,i)=>!done.has(i));
      if (slot<0) return null;
      const draftKey=plan.id+':'+slot;
      const q=data.drafts.get(draftKey) ?? {...plan.questions[slot],raw:'',tries:[],help:0,corrected:false,feedback:''};
      return {plan,slot,draftKey,q,state:view.state[plan.lang]};
    }
    const current=id=>run(data=>{
      const c=cursor(data,id);
      return c && {plan:c.plan.id,slot:c.slot,question:c.q};
    });
    function submit(token,raw,action='submit') {
      return write(data=>{
        const c=cursor(data,token.plan);
        if (!c || c.slot!==token.slot || c.plan.id!==token.plan) throw Error('Stale question');
        const {plan,slot,draftKey,q,state}=c, at=clock();
        state.active={questions:[q],index:0,results:[]};
        data.drafts.set(draftKey,q);
        if (action==='hint') {Study.giveHint(q);return 'hint';}
        const status=Study.answer(state,raw,day(at),action);
        if (status==='explain') {
          q.result.at=at;
          const {kind,ok,first,clean,help,pending,retries}=q.result;
          append(data,{kind:'answer',id:uuid(),at,plan:plan.id,slot,
            result:{kind,ok,first,clean,help,pending,retries}});
        }
        return status;
      });
    }
    // 원문·힌트·검토 후보는 snapshot에만 두고 큐에는 허용한 이벤트만 넣는다.
    function checkpoint(snapshot) {
      return write(data=>{
        if ((data.snapshot?.serial ?? -1)>=snapshot.serial) {
          if (data.snapshot.writer!==snapshot.writer) throw Error('Stale snapshot');
          return;
        }
        const known=new Set(data.events.map(e=>e.id));
        const incoming=[];
        for (const lang of ['en','ja']) {
          for (const h of Study.sessions(snapshot[lang])) {
            incoming.push(...LearningEvents.eventsFor(h));
          }
        }
        data.events=merge(data.events,incoming);
        for (const e of data.events) if (!known.has(e.id)) data.pending.push(e.id);
        data.snapshot=snapshot;
      });
    }
    const restore=()=>run(data=>data.snapshot);
    async function sync() {
      if (!exchange) throw Error('Account not connected');
      const batch=await run(data=>{
        const ids=new Set(data.pending);
        return data.events.filter(e=>ids.has(e.id));
      });
      const reply=await exchange(batch);
      return run(data=>{
        if (reply.owner!==owner) throw Error('Account mismatch');
        data.events=merge(data.events,reply.events);
        const ack=new Set(reply.events.map(e=>e.id));
        data.pending=data.pending.filter(id=>!ack.has(id));
        if (reply.revision>=data.revision) {
          data.revision=reply.revision;
          data.updatedAt=reply.updatedAt;
        }
        return data.pending.length;
      });
    }
    function reconnect(target,onError) {
      detach?.();
      retry=()=>sync().catch(onError);
      const events=['online','pageshow','focus'];
      for (const event of events) target.addEventListener(event,retry);
      const listener=retry;
      detach=()=>{
        for (const event of events) target.removeEventListener(event,listener);
        if (retry===listener) retry=null;
      };
      retry();
      return detach;
    }
    const read=(date=day(clock()))=>run(data=>({...project(data.events,date),
      pending:data.pending.length,revision:data.revision,updatedAt:data.updatedAt}));
    return {start,current,submit,read,checkpoint,restore,sync,reconnect,logout(){closed=true;detach?.();}};
  }
  return {memory,indexed,client};
})();
