import type { Metadata, Viewport } from 'next';
import '../src/ui/tokens.css';
import './globals.css';
import '../src/ui/controls.css';

export const metadata: Metadata = {
  title: 'Zoom Surface App',
  description: 'Next.js starter for Zoom Desktop embedded surface apps.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
