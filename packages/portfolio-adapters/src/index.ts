import { genericJsonPortfolioAdapter } from './adapters/generic-json.js';
import { rakeshStaticPortfolioAdapter } from './adapters/rakesh-static-portfolio.js';
import type { PortfolioAdapter } from './core/types.js';

const ADAPTER_REGISTRY = new Map<string, PortfolioAdapter>([
  [rakeshStaticPortfolioAdapter.key, rakeshStaticPortfolioAdapter],
  [genericJsonPortfolioAdapter.key, genericJsonPortfolioAdapter],
]);

export function getPortfolioAdapter(key: string): PortfolioAdapter | null {
  return ADAPTER_REGISTRY.get(key) ?? null;
}

export function listPortfolioAdapters() {
  return Array.from(ADAPTER_REGISTRY.values()).map((adapter) => ({
    key: adapter.key,
    name: adapter.name,
    description: adapter.description,
  }));
}

export * from './core/types.js';
export * from './adapters/rakesh-static-portfolio.js';
export * from './adapters/generic-json.js';
