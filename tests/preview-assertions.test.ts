import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expectVariableRead, hasVariableRead } from './helpers/previewAssertions';
import type { SimulatorTraceEntry } from '../src/zoom/simulator/types';

const api = 'getEngagementVariableValue';
const base = { scenarioId: 'zcc-switch-engagement', scenarioVersion: 1 as const,
  simulatorVersion: 1 as const, sdkPackageVersion: '0.16.41' as const, sdkConfigVersion: '0.16', api };
const call = (sequence: number, engagementId: string): SimulatorTraceEntry =>
  ({ ...base, sequence, type: 'call', args: { engagementId } });
const result = (sequence: number, value: string): SimulatorTraceEntry =>
  ({ ...base, sequence, type: 'result', result: { variables: [{ id: 'tier', value }] } });
const driver = (trace: SimulatorTraceEntry[]) => ({ trace: async () => trace });

test('A cannot consume the only B result from interleaved variable reads', async () => {
  await assert.rejects(expectVariableRead(driver([
    call(1, 'engagement-a'), call(2, 'engagement-b'), result(3, 'only-b'),
  ]), 'engagement-a', 'only-b'));
});

test('completed overlapping reads still cannot establish A ownership', async () => {
  assert.equal(hasVariableRead([
    call(1, 'engagement-a'), call(2, 'engagement-b'), result(3, 'only-b'), result(4, 'only-a'),
  ], 'engagement-a', 'only-a'), false);
  assert.equal(hasVariableRead([
    call(1, 'engagement-a'), call(2, 'engagement-b'), result(3, 'only-b'), result(4, 'only-a'),
  ], 'engagement-b', 'only-b'), false);
});

test('sequential calls preserve engagement and fresh-read boundaries', async () => {
  const preview = driver([call(1, 'engagement-a'), result(2, 'only-a'),
    call(3, 'engagement-b'), result(4, 'only-b')]);
  await expectVariableRead(preview, 'engagement-a', 'only-a');
  await expectVariableRead(preview, 'engagement-b', 'only-b', 2);
});

test('a failed call does not claim a later successful engagement result', async () => {
  assert.equal(hasVariableRead([call(1, 'engagement-a'),
    { ...base, sequence: 2, type: 'error', error: { code: 'SIMULATOR_METHOD_REJECTED' } },
    call(3, 'engagement-b'), result(4, 'only-b'),
  ], 'engagement-a', 'only-b'), false);
});

test('fresh-read boundary excludes a matching result from an older call', () => {
  assert.equal(hasVariableRead([call(1, 'engagement-a'), result(3, 'only-a')],
    'engagement-a', 'only-a', 2), false);
});

test('ownership resumes only after every overlapping call settles', () => {
  assert.equal(hasVariableRead([call(1, 'engagement-a'), call(2, 'engagement-b'), result(3, 'only-b'),
    result(4, 'only-a'), call(5, 'engagement-b'), result(6, 'fresh-b')],
  'engagement-b', 'fresh-b', 4), true);
});

test('a truncated trace cannot hide an earlier overlapping call', () => {
  assert.equal(hasVariableRead([call(2, 'engagement-b'), result(3, 'only-a')],
    'engagement-b', 'only-a'), false);
});
