import { useState } from 'react';
import { Headset, MessageCircle, Phone } from 'lucide-react';
import type { PreviewActionContext, PreviewActionResult } from './previewActions';
import type { PreviewRequest } from './previewClient';
import { buildZccPreviewCommand, getZccActionAvailability } from './zccActions';
import { EngagementSummary } from './EngagementSummary';

export function ContactCenterWorkspace({ context, request }: {
  context: PreviewActionContext; request: (command: PreviewRequest) => Promise<PreviewActionResult>;
}) {
  const { snapshot } = context;
  const [feedback, setFeedback] = useState<{ scenarioId?: string; message: string } | null>(null);
  async function select(engagementId: string, timestamp: number) {
    setFeedback(null);
    const action = { kind: 'selectEngagement', engagementId } as const;
    if (!getZccActionAvailability(context, action).enabled) return;
    try {
      const result = await request(buildZccPreviewCommand(context, action, timestamp));
      if (!result.ok && result.reason !== 'superseded') {
        setFeedback({ scenarioId: snapshot?.scenarioId, message: result.message });
      }
    } catch {
      setFeedback({ scenarioId: snapshot?.scenarioId, message: 'Engagement selection is unavailable' });
    }
  }

  return <section className="contact-center-workspace" data-testid="zoom-contact-center-workspace"
    aria-labelledby="contact-center-heading" aria-busy={context.busy}>
    <header className="contact-center-heading"><Headset aria-hidden="true" /><h2 id="contact-center-heading">Contact Center</h2></header>
    <div className="contact-center-content">
      <section className="engagement-list" aria-labelledby="engagement-list-heading">
        <h3 id="engagement-list-heading">Engagements</h3>
        {Object.entries(snapshot?.engagements ?? {}).map(([id, engagement]) => {
          const availability = getZccActionAvailability(context, { kind: 'selectEngagement', engagementId: id });
          const Icon = engagement.status.channel === 'messaging' ? MessageCircle : Phone;
          return <button key={id} type="button" className="engagement-row"
            aria-label={`Select engagement ${id}`} aria-pressed={snapshot?.activeEngagementId === id}
            disabled={!availability.enabled} title={availability.enabled ? `Select engagement ${id}` : availability.reason}
            onClick={(event) => void select(id, event.timeStamp)}>
            <Icon aria-hidden="true" /><span className="engagement-row-details">
              <strong>{id}</strong><span>{engagement.status.channel}, {engagement.status.state}</span>
              {engagement.context.queueName ? <span>{engagement.context.queueName}</span> : null}
            </span>
          </button>;
        })}
        {snapshot && Object.keys(snapshot.engagements).length === 0 ? <p>No engagements</p> : null}
      </section>
      <EngagementSummary snapshot={snapshot} />
    </div>
    <div className="workspace-feedback" role="status" aria-live="polite">
      {feedback?.scenarioId === snapshot?.scenarioId ? feedback?.message : null}
    </div>
  </section>;
}
