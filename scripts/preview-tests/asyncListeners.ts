import assert from 'node:assert/strict';
import { configured, tick } from './helpers';

export async function testAsyncListeners() {
  for (const change of ['reset', 'select', 'dispose'] as const) {
    let reject!: (error: Error) => void;
    const controller = await configured();
    controller.sdk.onEngagementStatusChange(() => new Promise<void>((_, fail) => { reject = fail; }));
    controller.emit('onEngagementStatusChange', { timestamp: 1,
      engagementStatus: { engagementId: 'engagement-a', state: 'wrap-up', source: '' } });
    await tick();
    assert.equal(typeof reject, 'function');
    if (change === 'reset') controller.reset();
    else if (change === 'select') controller.selectScenario('zcc-variable-change');
    else controller.dispose();
    const before = controller.snapshot().trace;
    reject(new Error('late-private-error'));
    await tick();
    assert.deepEqual(controller.snapshot().trace, before, `${change} must discard stale listener errors`);
    controller.dispose();
  }
  const live = await configured();
  live.sdk.onEngagementStatusChange(async () => { throw new Error('private-error'); });
  live.emit('onEngagementStatusChange', { timestamp: 1,
    engagementStatus: { engagementId: 'engagement-a', state: 'wrap-up', source: '' } });
  await tick();
  await tick();
  assert.ok(live.snapshot().trace.some((entry) => entry.type === 'error'));
  assert.ok(!JSON.stringify(live.snapshot().trace).includes('private-error'));
  live.dispose();
}
