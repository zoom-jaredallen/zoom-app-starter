import type { ReactNode } from 'react';

export function StatusBadge({ tone = 'neutral', children }: {
  tone?: 'neutral' | 'success' | 'warning' | 'danger'; children: ReactNode;
}) {
  return <span className="zoom-status-badge" data-tone={tone}>{children}</span>;
}

export function EmptyState({ title, description, action }: {
  title: string; description?: string; action?: ReactNode;
}) {
  return <div className="zoom-empty-state">
    <p><strong>{title}</strong></p>
    {description ? <p>{description}</p> : null}
    {action ? <div>{action}</div> : null}
  </div>;
}
