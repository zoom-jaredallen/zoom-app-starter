import { testScenarios } from './preview-tests/scenarios';
import { testMethods } from './preview-tests/methods';
import { testEvents } from './preview-tests/events';
import { testBehaviors } from './preview-tests/behaviors';
import { testTrace } from './preview-tests/trace';
import { testLifecycle } from './preview-tests/lifecycle';
import { testAsyncListeners } from './preview-tests/asyncListeners';

async function main() {
  testScenarios();
  await testMethods();
  await testEvents();
  await testBehaviors();
  await testTrace();
  await testLifecycle();
  await testAsyncListeners();
  console.log('Zoom preview contract tests passed.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
