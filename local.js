// 미연결 프로필 전용. 로그인한 소유자에게 이 저장본이나 큐를 자동으로 넘기지 않는다.
const LocalStudy=(()=>{
  const legacy='dotguri.learning.pilot.v1';
  const journal=Lessons.course?'dotguri.learning.course'+(Lessons.storageSize ?? Lessons.courseSize)+'.v1':'dotguri.learning.local.v2';
  function validate(s) {
    if (s.version!==1 || !['en','ja'].every(l=>Study.validProgress(s[l],l) &&
        (s[l].paused || []).every(active=>Study.validProgress({...s[l],active},l))))
      throw Error('Invalid progress');
    return s;
  }
  function recover(storage,stored) {
    const pending=storage.getItem(journal);
    if (pending) {
      const next=validate(JSON.parse(pending));
      if (!stored || next.serial>stored.serial) return next;
    }
    if (stored) return validate(stored);
    const raw=Lessons.course?null:storage.getItem(legacy);
    const s=raw?validate(JSON.parse(raw)):Study.initial();
    for (const l of ['en','ja']) {
      const a=s[l].active;
      for (const h of Study.sessions(s[l])) delete h.plan;
      if (a) a.legacy=true;
    }
    s.serial=0;
    return s;
  }
  async function open() {
    const store=await LearningRepository.indexed(journal);
    return LearningRepository.client(store,{owner:'unlinked'});
  }
  return {validate,recover,open,journal,legacy};
})();
