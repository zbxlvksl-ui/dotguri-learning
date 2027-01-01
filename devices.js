// 연결 설정은 공개 API 주소가 설정된 빌드에서만 표시한다.
let syncTimer, syncing=false, repeatSync=false, deviceBusy=false, nextDelay=1000;
function scheduleSync(delay=400) {
  clearTimeout(syncTimer);
  syncTimer=setTimeout(syncNow,delay);
}
function startSync() {
  for (const name of ['online','focus','pageshow']) addEventListener(name,()=>scheduleSync(0));
  setInterval(()=>{if (!document.hidden && !syncing) scheduleSync(0);},30000);
  scheduleSync(0);
}
function deviceMessage(value) {
  const status=$('#deviceStatus');
  if (status) status.textContent=value;
}
async function switchProfile() {
  locked=true;
  client.logout();
  history.replaceState({view:'home',l:'en'},'',location.pathname+(Lessons.course?location.search:''));
  location.reload();
}
async function deviceError(error) {
  if (error.status===401 && link.device) {
    locked=true;
    app.textContent='이 기기의 연결이 해제됐어요. 로컬 학습으로 돌아갑니다.';
    await link.forget();
    return switchProfile();
  }
  deviceMessage(error.status===403?'코드가 만료됐거나 권한이 없어요. 새 코드와 기기 권한을 확인해 주세요.':
    error.status===429?'잠시 후 다시 시도해 주세요.':'연결을 확인해 주세요. 저장한 풀이는 다시 전송해요.');
}
async function syncNow() {
  if (locked || !link?.device) return;
  if (syncing) {repeatSync=true;return;}
  syncing=true;
  try {
    await client.sync();
    const serial=state.serial, view=await client.read();
    if (locked) return;
    if (state.serial!==serial || view.pending) repeatSync=true;
    else if (state.revision!==view.revision && screen!=='play') {
      const merged=ConnectedStudy.rebuild(state,view);
      state=LocalStudy.validate({...merged,revision:view.revision});
      save(false);
      if (['home','stats','collection','finish'].includes(screen)) show(screen,lang);
    }
    nextDelay=1000;
    deviceMessage(view.pending?'전송 대기 중':'동기화됨');
  } catch (error) {
    await deviceError(error);
    if (!locked) {
      scheduleSync(nextDelay);
      nextDelay=Math.min(30000,nextDelay*2);
    }
  } finally {
    syncing=false;
    if (repeatSync && !locked) {repeatSync=false;scheduleSync();}
  }
}
function deviceSettings() {
  const action=(name,title)=>btn('device-'+name,title,'mainBtn');
  const d=link.device;
  const controls=d ? '<h2>연결된 기기 · '+(d.role==='manager'?'관리':'학습')+' · '+esc(d.id.slice(0,8))+'</h2>'+
    (d.role==='manager'?action('invite','일회용 코드 발급')+(Lessons.course?'':action('inviteToday','Android 오늘 카드 연결'))+action('list','기기 관리'):'')+
    action('leave','이 기기 연결 해제') :
    '<h2>로컬 학습</h2><p class="muted">기존 진도에 연결해도 이 브라우저의 로컬 기록은 따로 남아요.</p>'+
    action('join','일회용 코드로 연결')+action('create','첫 기기에서 동기화 시작');
  const course=Lessons.course?'<h2>영어·일본어 각 '+Lessons.courseSize+'개 시범 과정</h2>'+
    '<p class="muted">기존 10개 과정과 연결·진도를 따로 관리해요. '+
    (d?'해설까지 본 문제를 동기화해요. 입력 원문은 이 기기에만 남아요.':
      '연결 전에는 이 기기에만 저장돼요. 첫 기기에서 기록 복사를 선택하면 기존 300개 과정의 풀이도 함께 동기화해요. 다른 기기에서는 이 과정에서 발급한 코드를 입력하세요.')+'</p>':'';
  return course+controls+'<p id="deviceStatus" role="status"></p><div id="deviceList"></div>';
}
async function deviceAction(action,button) {
  if (!link || locked || deviceBusy) return;
  deviceBusy=true;
  try {
    if (action==='device-create' || action==='device-join') {
      const create=action==='device-create';
      const code=create?null:prompt('관리 기기에서 발급한 일회용 코드를 입력해 주세요.')?.replace(/[ -]/g,'').toUpperCase();
      if (!create && !code) return;
      if (create && !confirm('새 동기화 공간을 만들까요? 기존 기기에 연결하려면 취소하고 코드를 입력해 주세요.')) return;
      const copy=create && confirm(Lessons.course?'현재 시범 과정의 문제 순서와 풀이 결과를 새 공간에 복사할까요? 입력 원문은 전송하지 않아요. 로컬 기록은 유지되며 취소하면 빈 공간으로 시작해요.':'이 기기의 전송 가능한 학습 기록을 새 공간에 복사할까요? 이전 버전 기록과 입력 원문은 전송하지 않아요. 취소하면 빈 공간으로 시작해요.');
      await link.connect(code,copy?structuredClone(state):null);
      return switchProfile();
    }
    if (action==='device-invite' || action==='device-inviteToday') {
      const card=action==='device-inviteToday';
      if (card && !confirm('돝구리 오늘 카드에서 학습 진도만 읽을 수 있게 할까요? 기존 미사용 코드는 만료돼요.')) return;
      const {code}=await link.request(card?'inviteToday':'invite');
      alert((card?'돝구리 오늘 카드에 입력해 주세요. ':'본인 기기에만 입력해 주세요. ')+'5분 동안 한 번만 사용해요.\n'+code.match(/.{4}/g).join('-'));
    } else if (action==='device-leave') {
      if (!confirm('이 기기를 연결 해제할까요? 미전송 기록은 동기화되지 않아요. 마지막 관리 기기는 다른 기기에 관리 권한을 먼저 주세요.')) return;
      await link.request('leave');
      await link.forget();
      return switchProfile();
    } else {
      if (action!=='device-list') {
        const device=button.dataset.device;
        if (!confirm(device.slice(0,8)+(action==='device-promote'?' 기기에 다른 기기를 관리할 권한을 줄까요?':' 기기의 연결을 해제할까요?'))) return;
        await link.request(action.slice(7),{device});
      }
      const {devices}=await link.request('list');
      const list=$('#deviceList');
      if (!list) return;
      list.replaceChildren();
      for (const d of devices) {
        if (d.id===link.device.id) continue;
        const row=document.createElement('p');
        const roles={manager:'관리',learner:'학습',today:'오늘 카드'};
        row.textContent=d.id.slice(0,8)+' · '+roles[d.role]+' · '+new Date(Number(d.created)).toLocaleDateString();
        for (const name of d.role==='learner'?['promote','revoke']:['revoke']) {
          const b=document.createElement('button');
          b.textContent=name==='promote'?'관리 권한 부여':'연결 해제';
          b.className='mainBtn';
          b.dataset.action='device-'+name;
          b.dataset.device=d.id;
          row.append(b);
        }
        list.append(row);
      }
      if (!list.children.length) list.textContent='다른 연결 기기가 없어요.';
    }
  } catch (error) {await deviceError(error);}
  finally {deviceBusy=false;}
}
