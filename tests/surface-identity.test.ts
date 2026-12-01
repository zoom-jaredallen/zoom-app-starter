import assert from 'node:assert/strict';
import {test} from 'node:test';
import {detectSurface} from '../src/zoom/state';
import type {ZoomSurfaceContext} from '../src/zoom/sdkContext';

for(const [context,surface] of [['inPhone','Phone'],['inMeeting','Meeting'],['inWebinar','Meeting'],['inContactCenter','Contact Center']] as const){
 test(`${context} identifies its surface without reading product data`,()=>{
  assert.equal(detectSurface({runningContext:{context}}),surface);
  assert.equal(detectSurface({runningContext:{runningContext:context}}),surface);
  assert.equal(detectSurface({config:{runningContext:context} as ZoomSurfaceContext['config']}),surface);
 });
}
test('current running context overrides stale config and product payloads',()=>{
 assert.equal(detectSurface({runningContext:{context:'inPhone'},
  config:{runningContext:'inContactCenter'} as ZoomSurfaceContext['config'],engagement:{engagementId:'old'}}),'Phone');
 assert.equal(detectSurface({runningContext:{context:'inMainClient'},phone:{old:true}}),'Zoom Surface');
 assert.equal(detectSurface({runningContext:{context:'futureContext'},meeting:{meetingID:'old'}}),'Zoom Surface');
});
test('missing context retains legacy payload inference',()=>{
 assert.equal(detectSurface({engagement:{}}),'Contact Center');
 assert.equal(detectSurface({phone:{}}),'Phone');
 assert.equal(detectSurface({meeting:{}}),'Meeting');
 assert.equal(detectSurface({}),'Zoom Surface');
});
test('malformed optional response falls back to valid config context',()=>{
 assert.equal(detectSurface({runningContext:{context:42},config:{runningContext:'inPhone'} as ZoomSurfaceContext['config']}),'Phone');
});
