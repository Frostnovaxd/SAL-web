import { describe, expect, it } from 'vitest';
import { normalizeEntryDetail, normalizeEntrySummary } from '../api/salClient';
import { buildFolksonomyIndex } from '../utils/folksonomy';

describe('SAL-api payload normalization', () => {
  it('extracts nested project.name, claims.problem_statement, and verified_urls from /v1/entries', () => {
    const summary = normalizeEntrySummary({
      leaf_index: 1,
      node_type: 'Root',
      relationship: 'ROOT',
      parent_leaf_index: null,
      children_count: 0,
      domain_profile: 'general_software',
      project: {
        name: 'Git',
        license: 'GPL-2.0-only',
        version: '2005-04-07',
      },
      claims: {
        problem_statement: 'Distributed version control problem statement.',
      },
      verified_urls: [
        { url: 'https://git-scm.com', is_verified: false },
      ],
    });

    expect(summary.leaf_index).toBe(1);
    expect(summary.project_name).toBe('Git');
    expect(summary.license).toBe('GPL-2.0-only');
    expect(summary.problem_statement).toBe('Distributed version control problem statement.');
    expect(summary.verified).toBe(false);
  });

  it('extracts nested manifest fields and candidate_tags from /v1/entry/:leafIndex', () => {
    const detail = normalizeEntryDetail({
      leaf_index: 0,
      node_type: 'Root',
      domain_profile: 'general_software',
      ingested_at: '2026-12-28T11:20:40+00:00',
      manifest: {
        project: {
          name: 'SAL (Software Authenticity Ledger)',
          license: 'AGPL-3.0-or-later',
          version: '0.1.0',
          homepage_url: 'https://github.com/Frostnovaxd/SAL-spec',
        },
        claims: {
          target_user: 'Software creators',
          problem_statement: 'Attribution breaks down.',
          functional_claims: ['Claim 1', 'Claim 2', 'Claim 3'],
        },
        signer: {
          public_key: 'ed25519:abc123',
        },
        taxonomy: {
          domain: 'security_crypto',
          cpc_code: 'G06F21/00',
          tags: ['transparency-log', 'custom-unapproved-tag'],
          candidate_tags: ['software-lineage'],
        },
        technical: {
          languages: ['Go', 'TypeScript'],
          platforms: ['linux'],
          interfaces: ['cli', 'mcp'],
          artifact_proof: { type: 'git_commit', hash: '8437a7a2b6b47ea74fcf8ec53502ae3ec294db91' },
        },
        domain_profile: {
          profile_type: 'general_software',
          extensibility: ['mcp-server'],
        },
      },
      verdict: {
        relationship: 'ROOT',
        confidence: 1,
        rubric_version: 'rubric-v0.1',
        rationale: 'First entry.',
      },
    });

    expect(detail.project_name).toBe('SAL (Software Authenticity Ledger)');
    expect(detail.taxonomy_domain).toBe('security_crypto');
    expect(detail.cpc_codes).toEqual(['G06F21/00']);
    expect(detail.tags).toEqual(['transparency-log', 'custom-unapproved-tag']);
    expect(detail.candidate_tags).toEqual(['software-lineage']);
    expect(detail.technical.languages).toEqual(['Go', 'TypeScript']);

    const folksonomy = buildFolksonomyIndex([detail]);
    const approved = folksonomy.items.find((i) => i.tag === 'transparency-log');
    const unapproved = folksonomy.items.find((i) => i.tag === 'custom-unapproved-tag');
    const candidate = folksonomy.items.find((i) => i.tag === 'software-lineage');
    const lang = folksonomy.items.find(
      (i) => i.tag === 'Go' && i.section === 'technical.languages',
    );

    expect(approved?.status).toBe('approved');
    expect(approved?.count).toBe(1);
    expect(unapproved?.status).toBe('unapproved');
    expect(candidate?.status).toBe('candidate');
    expect(lang?.status).toBe('emerging_meta');
  });
});
