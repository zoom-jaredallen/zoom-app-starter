import { useState } from 'react';
import { Copy } from 'lucide-react';
import { sanitizePayload } from '../debug/trace';
import type { PreviewSnapshot, PreviewTraceEntry } from './previewClient';
import { SimulatorEventLog } from './SimulatorEventLog';

export function PreviewTimeline({ trace, snapshot, disabled, clear, announce }: {
  trace: PreviewTraceEntry[]; snapshot: PreviewSnapshot | null; disabled: boolean;
  clear: () => void; announce: (message: string) => void;
}) {
  const [feedback, setFeedback] = useState('');
  const snapshotJson = snapshot ? JSON.stringify(sanitizePayload(snapshot), null, 2) : '';
  async function copy() {
    let message: string;
    try { await navigator.clipboard.writeText(snapshotJson); message = 'Snapshot copied'; }
    catch { message = 'Snapshot copy failed'; }
    setFeedback(message);
    announce(message);
  }
  return <aside className="preview-diagnostics" aria-label="Preview diagnostics">
    <SimulatorEventLog trace={trace} clear={clear} disabled={disabled} />
    <section aria-labelledby="preview-snapshot-heading">
      <div className="preview-section-heading">
        <h2 id="preview-snapshot-heading">Sanitized snapshot</h2>
        <button aria-label="Copy sanitized snapshot" title="Copy sanitized snapshot" disabled={!snapshot}
          onClick={() => void copy()}><Copy aria-hidden="true" /></button>
      </div>
      <pre className="preview-snapshot" data-testid="zoom-preview-snapshot">{snapshotJson}</pre>
      <div role="status" aria-label="Snapshot copy" aria-live="polite">{feedback}</div>
    </section>
  </aside>;
}
