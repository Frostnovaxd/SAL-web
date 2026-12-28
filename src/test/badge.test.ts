import { describe, expect, it } from 'vitest';
import { buildBadgeEmbeds } from '../utils/badge';

describe('buildBadgeEmbeds', () => {
  it('generates Markdown and HTML badge embed snippets using siteUrl and apiUrl', () => {
    const embeds = buildBadgeEmbeds(42, {
      siteUrl: 'https://sal.arflabs.dev',
      apiUrl: 'https://sal-api.arflabs.dev',
    });

    expect(embeds.badgeUrl).toBe('https://sal-api.arflabs.dev/v1/badge/42.svg');
    expect(embeds.entryUrl).toBe('https://sal.arflabs.dev/entry/42');
    expect(embeds.markdown).toBe(
      '[![SAL Status](https://sal-api.arflabs.dev/v1/badge/42.svg)](https://sal.arflabs.dev/entry/42)',
    );
    expect(embeds.html).toBe(
      '<a href="https://sal.arflabs.dev/entry/42"><img src="https://sal-api.arflabs.dev/v1/badge/42.svg" alt="SAL Status" /></a>',
    );
  });

  it('normalizes trailing slashes for custom self-hosted domains', () => {
    const embeds = buildBadgeEmbeds(7, {
      siteUrl: 'https://explorer.example.org/',
      apiUrl: 'https://api.example.org///',
    });

    expect(embeds.markdown).toBe(
      '[![SAL Status](https://api.example.org/v1/badge/7.svg)](https://explorer.example.org/entry/7)',
    );
    expect(embeds.html).toBe(
      '<a href="https://explorer.example.org/entry/7"><img src="https://api.example.org/v1/badge/7.svg" alt="SAL Status" /></a>',
    );
  });
});
