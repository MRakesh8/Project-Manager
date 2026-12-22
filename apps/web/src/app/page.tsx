import {
  ArrowRight,
  CheckCircle2,
  Database,
  GitBranch,
  Globe,
  Layers,
  Lock,
  Server,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';

const FEATURES = [
  {
    icon: Layers,
    title: 'Flexible Tech & API Registry',
    description:
      'Add unlimited frameworks, ORMs, AI APIs, payment gateways, and custom categories with docs links and encrypted secret isolation.',
  },
  {
    icon: Server,
    title: 'Multi-Environment Infrastructure',
    description:
      'Track optional frontend, backend, database, storage, CDN, and CI/CD records across production, staging, and dev.',
  },
  {
    icon: GitBranch,
    title: 'Optional GitHub App Intelligence',
    description:
      'Discover authorized repositories, detect technologies from manifests without executing code, import drafts, and protect manual edits.',
  },
  {
    icon: Globe,
    title: 'Adapter-Driven Portfolio Sync',
    description:
      'Publish approved project fields to external portfolios through domain-verified, read-only public APIs without changing your design.',
  },
  {
    icon: Database,
    title: 'PostgreSQL Row-Level Security',
    description:
      'Every workspace is tenant-isolated at both the service layer and PostgreSQL RLS level so private projects remain strictly yours.',
  },
  {
    icon: Lock,
    title: 'Zero Secret Exposure',
    description:
      'Integration secrets are AES-256-GCM encrypted at rest and never returned in project detail APIs or public portfolio feeds.',
  },
];

const FAQS = [
  {
    q: 'Do I have to connect GitHub or a portfolio to use DevVault?',
    a: 'No. DevVault works completely standalone as a multi-tenant developer project, tech stack, API, and infrastructure manager.',
  },
  {
    q: 'Will GitHub sync overwrite my manually edited project descriptions?',
    a: 'Never. DevVault tracks manual field overrides and preserves user edits while keeping repository sync metadata up to date.',
  },
  {
    q: 'Does DevVault redesign or replace my existing portfolio website?',
    a: 'No. Portfolio adapters map DevVault project fields to your existing site layout via a read-only JSON endpoint.',
  },
  {
    q: 'How is multi-user data isolation enforced?',
    a: 'Authentication uses backend-verified Google OIDC tokens, HTTP-only session cookies, workspace membership checks, and PostgreSQL Row-Level Security.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
              DV
            </span>
            <span className="text-lg font-semibold tracking-tight">DevVault</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-foreground">
              How it works
            </a>
            <a href="#security" className="hover:text-foreground">
              Security
            </a>
            <a href="#pricing" className="hover:text-foreground">
              Plans
            </a>
            <a href="#faq" className="hover:text-foreground">
              FAQ
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-medium text-primary hover:bg-primary-soft/60"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-95"
            >
              Open Workspace
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 lg:pt-24">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          Multi-Tenant SaaS · PostgreSQL RLS · Google OIDC
        </div>
        <h1 className="mt-6 max-w-4xl text-4xl font-semibold tracking-tight sm:text-6xl">
          One clean workspace for every{' '}
          <span className="text-primary">software project</span> you build.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Organize project lifecycles, flexible technology &amp; API registries, multi-environment
          infrastructure, optional GitHub App intelligence, and adapter-driven portfolio publishing.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-google transition hover:opacity-95"
          >
            Continue with Google
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/dashboard"
            className="rounded-full border border-border bg-card px-6 py-3 text-sm font-medium transition hover:bg-muted"
          >
            Explore Dashboard
          </Link>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-border bg-card py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">
            Built for real engineering workflows
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Keep planning, development status, publication visibility, and private operational notes
            clearly separated.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-border bg-background p-6 transition hover:shadow-google"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-medium">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {f.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">How DevVault works</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              {
                step: '1',
                title: 'Create or Import Projects',
                body: 'Start manually in seconds or optionally connect the least-privilege GitHub App to import selected repositories as Drafts.',
              },
              {
                step: '2',
                title: 'Document Stack, APIs & Infra',
                body: 'Attach unlimited technologies, external APIs, environments, deployment URLs, and private architecture notes.',
              },
              {
                step: '3',
                title: 'Optionally Publish to Portfolio',
                body: 'Verify domain ownership and publish curated public fields through an adapter matching your existing portfolio.',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-border bg-card p-6 shadow-google">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {item.step}
                </span>
                <h3 className="mt-4 text-base font-medium">{item.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security & Pricing-ready */}
      <section id="security" className="border-t border-border bg-card py-16">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-medium tracking-tight">Security by architecture</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Every API route and database transaction enforces strict tenant isolation.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              {[
                'Backend-verified Google OIDC tokens keyed on immutable sub claims',
                'HTTP-only SameSite cookies + double-submit CSRF validation',
                'PostgreSQL Row-Level Security (RLS) across all 21 tenant tables',
                'SSRF protection blocking loopback, RFC1918, and cloud metadata IPs',
                'HMAC-SHA256 webhook verification with idempotent delivery tracking',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div id="pricing" className="rounded-2xl border border-border bg-background p-6">
            <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-soft-foreground">
              Plans Ready
            </span>
            <h3 className="mt-4 text-xl font-medium">Personal Workspace</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Full core project registry, flexible integrations, infrastructure tracking, optional
              GitHub App sync, and portfolio adapter feed.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
            >
              Get started free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <h2 className="text-2xl font-medium tracking-tight">Frequently asked questions</h2>
          <div className="mt-8 space-y-4">
            {FAQS.map((item) => (
              <div key={item.q} className="rounded-2xl border border-border bg-card p-5">
                <h3 className="text-sm font-medium">{item.q}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-card py-8 text-center text-xs text-muted-foreground">
        DevVault — Multi-User Developer Project Management &amp; GitHub Intelligence SaaS
      </footer>
    </div>
  );
}
