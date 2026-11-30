// Run against a local Firestore emulator only; never against production.
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,getDoc,setDoc,deleteDoc,collection,getDocs,serverTimestamp}=require('firebase/firestore');
test('weekly templates are isolated by authenticated owner and existing event access is preserved',async()=>{
 if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('A local Firestore emulator is required');
 const env=await initializeTestEnvironment({projectId:'demo-schedule-templates',firestore:{rules:fs.readFileSync(path.join(__dirname,'../firestore.rules'),'utf8')}});
 try {
  const a=env.authenticatedContext('alice').firestore(),b=env.authenticatedContext('bob').firestore(),guest=env.unauthenticatedContext().firestore();
  const ref=db=>doc(db,'users/alice/scheduleTemplates/weekly');
  const data=()=>({version:1,groups:[{title:'オンライン',weekly:{'1_class1':'no'}}],updatedAt:serverTimestamp()});
  await assertSucceeds(setDoc(ref(a),data()));await assertSucceeds(getDoc(ref(a)));await assertSucceeds(setDoc(ref(a),data()));
  for(const db of [b,guest]){
   await assertFails(getDoc(ref(db)));await assertFails(setDoc(ref(db),data()));await assertFails(deleteDoc(ref(db)));
  }
  await assertFails(getDocs(collection(b,'users/alice/scheduleTemplates')));
  await assertFails(setDoc(doc(a,'users/alice/scheduleTemplates/other'),data()));
  await assertFails(setDoc(ref(a),{...data(),extra:'not allowed'}));
  await assertFails(setDoc(ref(a),{...data(),updatedAt:null}));
  await assertFails(setDoc(ref(a),{...data(),version:2}));
  await assertFails(setDoc(ref(a),{...data(),groups:Array(51).fill({})}));
  await assertSucceeds(setDoc(doc(a,'events/event'),{ownerId:'alice',isOpen:true}));
  await assertSucceeds(setDoc(doc(guest,'events/event/responses/response'),{name:'参加者',answers:{}}));
  await assertSucceeds(getDoc(doc(a,'events/event/responses/response')));
  await assertFails(getDoc(doc(b,'events/event/responses/response')));
  await assertFails(getDoc(doc(guest,'events/event/responses/response')));
  await assertSucceeds(deleteDoc(ref(a)));
 }finally{await env.cleanup();}
});
