import Link from 'next/link';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Return to Zoom', robots: { index: false, follow: false } };

export default function InstallationReceipt() {
  return <main className="installation-receipt">
    <section aria-labelledby="installation-title">
      <h1 id="installation-title">Return to Zoom</h1>
      <p>Continue in your Contact Center engagement and open the app from its Apps panel.</p>
      <p>Confirm the app is available there. This page does not verify installation or authorization.</p>
      <Link href="/">Open the app in this browser</Link>
    </section>
  </main>;
}
