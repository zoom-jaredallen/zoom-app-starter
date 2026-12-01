import { useId, useState } from 'react';
import { getPreviewEventAvailability, type PreviewActionContext, type PreviewActionResult } from './previewActions';
import type { PreviewRequest } from './previewClient';
import { buildZccPreviewCommand, getZccActionAvailability, type ZccPreviewAction } from './zccActions';
import { VariableEditor } from './VariableEditor';
import { SimulatorEventSchema } from '../zoom/simulator/eventSchemas';
import './zccControls.css';

const statuses = [
  { label: 'Active', state: 'active' }, { label: 'Disconnected', state: 'inactive' },
  { label: 'Wrap up', state: 'wrap-up' }, { label: 'End', state: 'end' },
] as const;

export function ZccEventControls({ context, request }: {
  context: PreviewActionContext; request: (command: PreviewRequest) => Promise<PreviewActionResult>;
}) {
  const helpId = useId();
  const selectionHelpId = useId();
  const authHelpId = useId();
  const { snapshot } = context;
  const id = snapshot?.activeEngagementId;
  const engagement = id ? snapshot?.engagements[id] : undefined;
  const availability = id ? getZccActionAvailability(context, { kind: 'status', engagementId: id, state: 'active' }) :
    { enabled: false, reason: 'No active engagement' } as const;
  const [error, setError] = useState<{ scenarioId?: string; message: string } | null>(null);
  async function send(command: PreviewRequest) {
    setError(null);
    const result = await request(command);
    if (!result.ok && result.reason !== 'superseded') setError({ scenarioId: snapshot?.scenarioId, message: result.message });
  }
  async function apply(action: ZccPreviewAction, timestamp: number) {
    if (!getZccActionAvailability(context, action).enabled) return;
    try {
      await send(buildZccPreviewCommand(context, action, timestamp));
    } catch { setError({ scenarioId: snapshot?.scenarioId, message: 'Contact Center action is unavailable' }); }
  }
  const authAvailability = getPreviewEventAvailability(context, 'onAuthorized');
  async function authorize(result: boolean, timestamp: number) {
    if (!getPreviewEventAvailability(context, 'onAuthorized').enabled) return;
    const event = SimulatorEventSchema.parse({ event: 'onAuthorized', payload: {
      code: result ? 'synthetic-preview-code-1' : '', redirectUri: 'https://preview.example.invalid/oauth',
      result, timestamp,
    } });
    await send({ type: 'event.emit', payload: event });
  }
  const choices = Object.entries(snapshot?.engagements ?? {});
  const selectionAvailability = choices.map(([engagementId]) =>
    getZccActionAvailability(context, { kind: 'selectEngagement', engagementId }))
    .find((choice) => choice.enabled) ?? (choices[0] ? getZccActionAvailability(context,
      { kind: 'selectEngagement', engagementId: choices[0][0] }) : { enabled: false, reason: 'No active engagement' } as const);
  return <section className="zcc-event-controls" aria-label="Contact Center events">
    <h3>Contact Center events</h3>
    <label className="preview-scenario">Active engagement
      <select value={id ?? ''} disabled={!selectionAvailability.enabled}
        title={!selectionAvailability.enabled ? selectionAvailability.reason : undefined}
        aria-describedby={!selectionAvailability.enabled ? selectionHelpId : undefined}
        onChange={(event) => void apply({ kind: 'selectEngagement', engagementId: event.target.value }, event.timeStamp)}>
        <option value="" disabled>No active engagement</option>
        {choices.map(([engagementId, entry]) => {
          const available = getZccActionAvailability(context, { kind: 'selectEngagement', engagementId });
          return <option key={engagementId} value={engagementId} disabled={!available.enabled}>
            {engagementId}{entry.status.state === 'end' ? ' (ended)' : ''}
          </option>;
        })}
      </select>
    </label>
    {!selectionAvailability.enabled ? <p id={selectionHelpId} className="zcc-control-help" role="note" tabIndex={0}
      title={selectionAvailability.reason}>{selectionAvailability.reason}</p> : null}
    <div className="zcc-status-actions" role="group" aria-label="Engagement status" aria-describedby={!availability.enabled ? helpId : undefined}>
      {statuses.map(({ label, state }) => <button key={state} disabled={!availability.enabled}
        title={!availability.enabled ? availability.reason : undefined} aria-pressed={engagement?.status.state === state}
        aria-describedby={!availability.enabled ? helpId : undefined}
        onClick={(event) => { if (id) void apply({ kind: 'status', engagementId: id, state }, event.timeStamp); }}>{label}</button>)}
    </div>
    {!availability.enabled ? <p id={helpId} className="zcc-control-help" role="note" tabIndex={0}
      title={availability.reason}>{availability.reason}</p> : null}
    <VariableEditor context={context} request={request} />
    <div className="zcc-auth-actions" role="group" aria-label="Synthetic authorization"
      aria-describedby={!authAvailability.enabled ? authHelpId : undefined}>
      {[true, false].map((result) => <button key={String(result)} disabled={!authAvailability.enabled}
        title={!authAvailability.enabled ? authAvailability.reason : undefined}
        aria-describedby={!authAvailability.enabled ? authHelpId : undefined}
        onClick={(event) => void authorize(result, event.timeStamp)}>Synthetic auth {result ? 'success' : 'failure'}</button>)}
    </div>
    {!authAvailability.enabled ? <p id={authHelpId} className="zcc-control-help" role="note" tabIndex={0}
      title={authAvailability.reason}>{authAvailability.reason}</p> : null}
    {error?.scenarioId === snapshot?.scenarioId && error ? <p role="alert" className="zcc-control-error">{error.message}</p> : null}
  </section>;
}
