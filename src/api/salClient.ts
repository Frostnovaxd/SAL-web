import { salConfig } from '../config';
import type {
  EntriesResponse,
  EntryDetail,
  EntrySummary,
  LineageNode,
  LineageResponse,
  LinkVerification,
  SearchResponse,
  StatsResponse,
  Verdict,
} from '../types/sal';

export class SalApiError extends Error {
  readonly status: number;
  readonly isNotFound: boolean;
  readonly isNetworkError: boolean;

  constructor(
    message: string,
    options: { status?: number; isNetworkError?: boolean } = {},
  ) {
    super(message);
    this.name = 'SalApiError';
    this.status = options.status ?? 0;
    this.isNotFound = this.status === 404;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

function extractErrorMessage(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const obj = body as { error?: unknown; detail?: unknown; message?: unknown };
  if (typeof obj.error === 'string' && obj.error) return obj.error;
  if (typeof obj.message === 'string' && obj.message) return obj.message;
  if (typeof obj.detail === 'string' && obj.detail) return obj.detail;
  if (Array.isArray(obj.detail)) {
    const parts = obj.detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const rec = item as { loc?: unknown[]; msg?: unknown };
          const loc = Array.isArray(rec.loc) ? rec.loc.join('.') : '';
          const msg = typeof rec.msg === 'string' ? rec.msg : JSON.stringify(item);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return String(item);
      })
      .filter(Boolean);
    return parts.join('; ');
  }
  return '';
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new SalApiError(
      `Unable to reach SAL API at ${salConfig.apiUrl}. Check your network connection or API status.`,
      { isNetworkError: true },
    );
  }

  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as unknown;
      detail = extractErrorMessage(body);
    } catch {
      // Ignore non-JSON error body.
    }
    throw new SalApiError(
      detail || `SAL API responded with HTTP ${response.status} ${response.statusText}`,
      { status: response.status },
    );
  }

  return (await response.json()) as T;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function hasAnyVerifiedUrl(rawChecks: unknown): boolean {
  if (!Array.isArray(rawChecks)) return false;
  return rawChecks.some((item) => {
    if (typeof item === 'string') return true;
    const obj = asObject(item);
    return Boolean(obj?.is_verified ?? obj?.verified ?? obj?.status === 'verified');
  });
}

export function normalizeEntrySummary(raw: Record<string, unknown>): EntrySummary {
  const project = asObject(raw.project);
  const claims = asObject(raw.claims);
  const verdictObj = asObject(raw.verdict);
  const taxonomyObj = asObject(raw.taxonomy);

  const verifiedBool =
    typeof raw.verified === 'boolean'
      ? raw.verified
      : typeof raw.has_verified_url === 'boolean'
        ? raw.has_verified_url
        : raw.verified_urls !== undefined
          ? hasAnyVerifiedUrl(raw.verified_urls)
          : asNumber(raw.verified_url_count, 0) > 0;

  const similarity =
    typeof raw.similarity_score === 'number'
      ? raw.similarity_score
      : typeof raw.similarity === 'number'
        ? raw.similarity
        : typeof raw.score === 'number'
          ? raw.score
          : null;

  const projectName =
    typeof project?.name === 'string' && project.name.trim()
      ? project.name
      : typeof raw.project_name === 'string' && raw.project_name.trim()
        ? raw.project_name
        : typeof raw.name === 'string' && raw.name.trim()
          ? raw.name
          : `Leaf #${raw.leaf_index ?? '?'}`;

  const domainProfile =
    typeof raw.domain_profile === 'string'
      ? raw.domain_profile
      : typeof asObject(raw.domain_profile)?.profile_type === 'string'
        ? String(asObject(raw.domain_profile)?.profile_type)
        : typeof raw.domain === 'string'
          ? raw.domain
          : 'general_software';

  return {
    leaf_index: asNumber(raw.leaf_index, 0),
    project_name: projectName,
    version:
      typeof project?.version === 'string'
        ? project.version
        : typeof raw.version === 'string'
          ? raw.version
          : null,
    license:
      typeof project?.license === 'string'
        ? project.license
        : typeof raw.license === 'string'
          ? raw.license
          : null,
    node_type: String(raw.node_type ?? 'leaf'),
    relationship:
      typeof raw.relationship === 'string'
        ? raw.relationship
        : typeof verdictObj?.relationship === 'string'
          ? verdictObj.relationship
          : null,
    domain_profile: domainProfile,
    verified: verifiedBool,
    verified_url_count:
      raw.verified_url_count !== undefined ? asNumber(raw.verified_url_count, 0) : undefined,
    children_count: asNumber(raw.children_count, 0),
    parent_leaf_index:
      raw.parent_leaf_index !== undefined && raw.parent_leaf_index !== null
        ? asNumber(raw.parent_leaf_index, 0)
        : null,
    similarity_score: similarity,
    problem_statement:
      typeof claims?.problem_statement === 'string'
        ? claims.problem_statement
        : typeof raw.problem_statement === 'string'
          ? raw.problem_statement
          : null,
    submitted_at:
      typeof raw.submitted_at === 'string'
        ? raw.submitted_at
        : typeof raw.ingested_at === 'string'
          ? raw.ingested_at
          : null,
    tags: asStringArray(taxonomyObj?.tags ?? raw.tags),
  };
}

function normalizeVerdict(raw: Record<string, unknown>): Verdict | null {
  const source = asObject(raw.verdict) ?? (raw.relationship ? raw : null);
  if (!source || typeof source.relationship !== 'string') {
    return null;
  }

  return {
    relationship: source.relationship,
    confidence: asNumber(source.confidence, 0),
    rubric_version: String(source.rubric_version ?? 'rubric-v0.1'),
    rationale: String(source.rationale ?? ''),
    parent_leaf_index:
      source.parent_leaf_index !== undefined && source.parent_leaf_index !== null
        ? asNumber(source.parent_leaf_index, 0)
        : raw.parent_leaf_index !== undefined && raw.parent_leaf_index !== null
          ? asNumber(raw.parent_leaf_index, 0)
          : null,
    verdict_leaf_index:
      source.verdict_leaf_index !== undefined && source.verdict_leaf_index !== null
        ? asNumber(source.verdict_leaf_index, 0)
        : raw.verdict_leaf_index !== undefined && raw.verdict_leaf_index !== null
          ? asNumber(raw.verdict_leaf_index, 0)
          : null,
    created_at: typeof source.created_at === 'string' ? source.created_at : null,
  };
}

function buildLinkVerifications(
  raw: Record<string, unknown>,
  project: Record<string, unknown> | null,
): { links: LinkVerification[]; latestCheckedAt: string | null } {
  const statusMap = new Map<
    string,
    { verified: boolean; last_checked_at?: string | null; status_code?: number | null }
  >();
  let latestCheckedAt: string | null =
    typeof raw.last_checked_at === 'string' ? raw.last_checked_at : null;

  const rawChecks = raw.url_verifications ?? raw.backlinks ?? raw.verified_urls;
  if (Array.isArray(rawChecks)) {
    for (const item of rawChecks) {
      if (typeof item === 'string') {
        statusMap.set(item, { verified: true });
      } else {
        const obj = asObject(item);
        if (obj && typeof obj.url === 'string') {
          const checkedAt =
            typeof obj.last_checked_at === 'string' ? obj.last_checked_at : null;
          if (checkedAt && (!latestCheckedAt || checkedAt > latestCheckedAt)) {
            latestCheckedAt = checkedAt;
          }
          statusMap.set(obj.url, {
            verified: Boolean(obj.is_verified ?? obj.verified ?? obj.status === 'verified'),
            last_checked_at: checkedAt,
            status_code: typeof obj.status_code === 'number' ? obj.status_code : null,
          });
        }
      }
    }
  } else {
    const checksObj = asObject(rawChecks);
    if (checksObj) {
      for (const [url, val] of Object.entries(checksObj)) {
        if (typeof val === 'boolean') {
          statusMap.set(url, { verified: val });
        } else {
          const obj = asObject(val);
          if (obj) {
            const checkedAt =
              typeof obj.last_checked_at === 'string' ? obj.last_checked_at : null;
            if (checkedAt && (!latestCheckedAt || checkedAt > latestCheckedAt)) {
              latestCheckedAt = checkedAt;
            }
            statusMap.set(url, {
              verified: Boolean(obj.is_verified ?? obj.verified),
              last_checked_at: checkedAt,
              status_code: typeof obj.status_code === 'number' ? obj.status_code : null,
            });
          }
        }
      }
    }
  }

  const links: LinkVerification[] = [];
  const seen = new Set<string>();

  const pushLink = (url: unknown, label: string, explicitVerified?: unknown) => {
    if (typeof url !== 'string' || !url.trim() || seen.has(url)) return;
    seen.add(url);
    const matched = statusMap.get(url);
    links.push({
      url,
      label,
      verified:
        matched !== undefined
          ? matched.verified
          : typeof explicitVerified === 'boolean'
            ? explicitVerified
            : false,
      last_checked_at: matched?.last_checked_at ?? latestCheckedAt,
      status_code: matched?.status_code ?? null,
    });
  };

  pushLink(project?.homepage_url ?? raw.homepage_url, 'Homepage', raw.homepage_verified);
  pushLink(project?.repository_url ?? raw.repository_url, 'Repository', raw.repository_verified);
  for (const canonical of asStringArray(project?.canonical_urls ?? raw.canonical_urls)) {
    pushLink(canonical, 'Canonical URL');
  }

  for (const [url, info] of statusMap.entries()) {
    if (!seen.has(url)) {
      seen.add(url);
      links.push({
        url,
        label: 'Project Link',
        verified: info.verified,
        last_checked_at: info.last_checked_at ?? latestCheckedAt,
        status_code: info.status_code ?? null,
      });
    }
  }

  return { links, latestCheckedAt };
}

export function normalizeEntryDetail(raw: Record<string, unknown>): EntryDetail {
  const manifest = asObject(raw.manifest);
  const project = asObject(manifest?.project) ?? asObject(raw.project);
  const claims = asObject(manifest?.claims) ?? asObject(raw.claims);
  const signer = asObject(manifest?.signer) ?? asObject(raw.signer);
  const taxonomyObj = asObject(manifest?.taxonomy) ?? asObject(raw.taxonomy);
  const technicalObj = asObject(manifest?.technical) ?? asObject(raw.technical);
  const profileObj = asObject(manifest?.domain_profile) ?? asObject(raw.domain_profile);

  const projectName =
    typeof project?.name === 'string' && project.name.trim()
      ? project.name
      : typeof raw.project_name === 'string' && raw.project_name.trim()
        ? raw.project_name
        : typeof raw.name === 'string' && raw.name.trim()
          ? raw.name
          : `Leaf #${raw.leaf_index ?? '?'}`;

  const domainProfile =
    typeof raw.domain_profile === 'string'
      ? raw.domain_profile
      : typeof profileObj?.profile_type === 'string'
        ? profileObj.profile_type
        : typeof raw.domain === 'string'
          ? raw.domain
          : 'general_software';

  const taxonomyDomain =
    typeof taxonomyObj?.domain === 'string' ? taxonomyObj.domain : null;

  const taxonomyList = taxonomyDomain
    ? [taxonomyDomain]
    : asStringArray(raw.taxonomy);

  const cpcCodes: string[] = [];
  if (typeof taxonomyObj?.cpc_code === 'string' && taxonomyObj.cpc_code.trim()) {
    cpcCodes.push(taxonomyObj.cpc_code);
  }
  for (const code of asStringArray(raw.cpc_codes ?? raw.cpc)) {
    if (!cpcCodes.includes(code)) cpcCodes.push(code);
  }

  const { links, latestCheckedAt } = buildLinkVerifications(raw, project);

  return {
    leaf_index: asNumber(raw.leaf_index, 0),
    project_name: projectName,
    version:
      typeof project?.version === 'string'
        ? project.version
        : typeof raw.version === 'string'
          ? raw.version
          : null,
    license:
      typeof project?.license === 'string'
        ? project.license
        : typeof raw.license === 'string'
          ? raw.license
          : null,
    node_type: String(raw.node_type ?? 'leaf'),
    domain_profile: domainProfile,
    taxonomy_domain: taxonomyDomain,
    homepage_url:
      typeof project?.homepage_url === 'string'
        ? project.homepage_url
        : typeof raw.homepage_url === 'string'
          ? raw.homepage_url
          : null,
    repository_url:
      typeof project?.repository_url === 'string'
        ? project.repository_url
        : typeof raw.repository_url === 'string'
          ? raw.repository_url
          : null,
    canonical_urls: asStringArray(project?.canonical_urls ?? raw.canonical_urls),
    link_verifications: links,
    last_checked_at: latestCheckedAt,
    metadata_update_leaf_index:
      raw.metadata_update_leaf_index !== undefined && raw.metadata_update_leaf_index !== null
        ? asNumber(raw.metadata_update_leaf_index, 0)
        : null,
    problem_statement: String(claims?.problem_statement ?? raw.problem_statement ?? ''),
    target_user:
      typeof claims?.target_user === 'string'
        ? claims.target_user
        : typeof raw.target_user === 'string'
          ? raw.target_user
          : null,
    functional_claims: asStringArray(claims?.functional_claims ?? raw.functional_claims),
    taxonomy: taxonomyList,
    cpc_codes: cpcCodes,
    tags: asStringArray(taxonomyObj?.tags ?? raw.tags),
    candidate_tags: asStringArray(taxonomyObj?.candidate_tags ?? raw.candidate_tags),
    technical: {
      languages: asStringArray(technicalObj?.languages),
      platforms: asStringArray(technicalObj?.platforms),
      interfaces: asStringArray(technicalObj?.interfaces),
    },
    profile_meta: {
      profile_type: typeof profileObj?.profile_type === 'string' ? profileObj.profile_type : null,
      deployment_model:
        typeof profileObj?.deployment_model === 'string' ? profileObj.deployment_model : null,
      data_persistence:
        typeof profileObj?.data_persistence === 'string' ? profileObj.data_persistence : null,
      extensibility: asStringArray(profileObj?.extensibility),
      genre: asStringArray(profileObj?.genre),
      engine: typeof profileObj?.engine === 'string' ? profileObj.engine : null,
    },
    artifact_proof:
      ((technicalObj?.artifact_proof ?? raw.artifact_proof) as EntryDetail['artifact_proof']) ??
      null,
    public_key:
      typeof signer?.public_key === 'string'
        ? signer.public_key
        : typeof raw.public_key === 'string'
          ? raw.public_key
          : typeof raw.signer_public_key === 'string'
            ? raw.signer_public_key
            : null,
    checkpoint_origin: typeof raw.checkpoint_origin === 'string' ? raw.checkpoint_origin : null,
    submitted_at:
      typeof raw.submitted_at === 'string'
        ? raw.submitted_at
        : typeof raw.ingested_at === 'string'
          ? raw.ingested_at
          : null,
    verdict: normalizeVerdict(raw),
    children_count: asNumber(raw.children_count, 0),
  };
}

function normalizeLineageNode(raw: Record<string, unknown>): LineageNode {
  const project = asObject(raw.project);
  const projectName =
    typeof project?.name === 'string' && project.name.trim()
      ? project.name
      : typeof raw.project_name === 'string' && raw.project_name.trim()
        ? raw.project_name
        : typeof raw.name === 'string' && raw.name.trim()
          ? raw.name
          : `Leaf #${raw.leaf_index ?? '?'}`;

  return {
    leaf_index: asNumber(raw.leaf_index, 0),
    project_name: projectName,
    node_type: String(raw.node_type ?? 'leaf'),
    relationship: typeof raw.relationship === 'string' ? raw.relationship : null,
    domain_profile: typeof raw.domain_profile === 'string' ? raw.domain_profile : null,
    verified: typeof raw.verified === 'boolean' ? raw.verified : undefined,
    children_count: raw.children_count !== undefined ? asNumber(raw.children_count, 0) : undefined,
  };
}

export async function fetchStats(signal?: AbortSignal): Promise<StatsResponse> {
  const raw = await fetchJson<Record<string, unknown>>(`${salConfig.apiUrl}/v1/stats`, signal);
  return {
    total_submissions: asNumber(raw.total_submissions ?? raw.total_entries, 0),
    roots: asNumber(raw.roots ?? raw.root_count, 0),
    branches: asNumber(raw.branches ?? raw.branch_count, 0),
    leaves: asNumber(raw.leaves ?? raw.leaf_count, 0),
    verified_backlinks: asNumber(
      raw.verified_projects ?? raw.verified_backlinks ?? raw.verified_count,
      0,
    ),
    pending_verdicts:
      raw.pending_verdicts !== undefined ? asNumber(raw.pending_verdicts, 0) : undefined,
    last_indexed_leaf: asNumber(raw.last_indexed_leaf, -1),
    log_tree_size: asNumber(raw.log_tree_size ?? raw.tree_size, 0),
    embedding_model: typeof raw.embedding_model === 'string' ? raw.embedding_model : null,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : null,
  };
}

export interface BrowseEntriesParams {
  sort?: string;
  domain?: string;
  node_type?: string;
  verified?: string;
  limit?: number;
  offset?: number;
}

export async function fetchEntries(
  params: BrowseEntriesParams,
  signal?: AbortSignal,
): Promise<EntriesResponse> {
  const safeLimit = Math.min(100, Math.max(1, params.limit ?? 20));
  const safeOffset = Math.max(0, params.offset ?? 0);

  const query = new URLSearchParams();
  if (params.sort) query.set('sort', params.sort);
  if (params.domain) query.set('domain', params.domain);
  if (params.node_type) query.set('node_type', params.node_type);
  if (params.verified) query.set('verified', params.verified);
  query.set('limit', String(safeLimit));
  query.set('offset', String(safeOffset));

  const raw = await fetchJson<Record<string, unknown>>(
    `${salConfig.apiUrl}/v1/entries?${query.toString()}`,
    signal,
  );
  const list = Array.isArray(raw.entries)
    ? raw.entries
    : Array.isArray(raw.items)
      ? raw.items
      : [];

  return {
    entries: list.map((item) => normalizeEntrySummary(item as Record<string, unknown>)),
    total: asNumber(raw.total, list.length),
    limit: asNumber(raw.limit, safeLimit),
    offset: asNumber(raw.offset, safeOffset),
  };
}

export async function fetchAllEntries(
  signal?: AbortSignal,
  maxEntries = 500,
): Promise<EntrySummary[]> {
  const pageSize = 100;
  const collected: EntrySummary[] = [];
  let offset = 0;

  while (collected.length < maxEntries) {
    const page = await fetchEntries(
      { limit: Math.min(pageSize, maxEntries - collected.length), offset, sort: 'oldest' },
      signal,
    );
    collected.push(...page.entries);
    if (page.entries.length < pageSize || collected.length >= page.total) {
      break;
    }
    offset += page.entries.length;
  }

  return collected;
}

export interface SearchEntriesParams {
  q: string;
  domain?: string;
  limit?: number;
}

export async function searchEntries(
  params: SearchEntriesParams,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const query = new URLSearchParams();
  query.set('q', params.q);
  if (params.domain) query.set('domain', params.domain);
  query.set('limit', String(params.limit ?? 20));

  const raw = await fetchJson<Record<string, unknown>>(
    `${salConfig.apiUrl}/v1/search?${query.toString()}`,
    signal,
  );
  const list = Array.isArray(raw.results)
    ? raw.results
    : Array.isArray(raw.entries)
      ? raw.entries
      : [];

  return {
    results: list.map((item) => normalizeEntrySummary(item as Record<string, unknown>)),
    query: typeof raw.query === 'string' ? raw.query : params.q,
    total: asNumber(raw.total, list.length),
  };
}

export async function fetchEntry(leafIndex: number, signal?: AbortSignal): Promise<EntryDetail> {
  const raw = await fetchJson<Record<string, unknown>>(
    `${salConfig.apiUrl}/v1/entry/${leafIndex}`,
    signal,
  );
  return normalizeEntryDetail(raw);
}

export async function fetchEntryLineage(
  leafIndex: number,
  signal?: AbortSignal,
): Promise<LineageResponse> {
  const raw = await fetchJson<Record<string, unknown>>(
    `${salConfig.apiUrl}/v1/entry/${leafIndex}/lineage`,
    signal,
  );
  const ancestors = Array.isArray(raw.ancestors)
    ? raw.ancestors.map((n) => normalizeLineageNode(n as Record<string, unknown>))
    : [];
  const children = Array.isArray(raw.children)
    ? raw.children.map((n) => normalizeLineageNode(n as Record<string, unknown>))
    : [];
  const currentRaw = (raw.entry ?? raw.current) as Record<string, unknown> | undefined;

  return {
    current: currentRaw && typeof currentRaw === 'object' ? normalizeLineageNode(currentRaw) : null,
    ancestors,
    children,
  };
}
