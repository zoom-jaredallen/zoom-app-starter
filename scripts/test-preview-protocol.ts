import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

async function main() {
  assert.ok(existsSync('src/preview/protocol.ts'), 'Task 4 protocol schemas must exist');
  const { testSchemas } = await import('./preview-protocol-tests/schemas');
  testSchemas();
  assert.ok(existsSync('src/preview/bridge.ts'), 'Task 4 preview bridge must exist');
  const { testBridge } = await import('./preview-protocol-tests/bridge');
  await testBridge();
  const { testEdgeCases } = await import('./preview-protocol-tests/edgeCases');
  await testEdgeCases();
  const { testSimulatorBridge } = await import('./preview-protocol-tests/simulator');
  await testSimulatorBridge();
  const { testPayloadDepth } = await import('./preview-protocol-tests/depth');
  await testPayloadDepth();
  console.log('Zoom preview protocol tests passed.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
