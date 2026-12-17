import Link from 'next/link';
import { Layers, ShieldCheck, GitBranch, Globe } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-6 py-20">
      <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1 text-xs font-medium text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 text-primary" />
        Multi-Tenant Developer Workspace
      </div>
      <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-6xl">
        Every project, stack, API &amp; deployment in one{' '}
        <span className="text-primary">DevVault</span>.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        Centralize software projects, flexible technology registries, infrastructure endpoints,
        optional GitHub App intelligence, and adapter-driven portfolio publishing.
      </p>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/login"
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
        >
          Sign in with Google
        </Link>
        <Link
          href="/dashboard"
          className="rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-semibold transition hover:bg-secondary"
        >
          Open Workspace
        </Link>
      </div>
      <div className="mt-16 grid gap-6 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <Layers className="h-5 w-5 text-primary" />
          <h2 className="mt-3 font-semibold">Flexible Tech &amp; API Registry</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Track unlimited frameworks, AI APIs, databases, and environments with strict secret
            isolation.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <GitBranch className="h-5 w-5 text-primary" />
          <h2 className="mt-3 font-semibold">Optional GitHub Intelligence</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Import authorized repositories as drafts with evidence-only stack detection and manual
            override protection.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <Globe className="h-5 w-5 text-primary" />
          <h2 className="mt-3 font-semibold">Adapter-Driven Portfolio Sync</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Publish curated project fields to your external portfolio via verified, read-only public
            APIs.
          </p>
        </div>
      </div>
    </main>
  );
}
