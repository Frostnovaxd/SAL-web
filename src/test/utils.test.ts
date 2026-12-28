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
  it('accepts a valid SAL v0.1.2 manifest and returns a sal submit CLI command', () => {
    const result = validateDraftManifest(SAMPLE_DRAFT_MANIFEST, 'https://sal-log.arflabs.dev');
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
    expect(result.cliCommand).toBe(
      'sal submit --manifest ./sal-manifest.json --log-url https://sal-log.arflabs.dev',
    );
  });

  it('accepts a valid game domain_profile including v0.1.2 local_pvp multiplayer_mode', () => {
    const base = JSON.parse(SAMPLE_DRAFT_MANIFEST) as Record<string, unknown>;
    base.taxonomy = { domain: 'game', tags: ['roguelike', 'local-multiplayer'] };
    base.domain_profile = {
      profile_type: 'game',
      genre: ['roguelike', 'arena-brawler'],
      dimension_perspective: '2d_top_down',
      art_style: '16-bit pixel art',
      core_loop: 'Draft abilities between rounds and battle locally in destructible arenas.',
      monetization: 'premium_paid',
      multiplayer_mode: 'local_pvp',
      engine: 'Godot 4',
    };
    const result = validateDraftManifest(JSON.stringify(base), 'https://sal-log.arflabs.dev');
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('reports missing required layers, invalid spec_version, and invalid URLs', () => {
    const result = validateDraftManifest(
      JSON.stringify({
        spec_version: '0.9',
        event_type: 'UNKNOWN',
        project: { name: 'demo', license: 'MIT', homepage_url: 'not-a-url' },
      }),
      'https://sal-log.arflabs.dev',
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.field === 'spec_version')).toBe(true);
    expect(result.issues.some((i) => i.field === 'event_type')).toBe(true);
    expect(result.issues.some((i) => i.field === 'project.homepage_url')).toBe(true);
    expect(result.issues.some((i) => i.field === 'claims')).toBe(true);
  });
});
