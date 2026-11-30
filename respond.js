import { dateList, formatTime } from './time-data.js?v=audit-1';
import { WEEKDAYS, DAY_NAMES, periodsFor, weekdayPeriods, weekendPeriods, newDraft, setWeekly, addException, expandDay, serializeDraft } from './response-model.js?v=easy-input-1';
import './response.js';
const $=id=>document.getElementById(id);
const marks={yes:'○',no:'×',maybe:'？'};
let current=null, busy=false;
const drafts=new Map();
const editors=new Map();
let templateTools=null;
const element=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
function button(text,action,cls='secondary'){const b=element('button',text,cls);b.type='button';b.onclick=action;return b;}
function cardFor(group,index){
  const card=element('section',null,'card');card.dataset.group=group.id;
  card.innerHTML=`<h2></h2><p class="hint">先に○・×・？を選び、マスを押すとその回答になります。曜日のまとめ入力も使えます。</p><div class="copy-tools toolbar"></div>
  <div class="answer-brush toolbar" role="group" aria-label="入力する回答"></div><div class="bulk-weekly"></div><h3>平日</h3><div class="simple-wrap weekday-table"></div>
  <h3>土日</h3><div class="simple-wrap weekend-table"></div>
  <p class="hint">授業時間が重なる30分枠に反映します（例：2限は10:30〜12:30）。複数の区分が重なる枠は×、？、○の順に優先します。必要な日時は下の表で修正できます。</p>
  <div class="range-editor"></div><details class="daily-detail"><summary>特定の日だけ細かく修正する</summary>
  <p class="hint">1マス30分です。マスを押して変更できます。パソコンでは押したままなぞると同じ回答を続けて付けられます。表は左右にスクロールできます。ここでの修正は曜日の回答より優先します。</p>
  <div class="date-navigation toolbar"></div><p class="page-range"></p>
  <div class="grid-wrap" role="region" aria-label="日付別の30分刻みの回答表" tabindex="0"></div></details>
  <p class="edit-status" role="status"></p>`;
  card.querySelector('h2').textContent=`${index+1}. ${group.title}`;
  const q=selector=>card.querySelector(selector), dates=dateList(current.startDate,current.endDate);
  let undo=null,page=0,dragValue=null,brush="yes";
  const status=message=>q('.edit-status').textContent=message;
  const remember=()=>{undo=structuredClone(drafts.get(group.id));undoButton.disabled=false;};
  const undoButton=button('直前の変更を元に戻す',()=>{if(!undo)return;drafts.set(group.id,undo);undo=null;undoButton.disabled=true;refresh();status('直前の変更を取り消しました。');});undoButton.disabled=true;
  for(const [sourceIndex,source] of current.groups.entries()){
    if(source.id===group.id)continue;
    const label=`質問${sourceIndex+1}`;
    const copyButton=button(`${label}からコピー`,()=>{remember();drafts.set(group.id,structuredClone(drafts.get(source.id)));refresh();status(`${label}「${source.title}」の回答をコピーしました。元に戻すこともできます。`);},'copy-button secondary');
    copyButton.dataset.sourceGroup=source.id;copyButton.title=`${label}：${source.title}`;
    copyButton.setAttribute('aria-label',`${label}「${source.title}」から回答をコピー`);
    q('.copy-tools').append(copyButton);
  }
  if(current.groups.length>1)q('.copy-tools').after(element('p','コピーすると、この質問の曜日別の回答と特定日の修正が置き換わります。','hint'));
  q('.copy-tools').append(undoButton);
  const next=()=>brush;
  const brushButtons=[];
  for(const [value,mark] of Object.entries(marks)) {
    const b=button(`${mark} を入力`,()=>{brush=value;brushButtons.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.answer===value)));status(`${mark}を選択中。マスを押すか、まとめて反映してください。`);},'secondary');
    b.dataset.answer=value;b.setAttribute('aria-pressed',String(value===brush));brushButtons.push(b);q('.answer-brush').append(b);
  }
  function choices(parent, label, items) {
    const field=element('fieldset',null,'days');field.append(element('legend',label));
    for(const [value,text] of items){const l=element('label',null,'choice'),input=document.createElement('input');input.type='checkbox';input.value=value;l.append(input,document.createTextNode(text));field.append(l);}
    parent.append(field);return ()=>[...field.querySelectorAll('input:checked')].map(i=>i.value);
  }
  const bulk=element('details');bulk.append(element('summary','曜日・時間帯をまとめて入力'));q('.bulk-weekly').append(bulk);
  for(const weekend of [false,true]){
    const box=element('section');bulk.append(box);
    const days=choices(box,weekend?'土日':'平日',(weekend?[6,0]:[1,2,3,4,5]).map(d=>[String(d),DAY_NAMES[d]+'曜']));
    box.append(button(weekend?'土日を両方選ぶ':'月〜金を選ぶ',()=>box.querySelectorAll('.days:first-child input').forEach(i=>i.checked=true)));
    const periods=choices(box,'時間帯',(weekend?weekendPeriods:weekdayPeriods).map(p=>[p.id,`${p.name} ${formatTime(Math.floor(p.start/30)*30)}〜${formatTime(Math.ceil(p.end/30)*30)}`]));
    box.append(button('選んだ曜日・時間帯に反映',()=>{
      const ds=days().map(Number),ps=periods();if(!ds.length||!ps.length){status('曜日と時間帯をそれぞれ選んでください。');return;}
      remember();setWeekly(drafts.get(group.id),ds,ps,brush,weekend);refresh();status(`${ds.map(d=>DAY_NAMES[d]).join('・')}曜の選んだ時間帯に${marks[brush]}を反映しました。特定日の修正はそのまま優先されます。`);
    }));
  }
  const range=element('details');range.append(element('summary','特定の日をまとめて変更'));q('.range-editor').append(range);
  const fields=element('div',null,'exception-fields');range.append(fields);
  function selectField(label,items){const l=element('label',label),select=document.createElement('select');select.setAttribute('aria-label',label);for(const [value,text] of items){const opt=element('option',text);opt.value=value;select.append(opt);}l.append(select);fields.append(l);return select;}
  const dateSelect=selectField('変更する日',dates.map(d=>[d,`${d}（${DAY_NAMES[new Date(d+'T00:00:00Z').getUTCDay()]}）`]));
  const times=Array.from({length:29},(_,i)=>480+i*30);
  const startSelect=selectField('開始',times.slice(0,-1).map(t=>[String(t),formatTime(t)]));
  const endSelect=selectField('終了',times.slice(1).map(t=>[String(t),formatTime(t)]));endSelect.value='1320';
  range.append(element('p','上で選んだ○・×・？を、この範囲に反映します。範囲外の回答は変えません。','hint'));
  range.append(button('終日を選ぶ（8:00〜22:00）',()=>{startSelect.value='480';endSelect.value='1320';}));
  range.append(button('この日時に反映',()=>{
    const exception={date:dateSelect.value,start:+startSelect.value,end:+endSelect.value,answer:brush};
    try {const draft=structuredClone(drafts.get(group.id));addException(draft,dates,exception);remember();drafts.set(group.id,draft);refresh();status(`${exception.date} ${formatTime(exception.start)}〜${formatTime(exception.end)}を${marks[brush]}にしました。`);}catch(e){status(e.message);}
  }));
  editors.set(group.id,{loadWeekly(weekly){remember();drafts.get(group.id).weekly=structuredClone(weekly);refresh();status('前回の曜日設定を読み込みました。今回の特定日の修正は残しています。送信前に確認してください。');}});
  const paint=(b,value,label)=>{b.textContent=marks[value];b.className=`simple-button ${value}`;b.setAttribute('aria-label',`${label}：${marks[value]}`);};
  function weeklyTable(days,periods,mount){
    const table=element('table',null,'simple-table');const head=element('thead'),row=element('tr');row.append(element('th','曜日'));
    for(const p of periods){const th=element('th',p.name);th.scope='col';th.append(element('small',`${formatTime(Math.floor(p.start/30)*30)}〜${formatTime(Math.ceil(p.end/30)*30)}`));th.title=`元の時間：${formatTime(p.start)}〜${formatTime(p.end)}`;row.append(th);}head.append(row);table.append(head);
    const body=element('tbody');for(const day of days){const tr=element('tr');const th=element('th',DAY_NAMES[day]);th.scope='row';tr.append(th);for(const p of periods){const td=element('td');const b=button('',()=>{remember();const d=drafts.get(group.id);setWeekly(d,[day],[p.id],next(d.weekly[`${day}_${p.id}`]||'maybe'),day===0||day===6);refresh();status(`${DAY_NAMES[day]}曜の${p.name}を変更しました。`);});b.dataset.weekday=day;b.dataset.period=p.id;b.dataset.label=`${DAY_NAMES[day]}曜 ${p.name} ${formatTime(Math.floor(p.start/30)*30)}〜${formatTime(Math.ceil(p.end/30)*30)}`;td.append(b);tr.append(td);}body.append(tr);}table.append(body);q(mount).append(table);
  }
  weeklyTable([1,2,3,4,5],weekdayPeriods,'.weekday-table');weeklyTable([6,0],weekendPeriods,'.weekend-table');
  const previous=button('前の7日',()=>{page=Math.max(0,page-7);buildGrid();}),following=button('次の7日',()=>{if(page+7<dates.length)page+=7;buildGrid();});q('.date-navigation').append(previous,following);
  function changeCell(b,value){const d=drafts.get(group.id),date=b.dataset.date,start=+b.dataset.minute;addException(d,dates,{date,start,end:start+30,answer:value});paint(b,value,`${date} ${formatTime(start)}〜${formatTime(start+30)}`);status(`${date} ${formatTime(start)}〜${formatTime(start+30)}を${marks[value]}にしました。`);}
  function buildGrid(){
    dragValue=null;const mount=q('.grid-wrap');mount.replaceChildren();const shown=dates.slice(page,page+7);previous.disabled=page===0;following.disabled=page+7>=dates.length;q('.page-range').textContent=`${shown[0]}〜${shown.at(-1)}（${dates.length}日中）`;
    const table=element('table',null,'detail-table'),head=element('thead'),hours=element('tr'),minutes=element('tr');const corner=element('th','日付');corner.rowSpan=2;corner.scope='col';hours.append(corner);
    for(let hour=8;hour<22;hour++){const th=element('th',`${hour}時`);th.colSpan=2;th.scope='colgroup';hours.append(th);for(let minute=0;minute<60;minute+=30){const label=element('th',`${String(minute).padStart(2,'0')}〜${String(minute+30).padStart(2,'0')}`);label.scope='col';minutes.append(label);}}head.append(hours,minutes);table.append(head);
    const body=element('tbody');for(const date of shown){const row=element('tr'),day=DAY_NAMES[new Date(date+'T00:00:00Z').getUTCDay()];const th=element('th',`${date.slice(5)}（${day}）`);th.scope='row';row.append(th);const values=expandDay(drafts.get(group.id),date);
      for(let i=0;i<28;i++){const minute=480+i*30,td=element('td');let mouseHandled=false;const b=button('',event=>{if(event.detail!==0&&mouseHandled){mouseHandled=false;return;}remember();changeCell(b,next(expandDay(drafts.get(group.id),date)[i*3]));});b.dataset.date=date;b.dataset.minute=minute;paint(b,values[i*3],`${date} ${formatTime(minute)}〜${formatTime(minute+30)}`);
        b.onpointerdown=event=>{if(event.pointerType!=='mouse'||event.button!==0)return;event.preventDefault();remember();dragValue=next(expandDay(drafts.get(group.id),date)[i*3]);mouseHandled=true;changeCell(b,dragValue);};
        b.onpointerenter=event=>{if(event.pointerType==='mouse'&&event.buttons===1&&dragValue)changeCell(b,dragValue);};td.append(b);row.append(td);
      }body.append(row);
    }table.append(body);mount.append(table);
  }
  window.addEventListener('pointerup',()=>{dragValue=null;});window.addEventListener('blur',()=>{dragValue=null;});
  q('.daily-detail').ontoggle=()=>{if(q('.daily-detail').open)buildGrid();};
  function refresh(){card.querySelectorAll('[data-weekday]').forEach(b=>paint(b,drafts.get(group.id).weekly[`${b.dataset.weekday}_${b.dataset.period}`]||'maybe',b.dataset.label));if(q('.daily-detail').open)buildGrid();}
  refresh();return card;
}
window.addEventListener('eventLoaded',event=>{
  current=event.detail;drafts.clear();editors.clear();$('cards').replaceChildren();
  $('pageTitle').textContent=current.title || '日程調整';
  try {dateList(current.startDate,current.endDate);for(const [index,group] of current.groups.entries()) {drafts.set(group.id,newDraft());$('cards').append(cardFor(group,index));}
    templateTools?.refresh();$('submitButton').disabled=!current.isOpen;$('answerFields').disabled=!current.isOpen;
    if(!current.isOpen){$('submitButton').textContent='回答受付終了';$('status').textContent='このイベントの回答受付は終了しています。';}
  }catch(error){current=null;$('status').textContent=error.message;}
});
$('submitButton').onclick=async()=>{
  if(busy || !current?.isOpen)return;
  const name=$('name').value.trim();if(!name){$('status').textContent='名前を入力してください。';$('name').focus();return;}
  if(name.length>50){$('status').textContent='名前は50文字以内で入力してください。';$('name').focus();return;}
  const answers=Object.fromEntries(current.groups.map(g=>[g.id,serializeDraft(drafts.get(g.id),current.startDate,current.endDate)]));
  // Keep margin for field/index overhead under Firestore's 1 MiB document limit.
  if(new TextEncoder().encode(JSON.stringify({name,answers})).length>700000){$('status').textContent='回答データが大きすぎます。主催者にイベントの期間や質問数を減らしてもらってください。';return;}
  const saveTemplateAfterSubmit=templateTools.captureSave();
  busy=true;templateTools.refresh();$('answerFields').disabled=true;$('submitButton').disabled=true;$('submitButton').textContent='送信中…';
  try{await window.saveResponseToFirestore(current.id,{name,answers});$('submitButton').textContent='送信済み';$('status').textContent='送信しました！ありがとうございます。';await saveTemplateAfterSubmit();}
  catch(error){console.error(error);busy=false;templateTools.refresh();$('answerFields').disabled=false;$('submitButton').disabled=false;$('submitButton').textContent='回答を送信';$('status').textContent='送信に失敗しました。入力内容は残っています。もう一度お試しください。';}
};
import { setupTemplateTools } from './response-template.js?v=easy-input-1';
templateTools=setupTemplateTools({getCurrent:()=>current,getDrafts:()=>drafts,canEdit:()=>!busy,apply:matches=>{for(const [id,weekly] of matches)editors.get(id)?.loadWeekly(weekly);}});
await import('./event.js');
