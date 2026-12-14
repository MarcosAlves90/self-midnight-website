import {deleteApp,initializeApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
import {expect,it} from "vitest";
import {parseCanonicalPowerSelection} from "@/lib/canonical-power-selection";
import {previewExplicitlyOwnedDeviceQuote} from "@/modules/character-assets/domain/canonical-asset-pricing";
import type {CharacterAsset} from "@/modules/character-assets/domain/types";

const projectId="demo-midnight-636-storage-probe";
it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_PROBE !== "1")("synthetic storage experiment: a quote and private graph debit once with preserved legacy view",async()=>{
 if(process.env.FIRESTORE_EMULATOR_HOST!=="127.0.0.1:18557" || process.env.FIREBASE_PROJECT_ID!==projectId) throw Error("This prototype requires the isolated local demo emulator");
 const app=initializeApp({projectId},"item-probe-636");
 try {
  const db=getFirestore(app);
  const sheet=db.doc("users/fictional-owner/characters/fixture");
  const manifest=db.doc("probePrivateSheetFixtures/fixture");
  const item=manifest.collection("items").doc("fictional-device");
  const legacy=["legacy-personal-definition"];
  const frozen={session:"fictional",personalIds:legacy};
  const command={id:"fixture-commit-1",name:"Dispositivo fictício",sheetVersion:1};
  const selection={id:"device-derived",name:command.name,rank:10,descriptors:[],effectIds:["imunidade"],modifiers:[{id:"removed-by-others",modifierId:"removivel",options:{removableMode:"easy"}}]};
  const root=parseCanonicalPowerSelection(selection);
  if(!root) throw Error("Invalid synthetic definition");
  const asset:CharacterAsset={id:"fictional-device",kind:"device",name:command.name,pointCost:0,deviceRemovability:"easily-removable"};
  const price=previewExplicitlyOwnedDeviceQuote(asset.id,{assets:[asset],ownership:{sheetId:"fixture",sameSheetItemIds:new Set([asset.id]),reservedLegacyDefinitionIds:new Set(legacy),explicitRoots:[{root,owner:{kind:"item",sheetId:"fixture",itemId:asset.id}}]}});
  if(price.kind!=="priced") throw Error("Synthetic canonical price unavailable");
  expect(price.quote).toMatchObject({unit:"PP",gross:10,points:6});
  await sheet.create({userId:"fictional-owner",version:1,powers:legacy,balance:20,frozen});
  await manifest.create({project:"fictional",sequence:1});
  let callbackCount=0;
  const commit=(actor:string, name:string, id=command.id, expected=command.sheetVersion)=>db.runTransaction(async tx=>{
   callbackCount++;
   const [s,m,i]=await tx.getAll(sheet,manifest,item);
   if(s.get("userId")!==actor) throw Error("scope");
   if(i.exists&&i.get("receipt.id")===id){
    if(i.get("receipt.name")!==name) throw Error("changed replay");
    return {receiptVersion:i.get("receipt.version"),currentVersion:s.get("version"),fresh:false};
   }
   if(s.get("version")!==expected||m.get("sequence")!==expected) throw Error("stale");
   if(i.exists||name!==command.name||s.get("balance")<price.quote.points) throw Error("inadmissible");
   tx.update(sheet,{version:expected+1,balance:s.get("balance")-price.quote.points});
   tx.update(manifest,{sequence:expected+1,ownedIds:[item.id]});
   tx.create(item,{definition:selection,unit:price.quote.unit,quoted:price.quote.points,receipt:{id,name,version:expected+1}});
   return {receiptVersion:expected+1,currentVersion:expected+1,fresh:true};
  });
  await expect(commit("non-owner",command.name)).rejects.toThrow("scope");
  const results=await Promise.all([commit("fictional-owner",command.name),commit("fictional-owner",command.name)]);
  expect(results.filter(r=>r.fresh)).toHaveLength(1);
  expect(results.map(r=>r.receiptVersion)).toEqual([2,2]);
  await expect(commit("fictional-owner","different intent")).rejects.toThrow("changed replay");
  await expect(commit("fictional-owner",command.name,"unrelated-stale",1)).rejects.toThrow("stale");
  await sheet.update({version:3,display:"legend changed only"});
  expect(await commit("fictional-owner",command.name)).toEqual({receiptVersion:2,currentVersion:3,fresh:false});
  expect((await sheet.get()).data()).toMatchObject({version:3,powers:legacy,balance:14,frozen});
  expect((await manifest.get()).data()).toEqual({project:"fictional",sequence:2,ownedIds:["fictional-device"]});
  expect((await manifest.collection("items").get()).size).toBe(1);
  console.log({callbackCount,canonicalPoints:price.quote.points,priorViewPreserved:true,committedVersion:2,currentVersion:3});
 }finally{await deleteApp(app);}
},20000);
