const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module'),{generateKeyPairSync}=require('node:crypto');
const repo=process.cwd(), app=createRequire(path.join(repo,'package.json'));
const project='demo-midnight', address='127.0.0.1';
const firestore=process.env.FIRESTORE_EMULATOR_HOST, authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST;
assert.match(firestore,/^127\.0\.0\.1:\d+$/);assert.match(authHost,/^127\.0\.0\.1:\d+$/);
process.env.FIREBASE_PROJECT_ID=project;process.env.FIREBASE_CLIENT_EMAIL='emulator@demo-midnight.iam.gserviceaccount.com';
process.env.FIREBASE_PRIVATE_KEY=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}}).privateKey;
const admin=app('firebase-admin');const adminApp=admin.initializeApp({projectId:project});
const adb=adminApp.firestore(),aauth=adminApp.auth(),stamp=Date.now();
const id={gm:'canvas-gm-'+stamp,guest:'canvas-guest-'+stamp}, pass='synthetic-test-password';
const encounterId='canvas-qa-'+stamp, ref=adb.doc('encounters/'+encounterId);
const {initializeApp,deleteApp}=app('firebase/app'),{getAuth,connectAuthEmulator,signInWithEmailAndPassword}=app('firebase/auth');
const {getFirestore,connectFirestoreEmulator,doc,getDoc,onSnapshot,terminate}=app('firebase/firestore');
const clients=[];
async function connect(role,reload=false){
 const context=initializeApp({projectId:project,apiKey:'isolated-emulator',appId:'1:123456789:web:synthetic'},role+stamp+(reload?'reload':''));
 const auth=getAuth(context);connectAuthEmulator(auth,'http://'+authHost,{disableWarnings:true});
 const db=getFirestore(context);connectFirestoreEmulator(db,address,Number(firestore.split(':')[1]));
 const {user}=await signInWithEmailAndPassword(auth,id[role]+'@example.test',pass);clients.push({context,db});
 return {db,token:await user.getIdToken(),read:async()=> (await getDoc(doc(db,'encounters',encounterId))).data()};
}
function observed(db,segments,predicate,operate){
 return new Promise((resolve,reject)=>{
  let first=true, stop=()=>{}, stored, operated=false;
  const timeout=setTimeout(()=>{stop();reject(new Error('No synchronized snapshot: '+segments.join('/')));},20000);
  const finish=()=>{if(!stored||!operated)return;clearTimeout(timeout);stop();resolve(stored);};
  stop=onSnapshot(doc(db,...segments),{includeMetadataChanges:true},snap=>{
   if(snap.metadata.fromCache)return;
   const data=snap.data(); if(first)console.log('live baseline',data?.version);
   if(first){first=false;assert.equal(predicate(data),false,'snapshot already matched stale test');Promise.resolve().then(operate).then(()=>{operated=true;finish();},err=>{clearTimeout(timeout);stop();reject(err);});}
   if(predicate(data)){stored=data;finish();}
  },err=>{clearTimeout(timeout);stop();reject(err);});
 });
}
const target=path.join(repo,'.next','canvas-emulator-'+process.pid+'.cjs');
async function main(){
 fs.mkdirSync(path.dirname(target),{recursive:true});
 await app('esbuild').build({stdin:{contents:
   "export { POST as tabletop } from '@/app/api/encounters/[encounterId]/tabletop/route';\n"+
   "export { POST as events } from '@/app/api/encounters/[encounterId]/events/route';\n"+
   "export { POST as art } from '@/app/api/encounters/[encounterId]/map-art/route';\n"+
   "export { createEncounterDocument } from '@/services/repository/encounter-repo';\n"+
   "export { applyEncounterEvent } from '@/modules/encounter-state';\n"+
   "export { createEncounterSession } from '@/modules/encounter-session-state/application/create-encounter-session';",resolveDir:repo,loader:'ts'},tsconfig:path.join(repo,'tsconfig.json'),platform:'node',packages:'external',bundle:true,format:'cjs',outfile:target});
 const lib=app(target);
 for(const role of Object.keys(id)){
   await aauth.createUser({uid:id[role],email:id[role]+'@example.test',password:pass,emailVerified:true});
   await aauth.setCustomUserClaims(id[role],{admin:role==='gm'});
   await adb.doc('users/'+id[role]).set({displayName:role});
 }
 const original=lib.createEncounterDocument({title:'Canvas QA',tabletop:true,participants:[]},encounterId,id.gm);
 const profile={kind:'vehicle',size:'medium',strength:0,speed:[{mode:'ground',effectId:'speed',rank:2}],defense:0,toughness:5,passengerCapacity:2,features:['Remote Control']};
 let state=original.state;
 const add=participant=>{state=lib.applyEncounterEvent(state,{type:'add-participant',participant}).state};
 add({id:'driver',label:'Piloto',userId:id.gm,characterId:'driver-sheet',initiative:10,position:{x:0,y:0},vehicleAssetId:'car',vehicleLabel:'Rover',vehicleProfile:profile});
 add({id:'rider',label:'Passageiro',userId:id.guest,characterId:'rider-sheet',initiative:20,position:{x:0,y:0}});
 state=lib.applyEncounterEvent(state,{type:'start-encounter'}).state;
 state=lib.applyEncounterEvent(state,{type:'board-vehicle',passengerId:'rider',vehicleParticipantId:'driver'}).state;
 state.tabletopAssets={markers:[{kind:'note',id:'note-one',text:'Bilhete',color:'yellow',position:{x:5,y:5}},{kind:'note',id:'note-two',text:'Bilhete',color:'yellow',position:{x:10,y:10}}],library:[]};
 await ref.set({...original,state,session:lib.createEncounterSession([{participantId:"driver"},{participantId:"rider"}]),participantUserIds:[id.guest]});
 const gm=await connect('gm'),guest=await connect('guest');
 const segments=['encounters',encounterId];
 assert.deepEqual((await guest.read()).state.participants.rider.position,{x:0,y:0});
 async function send(route,who,body){
   const response=await lib[route](new Request('http://127.0.0.1/api/encounters/'+encounterId+'/'+route,{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+who.token},body:JSON.stringify(body)}),{params:Promise.resolve({encounterId})});
   return {status:response.status,body:await response.json()};
 }
 const sendOk=async(route,who,body)=>{const res=await send(route,who,body);assert.equal(res.status,200,JSON.stringify(res));return res.body;};
 const initial=(await gm.read()).version;
 const noteMove={type:'move-scene-marker',markerId:'note-one',position:{x:15,y:5},expectedVersion:initial};
 assert.equal((await send('tabletop',guest,noteMove)).status,403);
 const moved=await observed(guest.db,segments,d=>d?.state.tabletopAssets.markers.find(m=>m.id==='note-one').position.x===15,
   ()=>sendOk('tabletop',gm,noteMove));
 console.log('PASS authorized marker movement and guest denial');
 const staleVersion=moved.version;
 assert.equal(staleVersion,initial+1);
 assert.equal(moved.state.tabletopAssets.markers.find(m=>m.id==='note-two').position.x,10);
 const race=[{...noteMove,expectedVersion:staleVersion,position:{x:20,y:5}},
   {type:'remove-scene-marker',markerId:'note-one',expectedVersion:staleVersion}];
 const concurrent=await observed(guest.db,segments,d=>d?.version===staleVersion+1,async()=>{
   const writes=await Promise.all(race.map(command=>send('tabletop',gm,command)));
   assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
 });
 if(concurrent.state.tabletopAssets.markers.some(m=>m.id==='note-one')){
   await observed(guest.db,segments,d=>!d?.state.tabletopAssets.markers.some(m=>m.id==='note-one'),
     ()=>sendOk('tabletop',gm,{type:'remove-scene-marker',markerId:'note-one',expectedVersion:concurrent.version}));
 }
 console.log('PASS competing marker movement/removal');
 const reload=await connect('guest',true);
 const clean=(await reload.read());
 assert.equal(clean.state.tabletopAssets.markers.length,1);
 assert.equal(clean.state.tabletopAssets.markers[0].id,'note-two');
 const relocate={type:'set-vehicle-position',participantId:'driver',position:{x:25,y:0},expectedVersion:clean.version};
 const remote=await observed(guest.db,segments,d=>d?.state.participants.driver.vehiclePosition?.x===25,
   ()=>sendOk('events',gm,{event:relocate}));
 console.log('PASS real remote movement snapshot');
 assert.deepEqual(remote.state.participants.rider.position,{x:25,y:0});
 assert.deepEqual(remote.state.participants.driver.position,{x:0,y:0});
 assert.equal(remote.state.activeParticipantId,'rider');
 assert.equal((await send('events',gm,{event:relocate})).status,409);
 const deny=await send('tabletop',gm,{type:'remove-piece',participantId:'rider',expectedVersion:remote.version});
 assert.equal(deny.status,409,JSON.stringify(deny));
 const blockedVehicle=await send('tabletop',gm,{type:'remove-piece',participantId:'driver',expectedVersion:remote.version});
 assert.equal(blockedVehicle.status,409,JSON.stringify(blockedVehicle));
 assert.match(blockedVehicle.body.message,/passengers/);
 assert.equal((await gm.read()).version,remote.version);
 assert.equal((await gm.read()).state.participants.rider.ridingVehicleParticipantId,'driver');
 console.log('PASS onboard rider protects vehicle from accidental removal; snapshot unchanged');
 let turn=remote;
 for(let i=0;i<2;i++){
   await sendOk('events',gm,{event:{type:'advance-turn',expectedVersion:turn.version}});
   turn=await gm.read();
 }
 assert.equal(turn.state.activeParticipantId,'rider');
 const disembarked=await observed(guest.db,segments,d=>!d?.state.participants.rider.ridingVehicleParticipantId,
   ()=>sendOk('events',guest,{event:{type:'leave-vehicle',passengerId:'rider'}}));
 assert.deepEqual(disembarked.state.participants.rider.position,{x:25,y:0});
 const released=await observed(guest.db,segments,d=>!d?.state.participants.driver,()=>sendOk('tabletop',gm,
   {type:'remove-piece',participantId:'driver',expectedVersion:disembarked.version}));
 assert.equal(released.state.activeParticipantId,'rider');
 assert.equal(released.state.participants.rider.ridingVehicleParticipantId,undefined);
 assert.equal(released.state.initiativeOrder.includes('driver'),false);
 assert.deepEqual(released.participantUserIds,[id.guest]);
 assert.equal((await reload.read()).state.participants.driver,undefined);
 console.log('PASS real Firebase Auth and Firestore emulator; actual Next routes. Note role denial/live move/move-delete race/removal/reload; remote/pilot/rider/current turn; stale position, linked removal and stable membership.');
}
main().catch(err=>{console.error(err);process.exitCode=1}).finally(async()=>{
 for (const {db,context} of clients){await terminate(db).catch(()=>{});await deleteApp(context).catch(()=>{});}
 await adb.terminate().catch(()=>{});await Promise.all(admin.apps.filter(Boolean).map(x=>x.delete().catch(()=>{})));
 if(fs.existsSync(target))fs.unlinkSync(target);
});
