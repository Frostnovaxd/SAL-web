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

function isValidHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateDraftManifest(
  rawJson: string,
  logUrl: string,
): ManifestValidationResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return {
      valid: false,
      issues: [{ field: '$', message: 'Paste a draft manifest JSON object to validate.' }],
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

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      issues: [{ field: '$', message: 'Manifest root must be a JSON object.' }],
    };
  }

  const obj = parsed as Record<string, unknown>;
  const issues: ManifestValidationIssue[] = [];

  for (const requiredKey of manifestSchema.required) {
    const value = obj[requiredKey];
    if (value === undefined || value === null || value === '') {
      issues.push({
        field: requiredKey,
        message: `Missing required field "${requiredKey}".`,
      });
    }
  }

  if (obj.schema_version !== undefined && obj.schema_version !== manifestSchema.properties.schema_version.const) {
    issues.push({
      field: 'schema_version',
      message: `Expected schema_version "${manifestSchema.properties.schema_version.const}".`,
    });
  }

  if (obj.project_name !== undefined && typeof obj.project_name !== 'string') {
    issues.push({ field: 'project_name', message: 'project_name must be a string.' });
  }

  if (obj.domain_profile !== undefined && typeof obj.domain_profile !== 'string') {
    issues.push({ field: 'domain_profile', message: 'domain_profile must be a string.' });
  }

  if (obj.problem_statement !== undefined) {
    if (typeof obj.problem_statement !== 'string') {
      issues.push({ field: 'problem_statement', message: 'problem_statement must be a string.' });
    } else if (obj.problem_statement.trim().length < manifestSchema.properties.problem_statement.minLength) {
      issues.push({
        field: 'problem_statement',
        message: `problem_statement must be at least ${manifestSchema.properties.problem_statement.minLength} characters.`,
      });
    }
  }

  if (obj.target_user !== undefined && typeof obj.target_user !== 'string') {
    issues.push({ field: 'target_user', message: 'target_user must be a string.' });
  }

  if (obj.functional_claims !== undefined) {
    if (!Array.isArray(obj.functional_claims)) {
      issues.push({
        field: 'functional_claims',
        message: 'functional_claims must be an array of strings.',
      });
    } else if (obj.functional_claims.length < manifestSchema.properties.functional_claims.minItems) {
      issues.push({
        field: 'functional_claims',
        message: 'functional_claims must include at least one claim.',
      });
    } else {
      obj.functional_claims.forEach((claim, idx) => {
        if (typeof claim !== 'string' || claim.trim().length < 5) {
          issues.push({
            field: `functional_claims[${idx}]`,
            message: 'Each functional claim must be a string of at least 5 characters.',
          });
        }
      });
    }
  }

  if (obj.homepage_url !== undefined && obj.homepage_url !== '' && !isValidHttpUrl(obj.homepage_url)) {
    issues.push({ field: 'homepage_url', message: 'homepage_url must be a valid http(s) URL.' });
  }

  if (obj.repository_url !== undefined && obj.repository_url !== '' && !isValidHttpUrl(obj.repository_url)) {
    issues.push({ field: 'repository_url', message: 'repository_url must be a valid http(s) URL.' });
  }

  if (obj.canonical_urls !== undefined) {
    if (!Array.isArray(obj.canonical_urls)) {
      issues.push({ field: 'canonical_urls', message: 'canonical_urls must be an array of URLs.' });
    } else {
      obj.canonical_urls.forEach((url, idx) => {
        if (!isValidHttpUrl(url)) {
          issues.push({
            field: `canonical_urls[${idx}]`,
            message: 'Each canonical URL must be a valid http(s) URL.',
          });
        }
      });
    }
  }

  const cleanLogUrl = logUrl.replace(/\/+$/, '');
  const valid = issues.length === 0;

  return {
    valid,
    issues,
    parsed: obj,
    cliCommand: valid
      ? `sal submit --manifest ./sal-manifest.json --log-url ${cleanLogUrl}`
      : undefined,
  };
}

export const SAMPLE_DRAFT_MANIFEST = JSON.stringify(
  {
    schema_version: '0.1',
    project_name: 'example-provenance-tool',
    version: '1.0.0',
    license: 'Apache-2.0',
    domain_profile: 'developer-tools',
    problem_statement:
      'Provides deterministic verification of software provenance records against append-only transparency logs.',
    target_user: 'Open-source maintainers and supply-chain security engineers',
    functional_claims: [
      'Verifies C2SP checkpoints and Merkle inclusion proofs offline.',
      'Generates reproducible artifact digests without transmitting signing keys.',
    ],
    homepage_url: 'https://example.org/provenance-tool',
    repository_url: 'https://github.com/example/provenance-tool',
    tags: ['transparency-log', 'provenance', 'c2sp'],
  },
  null,
  2,
);
