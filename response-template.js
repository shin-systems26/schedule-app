import { auth, db, provider } from './firebase.js';
import { onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { makeTemplate, matchTemplate } from './weekly-template.js?v=easy-input-1';
export function setupTemplateTools({getCurrent,getDrafts,apply,canEdit}) {
  const $=id=>document.getElementById(id);
  let pending=false,version=0;
  const status=message=>$('templateStatus').textContent=message;
  function refresh(){
    const user=auth.currentUser,available=!!user && !!getCurrent()?.isOpen && !pending;
    $('templateAccount').textContent=user?`ログイン中：${user.email || user.displayName || 'Googleアカウント'}`:'回答の再利用にはGoogleログインが必要です。';
    $('templateLogin').hidden=!!user;$('templateLogout').hidden=!user;
    $('templateLogin').disabled=pending;$('templateLogout').disabled=pending;
    for(const id of ['templateLoad','templateSave','templateRemember'])$(id).disabled=!available;
    $('templateLoad').disabled ||= !canEdit();
    $('templateDelete').disabled=!user||pending;
  }
  async function run(action){
    if(pending)return false;
    pending=true;refresh();const uid=auth.currentUser?.uid,epoch=version,eventId=getCurrent()?.id;
    const valid=()=>uid===auth.currentUser?.uid && epoch===version && eventId===getCurrent()?.id;
    try {await action({uid,valid});return true;}catch(error){
      if(valid())status(error.code==='permission-denied'?'曜日設定を保存・取得する権限がありません。管理者に設定を確認してください。通常の回答はそのまま送信できます。':'操作できませんでした。入力内容は残っています。もう一度お試しください。');
      return false;
    }finally{pending=false;refresh();}
  }
  const reference=uid=>{if(!uid)throw Error('ログインしてください。');return doc(db,'users',uid,'scheduleTemplates','weekly');};
  const save=()=>run(async({uid,valid})=>{
    if(!getCurrent()?.isOpen)throw Error('回答受付終了');
    const payload=makeTemplate(getCurrent().groups,getDrafts());
    if(new TextEncoder().encode(JSON.stringify(payload)).length>100000)throw Error('設定が大きすぎます');
    await setDoc(reference(uid),{...payload,updatedAt:serverTimestamp()});
    if(valid())status('本人専用の曜日設定を保存しました。次回はこのGoogleアカウントで読み込めます。特定日の修正は保存していません。');
  });
  $('templateLogin').onclick=()=>run(async()=>{await signInWithPopup(auth,provider);});
  $('templateLogout').onclick=()=>run(async()=>{await signOut(auth);});
  $('templateSave').onclick=save;
  $('templateLoad').onclick=()=>run(async({uid,valid})=>{
    const snap=await getDoc(reference(uid));if(!valid()||!canEdit()||!getCurrent()?.isOpen)return;
    if(!snap.exists()){status('保存済みの曜日設定はまだありません。今回の入力後に保存してください。');return;}
    const matches=matchTemplate(snap.data(),getCurrent().groups);
    if(!matches.size){status('今回と同じ質問の設定がありません。質問が違う場合は自動でコピーしません。');return;}
    if(!window.confirm(`${matches.size}件の質問の曜日設定を前回の内容に置き換えます。今回の特定日の修正は残ります。読み込みますか？`))return;
    if(!valid())return;apply(matches);status(`${matches.size}件を読み込みました。質問ごとの「元に戻す」で取り消せます。今回の予定を確認してから送信してください。`);
  });
  $('templateDelete').onclick=()=>{
    if(!window.confirm('保存した曜日設定を削除しますか？送信済みのイベント回答は削除されません。'))return;
    return run(async({uid,valid})=>{await deleteDoc(reference(uid));if(valid())status('保存した曜日設定を削除しました。');});
  };
  onAuthStateChanged(auth,()=>{version++;$('templateRemember').checked=false;status('');refresh();});
  refresh();
  return {refresh,save,captureSave:()=>{const uid=auth.currentUser?.uid,epoch=version,wanted=$('templateRemember').checked;return ()=>wanted && uid && uid===auth.currentUser?.uid && epoch===version ? save() : Promise.resolve(false);}};
}
