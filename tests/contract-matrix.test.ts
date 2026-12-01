import assert from 'node:assert/strict';
import {test} from 'node:test';
import type * as SdkContext from '../src/zoom/sdkContext';
import type * as Runtime from '../src/zoom/contractRuntime';
import type {ZoomSurfaceProduct} from '../src/zoom/surfaces';
import {GENERIC_CONTRACT,contractFixture} from './helpers/genericContract';
import {bundleHarness} from './helpers/bundleHarness';

const variants: [ZoomSurfaceProduct,'inPhone'|'inMeeting'|'inContactCenter','Phone'|'Meeting'|'Contact Center'][]=[
 ['ZOOM_PHONE','inPhone','Phone'],['ZOOM_MEETING','inMeeting','Meeting'],['ZOOM_CONTACT_CENTER','inContactCenter','Contact Center'],
];
for(const [product,runningContext,surface] of variants)test(`${product} minimal contract requests no profile, product data or OAuth`,async()=>{
 const contract=structuredClone(GENERIC_CONTRACT);
 Object.assign(contract.surface,{primary:product,products:[product],runningContext,clients:['desktop']});
 Object.assign(contract.debug.expectations,{runningContext,surface});
 Object.assign(contract.sdk,{requiredApis:['getSupportedJsApis'],optionalApis:['getRunningContext','onRunningContextChange']});
 Object.assign(contract.oauth,{flow:'none',scopes:[]});
 const plugin=contractFixture(contract);
 const runtime=await bundleHarness<typeof Runtime>('src/zoom/contractRuntime.ts',{}, {},[plugin]);
 assert.equal(runtime.ZOOM_OAUTH_ENABLED,false);
 const sdk=await bundleHarness<typeof SdkContext>('src/zoom/sdkContext.ts',{}, {},[plugin]);
 const calls:string[]=[],events:string[]=[];
 let requested:string[]=[];
 const client=new Proxy({}, {get:(_,name)=>{
  if(name==='onRunningContextChange')return ()=>{events.push(String(name));};
  if(String(name).startsWith('on'))return ()=>{throw Error('Unexpected event '+String(name));};
  return async(options?:{capabilities:string[]})=>{
   calls.push(String(name));
   if(name==='config'){requested=options!.capabilities;return {runningContext,unsupportedApis:[]};}
   if(name==='getSupportedJsApis')return {supportedApis:['getSupportedJsApis','getRunningContext','onRunningContextChange']};
   if(name==='getRunningContext')return {context:runningContext};
   throw Error('Unexpected data read '+String(name));
  };
 }}) as SdkContext.ZoomSdkClient;
 const result=await sdk.configureZoomSdk(client);
 sdk.registerZoomSdkRefreshHandlers(client,()=>undefined,result.config);
 assert.deepEqual(calls,['config','getSupportedJsApis','getRunningContext']);
 assert.deepEqual([...requested],['getSupportedJsApis','getRunningContext','onRunningContextChange']);
 assert.deepEqual(events,['onRunningContextChange']);
 assert.equal(result.user,undefined);assert.equal(result.phone,undefined);assert.equal(result.engagement,undefined);
});
