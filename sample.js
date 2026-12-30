// ?demo=1 전용. 결과를 직접 위조하지 않고 기존 출제·채점·복습 경로로 합성한다.
function sampleHistory(date) {
  const x=Study.initial();
  const days=[-52,-48,-43,-3,-2,-1];
  for (const n of days) {
    const d=Study.later(date,n),l=n<-3?'en':'ja',s=x[l];
    const a=Progress.begin(x,l,d);
    if (!a) continue;
    const [first,second]=Lessons.words.filter(w=>w.lang===l);
    while (s.active) {
      const q=Study.current(s),{w,e}=Study.item(q);
      const raw=q.type==='blank'?e.targets[0]:Study.meanings(w,e)[0];
      if (n===-43 && w.id===first.id) Study.giveHint(q);
      const miss=l==='en' && w===second;
      const outcome=Progress.submit(x,l,raw,d,miss?'skip':'submit');
      if (outcome!=='explain') throw Error('합성 풀이 실패: '+q.example);
      a.ms+=8000;
      Progress.next(x,l,d);
    }
  }
  return x;
}
