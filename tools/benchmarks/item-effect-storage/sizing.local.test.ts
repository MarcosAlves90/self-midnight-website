import {expect,it} from "vitest";
import {parseCanonicalPowerSelection} from "@/lib/canonical-power-selection";
import {partitionEffectReadViews} from "@/modules/character-assets/domain/effect-ownership-views";

it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_SIZING !== "1")("samples fictional canonical selections: serialized chars and warm decode/partition only",()=>{
 const minimal = (id: string) => ({id,name:"Proteção fictícia",rank:1,descriptors:["Ficção"],modifiers:[],effectIds:["protecao"]});
 const legacy = Array.from({length:32},(_,i)=>parseCanonicalPowerSelection(minimal("legacy-"+i))!);
 for (const [roots, members, notes] of [[8,2,80],[32,4,256],[64,8,256],[128,8,512],[64,16,2000]]){
   const rows=Array.from({length:roots},(_,i)=>({
     itemId:"fictitious-device-"+i,
     definition:{...minimal("root-"+i),notes:"x".repeat(notes),alternatives:Array.from({length:members},(_,j)=>({...minimal("alt-"+i+"-"+j),notes:"x".repeat(notes)}))},
   }));
   const json=JSON.stringify(rows);
   const decodedOnce=rows.map(r=>parseCanonicalPowerSelection(r.definition)!);
   const sameSheetItemIds=new Set(rows.map(r=>r.itemId));
   const authorizedEncounterItemIds=new Set(rows.filter((_,i)=>i%2===0).map(r=>r.itemId));
   const ts:number[]=[];
   let result;
   for (let iter=0;iter<82;iter++){
     const start=performance.now();
     const parsed=JSON.parse(json) as typeof rows;
     const explicitRoots=parsed.map(r=>({root:parseCanonicalPowerSelection(r.definition)!,owner:{kind:"item" as const,sheetId:"synthetic",itemId:r.itemId}}));
     result=partitionEffectReadViews({legacy,knownGraph:{sheetId:"synthetic",sameSheetItemIds,explicitRoots},authorizedEncounterItemIds});
     if(iter>=12)ts.push(performance.now()-start);
   }
   expect(result?.status).toBe("ready");
   expect(result?.legacy).toBe(legacy);
   expect(result?.encounterItems.length).toBe(roots/2);
   ts.sort((a,b)=>a-b);
   console.log(JSON.stringify({roots,members,definitions:roots*(1+members),notes,wireJsonUtf8:Buffer.byteLength(json,"utf8"),hydratedJsonUtf8:Buffer.byteLength(JSON.stringify(decodedOnce),"utf8"),p50ms:+ts[35].toFixed(2),p95ms:+ts[66].toFixed(2),n:ts.length}));
 }
});
