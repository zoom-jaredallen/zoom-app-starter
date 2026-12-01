import { BUILT_IN_ZOOM_SCENARIOS } from '../src/zoom/simulator/scenarios';
import { launchPreview } from './previewLauncher/launch';
import { parseOptions } from './previewLauncher/options';

async function main() {
  const options = parseOptions(process.argv.slice(2), Object.keys(BUILT_IN_ZOOM_SCENARIOS));
  process.exitCode = await launchPreview(options);
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
