import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton } from '../../src/ui/Button';
import { EmptyState, StatusBadge } from '../../src/ui/Feedback';
import { TextArea, TextField } from '../../src/ui/TextField';
import { useEngagementContext } from '../../src/zoom/useEngagementContext';
import type { ZoomAppState } from '../../src/zoom/state';

export function ProductUiExample({ zoom }: { zoom: ZoomAppState }) {
  const { engagementId } = useEngagementContext(zoom);

  return <main className="zoom-surface-shell" data-expanded={zoom.expanded}>
    <section className="zoom-surface-content case-note">
      <h1>Case notes</h1>
      {engagementId ? <CaseNote key={engagementId} /> : <EmptyState
        title={zoom.status === 'booting' ? 'Connecting to Zoom' : 'No engagement available'}
      />}
    </section>
  </main>;
}

function CaseNote() {
  const [subject, setSubject] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  const canSave = Boolean(note.trim());

  return <div className="case-note-form">
    <div className="case-note-subject"><TextField label="Subject" value={subject} onChange={(event) => {
      setSubject(event.currentTarget.value); setSaved(false);
    }} /></div>
    <TextArea label="Case note" hint="Notes stay in this preview." value={note} onChange={(event) => {
      setNote(event.currentTarget.value); setSaved(false);
    }} />
    <div className="case-note-actions">
      <Button variant="primary" disabled={!canSave} onClick={() => setSaved(true)}>Save note</Button>
      <IconButton label="Clear note" icon={<RotateCcw />} onClick={() => { setNote(''); setSaved(false); }} />
      <span role="status"><StatusBadge tone={saved ? 'success' : 'neutral'}>
        {saved ? 'Note saved' : 'Draft'}
      </StatusBadge></span>
    </div>
  </div>;
}
