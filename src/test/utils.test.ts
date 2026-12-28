import { describe, expect, it } from 'vitest';
import { SAMPLE_DRAFT_MANIFEST, validateDraftManifest } from '../utils/manifestValidator';
import { formatTileIndexPath, getDataTileUrl } from '../utils/tlog';

describe('C2SP tlog tile path helpers', () => {
  it('encodes tile indices using 3-digit base-1000 groups', () => {
    expect(formatTileIndexPath(0)).toBe('000');
    expect(formatTileIndexPath(42)).toBe('042');
    expect(formatTileIndexPath(1234)).toBe('x001/234');
  });

  it('computes the raw data tile URL for a leaf index', () => {
    expect(getDataTileUrl('https://sal-log.arflabs.dev', 0)).toBe(
      'https://sal-log.arflabs.dev/tile/data/000',
    );
    expect(getDataTileUrl('https://sal-log.arflabs.dev/', 256)).toBe(
      'https://sal-log.arflabs.dev/tile/data/001',
    );
  });
});

describe('validateDraftManifest', () => {
  it('accepts a valid v0.1 manifest and returns a sal submit CLI command', () => {
    const result = validateDraftManifest(SAMPLE_DRAFT_MANIFEST, 'https://sal-log.arflabs.dev');
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
    expect(result.cliCommand).toBe(
      'sal submit --manifest ./sal-manifest.json --log-url https://sal-log.arflabs.dev',
    );
  });

  it('reports missing required fields and invalid URLs', () => {
    const result = validateDraftManifest(
      JSON.stringify({ schema_version: '0.2', homepage_url: 'not-a-url' }),
      'https://sal-log.arflabs.dev',
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.field === 'schema_version')).toBe(true);
    expect(result.issues.some((i) => i.field === 'project_name')).toBe(true);
    expect(result.issues.some((i) => i.field === 'homepage_url')).toBe(true);
  });
});
