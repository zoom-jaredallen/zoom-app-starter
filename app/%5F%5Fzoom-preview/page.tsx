import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getServerPreviewConfig } from '@/src/zoom/serverConfig';
import { PreviewShell } from '@/src/preview/PreviewShell';
import { BUILT_IN_ZOOM_SCENARIOS } from '@/src/zoom/simulator/scenarios';

export default async function ZoomPreviewPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  if (!getServerPreviewConfig().enabled) notFound();

  const params = await searchParams;
  const scenarioId = typeof params.scenario === 'string' &&
    Object.hasOwn(BUILT_IN_ZOOM_SCENARIOS, params.scenario) ? params.scenario : 'zcc-inbound-voice-active';
  return <PreviewShell initialScenarioId={scenarioId}
    initialView={params.view === 'collapsed' ? 'collapsed' : 'expanded'}
    initialTheme={params.theme === 'light' || params.theme === 'dark' ? params.theme : 'system'} />;
}
