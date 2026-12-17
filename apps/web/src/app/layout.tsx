import type { Metadata } from 'next';
import './globals.css';
import { QueryProvider } from '@/components/providers/query-provider';

export const metadata: Metadata = {
  title: 'DevVault — Developer Project Management & GitHub Intelligence',
  description:
    'Multi-tenant SaaS workspace for managing projects, tech stacks, APIs, infrastructure, GitHub intelligence, and optional portfolio publishing.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
