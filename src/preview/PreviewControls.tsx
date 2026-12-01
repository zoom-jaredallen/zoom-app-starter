import { Maximize2, Minimize2, Monitor, Moon, Play, RotateCcw, RotateCw, Sun } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BUILT_IN_ZOOM_SCENARIOS } from '../zoom/simulator/scenarios';
import { RunningContextSchema } from '../zoom/simulator/dataSchemas';
import { SimulatorEventSchema } from '../zoom/simulator/eventSchemas';
import { getPreviewEventAvailability, type PreviewActionContext } from './previewActions';
import type { PreviewShellState } from './previewShellSession';
import type { PreviewActionResult, PreviewSettings } from './usePreviewClient';
import type { PreviewRequest } from './previewClient';

const scenarios = Object.values(BUILT_IN_ZOOM_SCENARIOS);
function IconControl({ label, disabled, onClick, children }: {
  label: string; disabled?: boolean; onClick: () => void; children: ReactNode;
}) {
  return <span className="preview-icon-control">
    <button aria-label={label} disabled={disabled} onClick={onClick}>{children}</button>
    <span className="preview-tooltip" role="tooltip">{label}</span>
  </span>;
}

export function PreviewControls({ settings, context, lastAction, request, reload }: {
  settings: PreviewSettings; context: PreviewActionContext; lastAction: PreviewShellState['lastAction'];
  request: (command: PreviewRequest) => Promise<PreviewActionResult>; reload: () => void;
}) {
  const disabled = !context.connected || context.busy;
  const advance = BUILT_IN_ZOOM_SCENARIOS[settings.scenarioId]?.transitions.length > 0;
  const current = context.snapshot?.runningContext ?? 'inContactCenter';
  const [draft, setDraft] = useState({ basis: '', value: current });
  const [dismissedAction, setDismissedAction] = useState<PreviewShellState['lastAction']>();
  const basis = `${settings.scenarioId}:${current}:${context.connected}:${context.resetIdentity}`;
  if (draft.basis !== basis) setDraft({ basis, value: current });
  const value = draft.basis === basis ? draft.value : current;
  const feedback = context.connected && lastAction !== dismissedAction &&
    lastAction?.event === 'onRunningContextChange' && lastAction.runningContext === value
    ? `${lastAction.runningContext}: ${lastAction.phase}${lastAction.message ? ` (${lastAction.message})` : ''}` : '';
  const availability = getPreviewEventAvailability(context, 'onRunningContextChange');
  async function applyContext() {
    if (!getPreviewEventAvailability(context, 'onRunningContextChange').enabled || value === current) return;
    const event = SimulatorEventSchema.parse({ event: 'onRunningContextChange',
      payload: { runningContext: value, timestamp: Date.now() } });
    await request({ type: 'event.emit', payload: event });
  }
  return <section className="preview-controls" aria-label="Preview controls">
    <label className="preview-scenario">Scenario
      <select value={settings.scenarioId} disabled={disabled}
        onChange={(event) => void request({ type: 'scenario.select', payload: { scenarioId: event.target.value } })}>
        {scenarios.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
      </select>
    </label>
    <div className="preview-segments" role="group" aria-label="View">
      <button aria-pressed={settings.view === 'collapsed'} disabled={disabled}
        onClick={() => void request({ type: 'viewport.set', payload: { view: 'collapsed' } })}>
        <Minimize2 aria-hidden="true" />Collapsed
      </button>
      <button aria-pressed={settings.view === 'expanded'} disabled={disabled}
        onClick={() => void request({ type: 'viewport.set', payload: { view: 'expanded' } })}>
        <Maximize2 aria-hidden="true" />Expanded
      </button>
    </div>
    <div className="preview-segments" role="group" aria-label="Theme">
      {([{ theme: 'light', label: 'Light', Icon: Sun }, { theme: 'dark', label: 'Dark', Icon: Moon },
        { theme: 'system', label: 'System', Icon: Monitor }] as const).map(({ theme, label, Icon }) =>
        <button key={theme} aria-pressed={settings.theme === theme} disabled={disabled}
          onClick={() => void request({ type: 'theme.set', payload: { theme } })}>
          <Icon aria-hidden="true" />{label}
        </button>)}
    </div>
    <div className="preview-running-context">
      <label className="preview-scenario">Draft running context
        <select aria-label="Running context" value={value} disabled={disabled} onChange={(event) => {
          setDraft({ basis, value: RunningContextSchema.parse(event.target.value) });
          setDismissedAction(lastAction);
        }}>
          {RunningContextSchema.options.map((context) => <option key={context} value={context}>{context}</option>)}
        </select>
      </label>
      <button disabled={!availability.enabled || value === current}
        title={!availability.enabled ? availability.reason : undefined} onClick={() => void applyContext()}>Apply</button>
    </div>
    <div className="preview-context-state">Current running context
      <output aria-label="Current running context">{context.connected && context.snapshot ? current : 'Unavailable'}</output>
    </div>
    <div role="status" aria-label="Running context action" className="preview-context-state">{feedback}</div>
    <div className="preview-actions">
      <IconControl label="Advance scenario" disabled={disabled || !advance}
        onClick={() => void request({ type: 'scenario.advance', payload: {} })}><Play aria-hidden="true" /></IconControl>
      <IconControl label="Reset scenario" disabled={disabled}
        onClick={() => void request({ type: 'scenario.reset', payload: {} })}><RotateCcw aria-hidden="true" /></IconControl>
      <IconControl label="Reload app" onClick={reload}><RotateCw aria-hidden="true" /></IconControl>
    </div>
  </section>;
}
