import { Trash2 } from 'lucide-react';
import { useId } from 'react';
import { sanitizePayload } from '../debug/trace';
import type { PreviewTraceEntry } from './previewClient';

export function SimulatorEventLog({ trace, clear, disabled, compact = false }: {
  trace: PreviewTraceEntry[]; clear: () => void; disabled: boolean; compact?: boolean;
}) {
  const headingId = useId();
  const entries = trace.slice(-200);
  return <section aria-labelledby={headingId} className={compact ? 'preview-compact-log' : undefined}>
    <div className="preview-section-heading">
      <h2 id={headingId}>SDK event log</h2>
      <span className="preview-count">{entries.length}</span>
      <button aria-label="Clear trace" title="Clear trace" disabled={disabled} onClick={clear}>
        <Trash2 aria-hidden="true" />
      </button>
    </div>
    <div className="preview-trace-scroll" data-testid={compact ? 'zoom-simulator-timeline' : 'zoom-preview-timeline'}>
      <table><thead><tr><th scope="col">Seq</th><th scope="col">Direction</th>
        <th scope="col">Operation</th><th scope="col">Type</th></tr></thead>
        <tbody>{entries.map((entry, index) => <tr key={`${entry.sequence}-${index}`}>
          <td>{entry.sequence}</td><td>{entry.type === 'call' ? 'App to SDK' : 'SDK to app'}</td>
          <td><details><summary>{entry.api}</summary>
            <pre>{JSON.stringify(sanitizePayload(entry), null, 2)}</pre></details></td>
          <td data-error={entry.type === 'error'}>{entry.type}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
