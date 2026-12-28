import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('public/.well-known/sal-config.json', () => {
  it('is valid JSON containing all required discovery keys', () => {
    const configPath = resolve(process.cwd(), 'public/.well-known/sal-config.json');
    const raw = readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;

    const requiredKeys = [
      'schema_version',
      'origin',
      'site_url',
      'api_url',
      'log_url',
      'mcp_url',
      'log_vkey',
      'gateway_url',
    ];

    for (const key of requiredKeys) {
      expect(parsed).toHaveProperty(key);
    }

    expect(parsed.schema_version).toBe('1');
    expect(typeof parsed.origin).toBe('string');
    expect(String(parsed.site_url)).toMatch(/^https?:\/\//);
    expect(String(parsed.api_url)).toMatch(/^https?:\/\//);
    expect(String(parsed.log_url)).toMatch(/^https?:\/\//);
    expect(String(parsed.mcp_url)).toMatch(/^https?:\/\//);
    expect(parsed.gateway_url).toBeNull();
  });
});
