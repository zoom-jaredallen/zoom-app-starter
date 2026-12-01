import { useId, useState } from 'react';
import { Check } from 'lucide-react';
import type { PreviewActionContext, PreviewActionResult } from './previewActions';
import type { PreviewRequest } from './previewClient';
import { buildZccPreviewCommand, getZccActionAvailability } from './zccActions';

export function VariableEditor({ context, request }: {
  context: PreviewActionContext; request: (command: PreviewRequest) => Promise<PreviewActionResult>;
}) {
  const helpId = useId();
  const errorId = useId();
  const { snapshot } = context;
  const engagementId = snapshot?.activeEngagementId;
  const variables = engagementId ? snapshot?.engagements[engagementId]?.variables ?? [] : [];
  const [selection, setSelection] = useState({ owner: '', id: '' });
  const owner = JSON.stringify([snapshot?.scenarioId, engagementId]);
  const variableId = selection.owner === owner && variables.some((variable) => variable.id === selection.id)
    ? selection.id : variables[0]?.id ?? '';
  const variable = variables.find((entry) => entry.id === variableId);
  const [draft, setDraft] = useState({ basis: '', value: '', dirty: false, error: '' });
  const basis = JSON.stringify([owner, variableId, context.connected, context.resetIdentity]);
  const clean = { basis, value: '', dirty: false, error: '' };
  if (draft.basis !== basis) setDraft(clean);
  const current = draft.basis === basis ? draft : clean;
  const value = current.dirty ? current.value : JSON.stringify(variable?.value, null, 2) ?? '';
  const availability = engagementId ? getZccActionAvailability(context,
    { kind: 'variable', engagementId, variableId, value: null }) :
    { enabled: false, reason: 'No active engagement' } as const;
  async function apply() {
    if (!engagementId || !current.dirty || !availability.enabled) return;
    let parsed: unknown;
    try { parsed = JSON.parse(value); }
    catch { setDraft({ ...current, error: 'Enter valid JSON' }); return; }
    let command: PreviewRequest;
    try {
      command = buildZccPreviewCommand(context,
        { kind: 'variable', engagementId, variableId, value: parsed }, Date.now());
    } catch { setDraft({ ...current, error: 'Value exceeds the preview data limit (16 KiB or nesting limit)' }); return; }
    const result = await request(command);
    setDraft((latest) => latest.basis !== basis ? latest : result.ok
      ? { ...latest, dirty: false, error: '' } : { ...latest, error: result.message });
  }
  return <div className="zcc-variable-editor">
    <label className="preview-scenario">Variable
      <select value={variableId} disabled={!availability.enabled}
        title={!availability.enabled ? availability.reason : undefined}
        aria-describedby={!availability.enabled ? helpId : undefined}
        onChange={(event) => setSelection({ owner, id: event.target.value })}>
        {!variables.length ? <option value="">No variables</option> : null}
        {variables.map((entry) => <option key={entry.id} value={entry.id}>{entry.name ?? entry.id}</option>)}
      </select>
    </label>
    <label className="zcc-variable-value">Variable value
      <textarea value={value} rows={3} disabled={!availability.enabled} aria-invalid={!!current.error}
        aria-describedby={current.error ? errorId : !availability.enabled ? helpId : undefined}
        onChange={(event) => setDraft({ basis, value: event.target.value, dirty: true, error: '' })} />
    </label>
    <button aria-label="Apply variable" disabled={!availability.enabled || !current.dirty}
      title={!availability.enabled ? availability.reason : undefined} aria-describedby={!availability.enabled ? helpId : undefined}
      onClick={() => void apply()}><Check aria-hidden="true" />Apply</button>
    {!availability.enabled ? <p id={helpId} className="zcc-control-help" role="note" tabIndex={0}
      title={availability.reason}>{availability.reason}</p> : null}
    {current.error ? <p id={errorId} className="zcc-control-error" role="alert">{current.error}</p> : null}
  </div>;
}
