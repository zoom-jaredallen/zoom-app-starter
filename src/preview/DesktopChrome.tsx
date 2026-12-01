import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Headset, History, Home, MessageCircle,
  MoreHorizontal, PanelsTopLeft, Phone, Search, Settings, UserRound } from 'lucide-react';
import type { PreviewSettings } from './usePreviewClient';

const railItems = [
  { label: 'Home', Icon: Home },
  { label: 'Calendar', Icon: CalendarDays },
  { label: 'Chat', Icon: MessageCircle },
  { label: 'Phone', Icon: Phone },
  { label: 'Whiteboards', Icon: PanelsTopLeft, iconOnly: true },
  { label: 'Contact Center', Icon: Headset, active: true },
  { label: 'More', Icon: MoreHorizontal },
];

export function DesktopChrome({ view, workspace, children }: {
  view: PreviewSettings['view']; workspace: ReactNode; children: ReactNode;
}) {
  return <section className="desktop-frame" data-testid="zoom-desktop-frame" data-view={view}
    aria-label="Zoom Workplace desktop">
    <header className="desktop-topbar">
      <div className="desktop-window-dots" aria-hidden="true"><i /><i /><i /></div>
      <div className="desktop-wordmark"><span>zoom</span><strong>Workplace</strong></div>
      <div className="desktop-history" aria-hidden="true"><ArrowLeft /><ArrowRight /><History /></div>
      <div className="desktop-search" aria-hidden="true"><Search /><span>Search</span></div>
      <span className="desktop-avatar" title="Synthetic agent"><UserRound aria-hidden="true" /></span>
    </header>
    <div className="desktop-body">
      <nav className="desktop-rail" aria-label="Workplace navigation">
        {railItems.map(({ label, Icon, active, iconOnly }) => <div key={label} className="desktop-rail-item"
          aria-current={active ? 'page' : undefined} title={label}
          role={iconOnly ? 'img' : undefined} aria-label={iconOnly ? label : undefined}>
          <Icon aria-hidden="true" />{iconOnly ? null : <span>{label}</span>}
        </div>)}
        <div className="desktop-rail-settings" title="Settings" aria-label="Settings">
          <Settings aria-hidden="true" />
        </div>
      </nav>
      {workspace}
      <section className="desktop-app-panel" aria-label="Zoom App panel">
        <header className="desktop-app-heading"><PanelsTopLeft aria-hidden="true" /><h2>Zoom App</h2></header>
        {children}
      </section>
    </div>
  </section>;
}
