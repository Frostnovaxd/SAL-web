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
      const body = (await response.json()) as { error?: string; detail?: string; message?: string };
      detail = body.error || body.detail || body.message || '';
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

function normalizeEntrySummary(raw: Record<string, unknown>): EntrySummary {
  const verifiedBool =
    typeof raw.verified === 'boolean'
      ? raw.verified
      : typeof raw.has_verified_url === 'boolean'
        ? raw.has_verified_url
        : asNumber(raw.verified_url_count, 0) > 0;

  const similarity =
    typeof raw.similarity_score === 'number'
      ? raw.similarity_score
      : typeof raw.score === 'number'
        ? raw.score
        : typeof raw.similarity === 'number'
          ? raw.similarity
          : null;

  const verdictObj =
    raw.verdict && typeof raw.verdict === 'object'
      ? (raw.verdict as Record<string, unknown>)
      : null;

  return {
    leaf_index: asNumber(raw.leaf_index, 0),
    project_name: String(raw.project_name ?? raw.name ?? `Leaf #${raw.leaf_index ?? '?'}`),
    version: typeof raw.version === 'string' ? raw.version : null,
    license: typeof raw.license === 'string' ? raw.license : null,
    node_type: String(raw.node_type ?? 'leaf'),
    relationship:
      typeof raw.relationship === 'string'
        ? raw.relationship
        : typeof verdictObj?.relationship === 'string'
          ? verdictObj.relationship
          : null,
    domain_profile: String(raw.domain_profile ?? raw.domain ?? 'general'),
    verified: verifiedBool,
    verified_url_count:
      raw.verified_url_count !== undefined ? asNumber(raw.verified_url_count, 0) : undefined,
    children_count: asNumber(raw.children_count, 0),
    parent_leaf_index:
      raw.parent_leaf_index !== undefined && raw.parent_leaf_index !== null
        ? asNumber(raw.parent_leaf_index, 0)
        : null,
    similarity_score: similarity,
    problem_statement: typeof raw.problem_statement === 'string' ? raw.problem_statement : null,
    submitted_at: typeof raw.submitted_at === 'string' ? raw.submitted_at : null,
    tags: asStringArray(raw.tags),
  };
}

function normalizeVerdict(raw: Record<string, unknown>): Verdict | null {
  const source =
    raw.verdict && typeof raw.verdict === 'object'
      ? (raw.verdict as Record<string, unknown>)
      : raw.relationship
        ? raw
        : null;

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

function buildLinkVerifications(raw: Record<string, unknown>): LinkVerification[] {
  const statusMap = new Map<string, { verified: boolean; last_checked_at?: string | null; status_code?: number | null }>();

  const rawChecks = raw.url_verifications ?? raw.backlinks ?? raw.verified_urls;
  if (Array.isArray(rawChecks)) {
    for (const item of rawChecks) {
      if (typeof item === 'string') {
        statusMap.set(item, { verified: true });
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        if (typeof obj.url === 'string') {
          statusMap.set(obj.url, {
            verified: Boolean(obj.verified ?? obj.is_verified ?? obj.status === 'verified'),
            last_checked_at: typeof obj.last_checked_at === 'string' ? obj.last_checked_at : null,
            status_code: typeof obj.status_code === 'number' ? obj.status_code : null,
          });
        }
      }
    }
  } else if (rawChecks && typeof rawChecks === 'object') {
    for (const [url, val] of Object.entries(rawChecks as Record<string, unknown>)) {
      if (typeof val === 'boolean') {
        statusMap.set(url, { verified: val });
      } else if (val && typeof val === 'object') {
        const obj = val as Record<string, unknown>;
        statusMap.set(url, {
          verified: Boolean(obj.verified ?? obj.is_verified),
          last_checked_at: typeof obj.last_checked_at === 'string' ? obj.last_checked_at : null,
          status_code: typeof obj.status_code === 'number' ? obj.status_code : null,
        });
      }
    }
  }

  const defaultLastChecked = typeof raw.last_checked_at === 'string' ? raw.last_checked_at : null;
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
      last_checked_at: matched?.last_checked_at ?? defaultLastChecked,
      status_code: matched?.status_code ?? null,
    });
  };

  pushLink(raw.homepage_url, 'Homepage', raw.homepage_verified);
  pushLink(raw.repository_url, 'Repository', raw.repository_verified);
  for (const canonical of asStringArray(raw.canonical_urls)) {
    pushLink(canonical, 'Canonical URL');
  }

  for (const [url, info] of statusMap.entries()) {
    if (!seen.has(url)) {
      seen.add(url);
      links.push({
        url,
        label: 'Verified Link',
        verified: info.verified,
        last_checked_at: info.last_checked_at ?? defaultLastChecked,
        status_code: info.status_code ?? null,
      });
    }
  }

  return links;
}

function normalizeEntryDetail(raw: Record<string, unknown>): EntryDetail {
  return {
    leaf_index: asNumber(raw.leaf_index, 0),
    project_name: String(raw.project_name ?? raw.name ?? `Leaf #${raw.leaf_index ?? '?'}`),
    version: typeof raw.version === 'string' ? raw.version : null,
    license: typeof raw.license === 'string' ? raw.license : null,
    node_type: String(raw.node_type ?? 'leaf'),
    domain_profile: String(raw.domain_profile ?? raw.domain ?? 'general'),
    homepage_url: typeof raw.homepage_url === 'string' ? raw.homepage_url : null,
    repository_url: typeof raw.repository_url === 'string' ? raw.repository_url : null,
    canonical_urls: asStringArray(raw.canonical_urls),
    link_verifications: buildLinkVerifications(raw),
    last_checked_at: typeof raw.last_checked_at === 'string' ? raw.last_checked_at : null,
    metadata_update_leaf_index:
      raw.metadata_update_leaf_index !== undefined && raw.metadata_update_leaf_index !== null
        ? asNumber(raw.metadata_update_leaf_index, 0)
        : null,
    problem_statement: String(raw.problem_statement ?? ''),
    target_user: typeof raw.target_user === 'string' ? raw.target_user : null,
    functional_claims: asStringArray(raw.functional_claims),
    taxonomy: asStringArray(raw.taxonomy),
    cpc_codes: asStringArray(raw.cpc_codes ?? raw.cpc),
    tags: asStringArray(raw.tags),
    artifact_proof: (raw.artifact_proof as EntryDetail['artifact_proof']) ?? null,
    public_key:
      typeof raw.public_key === 'string'
        ? raw.public_key
        : typeof raw.signer_public_key === 'string'
          ? raw.signer_public_key
          : null,
    checkpoint_origin: typeof raw.checkpoint_origin === 'string' ? raw.checkpoint_origin : null,
    submitted_at: typeof raw.submitted_at === 'string' ? raw.submitted_at : null,
    verdict: normalizeVerdict(raw),
    children_count: asNumber(raw.children_count, 0),
  };
}

function normalizeLineageNode(raw: Record<string, unknown>): LineageNode {
  return {
    leaf_index: asNumber(raw.leaf_index, 0),
    project_name: String(raw.project_name ?? raw.name ?? `Leaf #${raw.leaf_index ?? '?'}`),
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
    verified_backlinks: asNumber(raw.verified_backlinks ?? raw.verified_count, 0),
    last_indexed_leaf: asNumber(raw.last_indexed_leaf, -1),
    log_tree_size: asNumber(raw.log_tree_size ?? raw.tree_size, 0),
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
  const query = new URLSearchParams();
  if (params.sort) query.set('sort', params.sort);
  if (params.domain) query.set('domain', params.domain);
  if (params.node_type) query.set('node_type', params.node_type);
  if (params.verified) query.set('verified', params.verified);
  query.set('limit', String(params.limit ?? 20));
  query.set('offset', String(params.offset ?? 0));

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
    limit: asNumber(raw.limit, params.limit ?? 20),
    offset: asNumber(raw.offset, params.offset ?? 0),
  };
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
