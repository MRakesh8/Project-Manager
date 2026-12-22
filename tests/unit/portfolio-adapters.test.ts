import { describe, expect, it } from 'vitest';
import { getPortfolioAdapter, listPortfolioAdapters } from '@devvault/portfolio-adapters';

describe('Portfolio Adapter Registry & rakesh-static-portfolio adapter', () => {
  it('registers rakesh-static-portfolio and generic-json-v1 adapters', () => {
    const keys = listPortfolioAdapters().map((a) => a.key);
    expect(keys).toContain('rakesh-static-portfolio');
    expect(keys).toContain('generic-json-v1');
  });

  it('maps canonical project data to existing static portfolio selectors', () => {
    const adapter = getPortfolioAdapter('rakesh-static-portfolio');
    expect(adapter).not.toBeNull();

    const formatted = adapter!.formatResponse(
      [
        {
          id: 'p1',
          slug: 'devvault',
          name: 'DevVault',
          shortDescription: 'Multi-tenant developer hub',
          detailedDescription: 'Full details',
          category: 'SaaS',
          logoUrl: 'https://example.com/thumb.png',
          devStatus: 'completed',
          liveUrl: 'https://devvault.example.com',
          repositoryUrl: 'https://github.com/example/devvault',
          tags: ['saas'],
          technologies: [{ name: 'Next.js', category: 'Framework', version: '15' }],
          displayOrder: 1,
          updatedAt: '2026-12-22T00:00:00.000Z',
        },
      ],
      {
        publicId: 'pub123',
        siteUrl: 'https://rakesh-portfolio08.vercel.app',
        adapterKey: 'rakesh-static-portfolio',
      },
      { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    ) as {
      cards: Array<{
        title: string;
        badge: string;
        techPills: string[];
        selectors: Record<string, string>;
      }>;
    };

    expect(formatted.cards).toHaveLength(1);
    expect(formatted.cards[0]?.title).toBe('DevVault');
    expect(formatted.cards[0]?.badge).toBe('Live');
    expect(formatted.cards[0]?.techPills).toEqual(['Next.js']);
    expect(formatted.cards[0]?.selectors.grid).toBe('.projects-grid');
    expect(formatted.cards[0]?.selectors.card).toBe('.project-card');
    expect(formatted.cards[0]?.selectors.techPill).toBe('.tech-pill');
  });
});
