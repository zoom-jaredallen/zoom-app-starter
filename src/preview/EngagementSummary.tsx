import { Headset } from 'lucide-react';
import type { PreviewSnapshot } from './previewClient';

export function EngagementSummary({ snapshot }: { snapshot: PreviewSnapshot | null }) {
  const id = snapshot?.activeEngagementId;
  const engagement = id && snapshot && Object.hasOwn(snapshot.engagements, id) ? snapshot.engagements[id] : null;
  const active = engagement?.status.state !== 'end' ? engagement : null;
  const consumers = active?.status.consumers.flatMap((consumer) =>
    [consumer.consumerDisplayName, consumer.consumerEmail, consumer.consumerNumber, consumer.consumerId]
      .filter((value): value is string => Boolean(value))) ?? [];
  const fields = active ? [
    ['Engagement', id], ['Channel', active.status.channel], ['Status', active.status.state],
    ['Queue', active.context.queueName], ['Queue ID', active.context.queueId],
    ['Agent', active.status.assignedAgentName], ['Agent ID', active.status.assignedAgentId],
  ].filter(([, value]) => Boolean(value)) : [];

  return <section className="engagement-summary" data-testid="zoom-active-engagement"
    aria-labelledby="active-engagement-heading">
    <h3 id="active-engagement-heading"><Headset aria-hidden="true" />Active engagement</h3>
    {active ? <dl>
      {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      {consumers.length > 0 ? <div><dt>Consumer</dt><dd>
        {consumers.map((value, index) => <span className="engagement-consumer-field" key={index}>{value}</span>)}
      </dd></div> : null}
    </dl> : <p className="engagement-empty">No active engagement</p>}
  </section>;
}
