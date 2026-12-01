import assert from 'node:assert/strict';
import {test} from 'node:test';
import baseline from './fixtures/generic-zoom-app.contract.json';
import {validateZoomAppContract} from '../src/zoom/appContract';

for(const [product,context,surface] of [
 ['ZOOM_PHONE','inPhone','Phone'],['ZOOM_MEETING','inMeeting','Meeting'],
 ['ZOOM_MEETING','inWebinar','Meeting'],['ZOOM_CONTACT_CENTER','inContactCenter','Contact Center'],
])test(`${context} contract validates with its selected product`,()=>{
 const contract=structuredClone(baseline);
 Object.assign(contract.surface,{primary:product,products:[product],runningContext:context,clients:['desktop']});
 Object.assign(contract.debug.expectations,{runningContext:context,surface});
 assert.equal(validateZoomAppContract(contract).debug.expectations.surface,surface);
});
test('combined products permit diagnostics on a non-primary selected surface',()=>{
 const contract=structuredClone(baseline);
 contract.surface.products.push('ZOOM_PHONE');
 Object.assign(contract.debug.expectations,{runningContext:'inPhone',surface:'Phone'});
 assert.doesNotThrow(()=>validateZoomAppContract(contract));
});
test('rejects a diagnostic context and surface mismatch',()=>{
 const contract=structuredClone(baseline);
 Object.assign(contract.debug.expectations,{runningContext:'inContactCenter',surface:'Phone'});
 assert.throws(()=>validateZoomAppContract(contract),/Diagnostic surface and context must match/);
});
test('rejects diagnostics for an unselected product',()=>{
 const contract=structuredClone(baseline);
 Object.assign(contract.surface,{primary:'ZOOM_PHONE',products:['ZOOM_PHONE'],runningContext:'inPhone',clients:['desktop']});
 assert.throws(()=>validateZoomAppContract(contract),/Diagnostic context requires a selected product/);
});
test('rejects a configured product context that is not selected',()=>{
 const contract=structuredClone(baseline);
 contract.surface.runningContext='inPhone';
 assert.throws(()=>validateZoomAppContract(contract),/Surface running context requires a selected product/);
});
