import manifestSchema from '../../schemas/manifest-v0.1.schema.json';

export interface ManifestValidationIssue {
  field: string;
  message: string;
}

export interface ManifestValidationResult {
  valid: boolean;
  issues: ManifestValidationIssue[];
  parsed?: Record<string, unknown>;
  cliCommand?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function checkAllowedKeys(
  obj: Record<string, unknown>,
  allowedKeys: string[],
  prefix: string,
  issues: ManifestValidationIssue[],
) {
  const allowed = new Set(allowedKeys);
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      issues.push({
        field: prefix ? `${prefix}.${key}` : key,
        message: `Unexpected property "${key}" (additionalProperties is false).`,
      });
    }
  }
}

function checkStringArray(
  value: unknown,
  field: string,
  opts: { minItems?: number; maxItems?: number; minLength?: number; maxLength?: number; pattern?: RegExp },
  issues: ManifestValidationIssue[],
) {
  if (!Array.isArray(value)) {
    issues.push({ field, message: `${field} must be an array of strings.` });
    return;
  }
  if (opts.minItems !== undefined && value.length < opts.minItems) {
    issues.push({ field, message: `${field} must contain at least ${opts.minItems} item(s).` });
  }
  if (opts.maxItems !== undefined && value.length > opts.maxItems) {
    issues.push({ field, message: `${field} must contain at most ${opts.maxItems} item(s).` });
  }
  const seen = new Set<string>();
  value.forEach((item, idx) => {
    const itemField = `${field}[${idx}]`;
    if (typeof item !== 'string') {
      issues.push({ field: itemField, message: 'Must be a string.' });
      return;
    }
    if (opts.minLength !== undefined && item.length < opts.minLength) {
      issues.push({
        field: itemField,
        message: `Must be at least ${opts.minLength} characters.`,
      });
    }
    if (opts.maxLength !== undefined && item.length > opts.maxLength) {
      issues.push({
        field: itemField,
        message: `Must be at most ${opts.maxLength} characters.`,
      });
    }
    if (opts.pattern && !opts.pattern.test(item)) {
      issues.push({
        field: itemField,
        message: `Does not match required pattern ${opts.pattern.source}.`,
      });
    }
    if (seen.has(item)) {
      issues.push({ field: itemField, message: `Duplicate value "${item}".` });
    }
    seen.add(item);
  });
}

export function validateDraftManifest(
  rawJson: string,
  logUrl: string,
): ManifestValidationResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return {
      valid: false,
      issues: [{ field: '$', message: 'Paste a draft SAL manifest JSON object to validate.' }],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      valid: false,
      issues: [
        {
          field: '$',
          message: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse error'}`,
        },
      ],
    };
  }

  if (!isObject(parsed)) {
    return {
      valid: false,
      issues: [{ field: '$', message: 'Manifest root must be a JSON object.' }],
    };
  }

  const issues: ManifestValidationIssue[] = [];
  const props = manifestSchema.properties;

  // Top-level required and allowed properties
  for (const key of manifestSchema.required) {
    if (parsed[key] === undefined || parsed[key] === null) {
      issues.push({ field: key, message: `Missing required top-level field "${key}".` });
    }
  }
  checkAllowedKeys(parsed, Object.keys(props), '', issues);

  // spec_version
  if (
    parsed.spec_version !== undefined &&
    !props.spec_version.enum.includes(String(parsed.spec_version))
  ) {
    issues.push({
      field: 'spec_version',
      message: `Expected one of: ${props.spec_version.enum.join(', ')}.`,
    });
  }

  // event_type
  if (parsed.event_type !== undefined && parsed.event_type !== props.event_type.const) {
    issues.push({
      field: 'event_type',
      message: `Expected event_type "${props.event_type.const}".`,
    });
  }

  // project
  if (parsed.project !== undefined) {
    if (!isObject(parsed.project)) {
      issues.push({ field: 'project', message: 'project must be an object.' });
    } else {
      const p = parsed.project;
      checkAllowedKeys(p, Object.keys(props.project.properties), 'project', issues);
      for (const req of props.project.required) {
        if (typeof p[req] !== 'string' || p[req].trim().length === 0) {
          issues.push({ field: `project.${req}`, message: `Missing required string "project.${req}".` });
        }
      }
      for (const urlKey of ['url', 'homepage_url', 'repository_url'] as const) {
        if (p[urlKey] !== undefined && !isValidHttpUrl(p[urlKey])) {
          issues.push({ field: `project.${urlKey}`, message: `project.${urlKey} must be a valid http(s) URI.` });
        }
      }
      if (p.canonical_urls !== undefined) {
        if (!Array.isArray(p.canonical_urls) || p.canonical_urls.length < 1 || p.canonical_urls.length > 20) {
          issues.push({
            field: 'project.canonical_urls',
            message: 'project.canonical_urls must be an array of 1 to 20 URIs.',
          });
        } else {
          p.canonical_urls.forEach((u, idx) => {
            if (!isValidHttpUrl(u)) {
              issues.push({
                field: `project.canonical_urls[${idx}]`,
                message: 'Each canonical URL must be a valid http(s) URI.',
              });
            }
          });
        }
      }
    }
  }

  // signer
  if (parsed.signer !== undefined) {
    if (!isObject(parsed.signer)) {
      issues.push({ field: 'signer', message: 'signer must be an object.' });
    } else {
      const s = parsed.signer;
      checkAllowedKeys(s, Object.keys(props.signer.properties), 'signer', issues);
      if (s.key_algorithm !== props.signer.properties.key_algorithm.const) {
        issues.push({
          field: 'signer.key_algorithm',
          message: `Expected "${props.signer.properties.key_algorithm.const}".`,
        });
      }
      if (typeof s.public_key !== 'string' || s.public_key.length < 16 || s.public_key.length > 128) {
        issues.push({
          field: 'signer.public_key',
          message: 'signer.public_key must be a string of 16 to 128 characters.',
        });
      }
    }
  }

  // Layer 1: taxonomy
  if (parsed.taxonomy !== undefined) {
    if (!isObject(parsed.taxonomy)) {
      issues.push({ field: 'taxonomy', message: 'taxonomy must be an object.' });
    } else {
      const t = parsed.taxonomy;
      checkAllowedKeys(t, Object.keys(props.taxonomy.properties), 'taxonomy', issues);
      if (!props.taxonomy.properties.domain.enum.includes(String(t.domain))) {
        issues.push({
          field: 'taxonomy.domain',
          message: `Expected one of: ${props.taxonomy.properties.domain.enum.join(', ')}.`,
        });
      }
      const tagPattern = new RegExp(props.taxonomy.properties.tags.items.pattern);
      checkStringArray(
        t.tags,
        'taxonomy.tags',
        { minItems: 1, maxItems: 10, pattern: tagPattern },
        issues,
      );
      if (t.cpc_code !== undefined) {
        const cpcPattern = new RegExp(props.taxonomy.properties.cpc_code.pattern);
        if (typeof t.cpc_code !== 'string' || !cpcPattern.test(t.cpc_code)) {
          issues.push({
            field: 'taxonomy.cpc_code',
            message: 'taxonomy.cpc_code must match CPC format (e.g. G06F21/00).',
          });
        }
      }
      if (t.candidate_tags !== undefined) {
        checkStringArray(
          t.candidate_tags,
          'taxonomy.candidate_tags',
          { minItems: 0, maxItems: 5, pattern: tagPattern },
          issues,
        );
      }
    }
  }

  // Layer 2: claims
  if (parsed.claims !== undefined) {
    if (!isObject(parsed.claims)) {
      issues.push({ field: 'claims', message: 'claims must be an object.' });
    } else {
      const c = parsed.claims;
      checkAllowedKeys(c, Object.keys(props.claims.properties), 'claims', issues);
      if (typeof c.target_user !== 'string' || c.target_user.length < 5 || c.target_user.length > 240) {
        issues.push({
          field: 'claims.target_user',
          message: 'claims.target_user must be 5 to 240 characters.',
        });
      }
      if (
        typeof c.problem_statement !== 'string' ||
        c.problem_statement.length < 20 ||
        c.problem_statement.length > 1000
      ) {
        issues.push({
          field: 'claims.problem_statement',
          message: 'claims.problem_statement must be 20 to 1000 characters.',
        });
      }
      checkStringArray(
        c.functional_claims,
        'claims.functional_claims',
        { minItems: 3, maxItems: 7, minLength: 15, maxLength: 400 },
        issues,
      );
    }
  }

  // Layer 3: technical
  if (parsed.technical !== undefined) {
    if (!isObject(parsed.technical)) {
      issues.push({ field: 'technical', message: 'technical must be an object.' });
    } else {
      const tech = parsed.technical;
      checkAllowedKeys(tech, Object.keys(props.technical.properties), 'technical', issues);
      checkStringArray(tech.languages, 'technical.languages', { minItems: 1, maxItems: 16, minLength: 1, maxLength: 48 }, issues);
      checkStringArray(tech.platforms, 'technical.platforms', { minItems: 1, maxItems: 16, minLength: 1, maxLength: 48 }, issues);
      checkStringArray(tech.interfaces, 'technical.interfaces', { minItems: 1, maxItems: 16, minLength: 1, maxLength: 64 }, issues);

      if (!isObject(tech.artifact_proof)) {
        issues.push({ field: 'technical.artifact_proof', message: 'technical.artifact_proof must be an object.' });
      } else {
        const ap = tech.artifact_proof;
        const apSchema = props.technical.properties.artifact_proof.properties;
        checkAllowedKeys(ap, Object.keys(apSchema), 'technical.artifact_proof', issues);
        if (!apSchema.type.enum.includes(String(ap.type))) {
          issues.push({
            field: 'technical.artifact_proof.type',
            message: `Expected one of: ${apSchema.type.enum.join(', ')}.`,
          });
        }
        if (typeof ap.hash !== 'string' || ap.hash.length < 16 || ap.hash.length > 128) {
          issues.push({
            field: 'technical.artifact_proof.hash',
            message: 'technical.artifact_proof.hash must be a hex digest of 16 to 128 characters.',
          });
        }
      }
    }
  }

  // Layer 4: domain_profile
  if (parsed.domain_profile !== undefined) {
    if (!isObject(parsed.domain_profile)) {
      issues.push({ field: 'domain_profile', message: 'domain_profile must be an object.' });
    } else {
      const dp = parsed.domain_profile;
      const profileType = dp.profile_type;

      if (profileType === 'general_software') {
        const def = manifestSchema.$defs.general_software_profile;
        checkAllowedKeys(dp, Object.keys(def.properties), 'domain_profile', issues);
        if (!def.properties.deployment_model.enum.includes(String(dp.deployment_model))) {
          issues.push({
            field: 'domain_profile.deployment_model',
            message: `Expected one of: ${def.properties.deployment_model.enum.join(', ')}.`,
          });
        }
        if (
          dp.data_persistence !== undefined &&
          !def.properties.data_persistence.enum.includes(String(dp.data_persistence))
        ) {
          issues.push({
            field: 'domain_profile.data_persistence',
            message: `Expected one of: ${def.properties.data_persistence.enum.join(', ')}.`,
          });
        }
        checkStringArray(
          dp.primary_workflows,
          'domain_profile.primary_workflows',
          { minItems: 1, maxItems: 6, minLength: 10, maxLength: 300 },
          issues,
        );
      } else if (profileType === 'game') {
        const def = manifestSchema.$defs.game_profile;
        checkAllowedKeys(dp, Object.keys(def.properties), 'domain_profile', issues);
        checkStringArray(
          dp.genre,
          'domain_profile.genre',
          { minItems: 1, maxItems: 5, minLength: 2, maxLength: 48 },
          issues,
        );
        if (!def.properties.dimension_perspective.enum.includes(String(dp.dimension_perspective))) {
          issues.push({
            field: 'domain_profile.dimension_perspective',
            message: `Expected one of: ${def.properties.dimension_perspective.enum.join(', ')}.`,
          });
        }
        if (typeof dp.art_style !== 'string' || dp.art_style.length < 3 || dp.art_style.length > 120) {
          issues.push({
            field: 'domain_profile.art_style',
            message: 'domain_profile.art_style must be 3 to 120 characters.',
          });
        }
        if (typeof dp.core_loop !== 'string' || dp.core_loop.length < 20 || dp.core_loop.length > 600) {
          issues.push({
            field: 'domain_profile.core_loop',
            message: 'domain_profile.core_loop must be 20 to 600 characters.',
          });
        }
        if (!def.properties.monetization.enum.includes(String(dp.monetization))) {
          issues.push({
            field: 'domain_profile.monetization',
            message: `Expected one of: ${def.properties.monetization.enum.join(', ')}.`,
          });
        }
        if (
          dp.multiplayer_mode !== undefined &&
          !def.properties.multiplayer_mode.enum.includes(String(dp.multiplayer_mode))
        ) {
          issues.push({
            field: 'domain_profile.multiplayer_mode',
            message: `Expected one of: ${def.properties.multiplayer_mode.enum.join(', ')}.`,
          });
        }
      } else {
        issues.push({
          field: 'domain_profile.profile_type',
          message: 'Expected domain_profile.profile_type to be "general_software" or "game".',
        });
      }
    }
  }

  const cleanLogUrl = logUrl.replace(/\/+$/, '');
  const valid = issues.length === 0;

  return {
    valid,
    issues,
    parsed,
    cliCommand: valid
      ? `sal submit --manifest ./sal-manifest.json --log-url ${cleanLogUrl}`
      : undefined,
  };
}

export const SAMPLE_DRAFT_MANIFEST = JSON.stringify(
  {
    spec_version: '0.1.2',
    event_type: 'SUBMISSION',
    project: {
      name: 'example-provenance-tool',
      version: '1.0.0',
      license: 'Apache-2.0',
      homepage_url: 'https://example.org/provenance-tool',
      repository_url: 'https://github.com/example/provenance-tool',
      canonical_urls: [
        'https://example.org/provenance-tool',
        'https://github.com/example/provenance-tool',
      ],
    },
    signer: {
      key_algorithm: 'ed25519',
      public_key: 'ed25519:3b6a27bcceb6a42d62a3a8d02a6f0d73653215771de243a63ac048a18b59da29',
    },
    taxonomy: {
      domain: 'devtools',
      cpc_code: 'G06F21/00',
      tags: ['transparency-log', 'provenance', 'c2sp'],
    },
    claims: {
      target_user: 'Open-source maintainers and supply-chain security engineers',
      problem_statement:
        'Provides deterministic offline verification of software provenance records against append-only C2SP transparency logs.',
      functional_claims: [
        'Verifies C2SP signed checkpoints and Merkle inclusion proofs offline.',
        'Computes RFC 8785 JCS canonical hashes for software manifest files.',
        'Generates reproducible artifact commitments without uploading private keys.',
      ],
    },
    technical: {
      languages: ['Go', 'TypeScript'],
      platforms: ['linux', 'macos', 'windows'],
      interfaces: ['cli', 'rest-api'],
      artifact_proof: {
        type: 'git_commit',
        hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
    },
    domain_profile: {
      profile_type: 'general_software',
      deployment_model: 'local_binary',
      data_persistence: 'append_only_log',
      primary_workflows: [
        'Sign a local functional manifest and verify its inclusion proof against a public transparency log.',
      ],
    },
  },
  null,
  2,
);
