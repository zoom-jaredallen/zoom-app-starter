import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useZoomApp } from '../../src/zoom/useZoomApp';
import { getRunningContextValue } from '../../src/zoom/useRunningContext';
import { getEngagementId } from '../../src/zoom/useEngagementContext';
import { normalizeEngagementVariables } from '../../src/zoom/useEngagementVariables';
import { nestedString } from '../../src/zoom/object';
import { ProductUiExample } from './ProductUiExample';

function PreviewInteractionApp({ app }: { app: ReturnType<typeof useZoomApp> }) {
  const [note, setNote] = useState('');
  const [clicks, setClicks] = useState(0);
  return <main>
    <label>App note<input value={note} onChange={(event) => setNote(event.target.value)} /></label>
    <button disabled={app.status !== 'ready'} onClick={() => void app.toggleExpanded()}>Toggle app view</button>
    <button onClick={() => setClicks((value) => value + 1)}>Fixture click count</button>
    <output aria-label="Fixture clicks">{clicks}</output>
    <output aria-label="Hook readiness">{app.status}</output>
    <output aria-label="Running context">{getRunningContextValue(app)}</output>
    <output aria-label="API authorization">{app.apiStatus ?? 'idle'}</output>
    <output aria-label="API profile">{JSON.stringify(app.apiProfile ?? null)}</output>
    <output aria-label="App view">{app.expanded ? 'expanded' : 'collapsed'}</output>
    <output aria-label="Engagement">{getEngagementId(app) ?? ''}</output>
    <output aria-label="Engagement status">{nestedString(app.engagementStatus, ['engagementStatus', 'state']) ?? ''}</output>
    <output aria-label="App variables">{JSON.stringify(normalizeEngagementVariables(app.appVariables))}</output>
    <output aria-label="Engagement variables">{JSON.stringify(normalizeEngagementVariables(app.engagementVariables))}</output>
  </main>;
}

function PreviewFixture({ variant }: { variant?: string }) {
  const app = useZoomApp();
  return variant === 'product-ui' ? <ProductUiExample zoom={app} /> : <PreviewInteractionApp app={app} />;
}

const root = document.getElementById('fixture-root')!;
createRoot(root).render(<StrictMode><PreviewFixture variant={root.dataset.variant} /></StrictMode>);
