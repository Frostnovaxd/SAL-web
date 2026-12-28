import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { fetchEntries, fetchStats, searchEntries, SalApiError } from '../api/salClient';
import { ErrorBanner } from '../components/ErrorBanner';
import {
  BacklinkBadge,
  IndexedBadge,
  NodeTypeBadge,
  RelationshipPill,
} from '../components/Pills';
import { StatusStrip } from '../components/StatusStrip';
import type { EntrySummary, StatsResponse } from '../types/sal';
import styles from './ExplorerPage.module.css';

const PAGE_LIMIT = 20;

export function ExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const activeQuery = (searchParams.get('q') ?? '').trim();
  const domain = searchParams.get('domain') ?? '';
  const nodeType = searchParams.get('node_type') ?? '';
  const verified = searchParams.get('verified') ?? '';
  const sort = searchParams.get('sort') ?? 'newest';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [queryInput, setQueryInput] = useState(activeQuery);
  const [domainInput, setDomainInput] = useState(domain);

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [entries, setEntries] = useState<EntrySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const isSemanticMode = activeQuery.length > 0;

  useEffect(() => {
    setQueryInput(activeQuery);
  }, [activeQuery]);

  useEffect(() => {
    setDomainInput(domain);
  }, [domain]);

  useEffect(() => {
    const controller = new AbortController();
    setStatsLoading(true);
    setStatsError(null);

    fetchStats(controller.signal)
      .then((data) => {
        setStats(data);
        setStatsLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setStatsError(err instanceof Error ? err.message : 'Unable to load stats');
        setStatsLoading(false);
      });

    return () => controller.abort();
  }, [reloadToken]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    if (isSemanticMode) {
      searchEntries(
        {
          q: activeQuery,
          domain: domain || undefined,
          limit: PAGE_LIMIT,
        },
        controller.signal,
      )
        .then((res) => {
          setEntries(res.results);
          setTotal(res.total);
          setLoading(false);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setError(
            err instanceof SalApiError
              ? err.message
              : 'Semantic search failed. The SAL API may be unreachable.',
          );
          setLoading(false);
        });
    } else {
      fetchEntries(
        {
          sort,
          domain: domain || undefined,
          node_type: nodeType || undefined,
          verified: verified || undefined,
          limit: PAGE_LIMIT,
          offset: (page - 1) * PAGE_LIMIT,
        },
        controller.signal,
      )
        .then((res) => {
          setEntries(res.entries);
          setTotal(res.total);
          setLoading(false);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setError(
            err instanceof SalApiError
              ? err.message
              : 'Failed to fetch entries. The SAL API may be unreachable.',
          );
          setLoading(false);
        });
    }

    return () => controller.abort();
  }, [activeQuery, domain, nodeType, verified, sort, page, isSemanticMode, reloadToken]);

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, val] of Object.entries(updates)) {
      if (val === null || val === '') {
        next.delete(key);
      } else {
        next.set(key, val);
      }
    }
    setSearchParams(next);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    updateParams({
      q: queryInput.trim() || null,
      domain: domainInput.trim() || null,
      page: null,
    });
  };

  const handleClearSearch = () => {
    setQueryInput('');
    updateParams({ q: null, page: null });
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className={styles.page}>
      <StatusStrip stats={stats} loading={statsLoading} error={statsError} />

      <section className={styles.discoveryCard} aria-label="Search and filter log entries">
        <div className={styles.modeHeader}>
          <div>
            <h1 className={styles.heading}>Provenance Explorer</h1>
            <p className={styles.subheading}>
              Browse append-only software manifests or run BGE-M3 semantic search across functional claims.
            </p>
          </div>
          <span className={`${styles.modeBadge} mono`}>
            {isSemanticMode ? 'Mode: Semantic Search (BGE-M3)' : 'Mode: Browse Index'}
          </span>
        </div>

        <form className={styles.searchForm} onSubmit={handleSearchSubmit}>
          <div className={styles.searchInputWrap}>
            <label htmlFor="sal-search-input" className="sr-only">
              Semantic search query
            </label>
            <input
              id="sal-search-input"
              type="search"
              className={styles.searchInput}
              placeholder="Semantic search by capability, problem statement, or claim (leave empty to browse)…"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
            />
            {activeQuery && (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={handleClearSearch}
                aria-label="Clear search query"
              >
                Clear
              </button>
            )}
          </div>
          <button type="submit" className={styles.searchBtn}>
            Search
          </button>
        </form>

        <div className={styles.filtersRow}>
          <div className={styles.filterGroup}>
            <label htmlFor="filter-domain" className={styles.filterLabel}>
              Domain
            </label>
            <input
              id="filter-domain"
              type="text"
              className={styles.filterInput}
              placeholder="e.g. developer-tools"
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              onBlur={() => {
                if (domainInput.trim() !== domain) {
                  updateParams({ domain: domainInput.trim() || null, page: null });
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  updateParams({ domain: domainInput.trim() || null, page: null });
                }
              }}
            />
          </div>

          {!isSemanticMode && (
            <>
              <div className={styles.filterGroup}>
                <label htmlFor="filter-node-type" className={styles.filterLabel}>
                  Node Type
                </label>
                <select
                  id="filter-node-type"
                  className={styles.filterSelect}
                  value={nodeType}
                  onChange={(e) => updateParams({ node_type: e.target.value || null, page: null })}
                >
                  <option value="">All types</option>
                  <option value="root">Root</option>
                  <option value="branch">Branch</option>
                  <option value="leaf">Leaf</option>
                </select>
              </div>

              <div className={styles.filterGroup}>
                <label htmlFor="filter-verified" className={styles.filterLabel}>
                  Backlink
                </label>
                <select
                  id="filter-verified"
                  className={styles.filterSelect}
                  value={verified}
                  onChange={(e) => updateParams({ verified: e.target.value || null, page: null })}
                >
                  <option value="">Any status</option>
                  <option value="true">Backlinked</option>
                  <option value="false">SAL badge unused</option>
                </select>
              </div>

              <div className={styles.filterGroup}>
                <label htmlFor="filter-sort" className={styles.filterLabel}>
                  Sort
                </label>
                <select
                  id="filter-sort"
                  className={styles.filterSelect}
                  value={sort}
                  onChange={(e) => updateParams({ sort: e.target.value, page: null })}
                >
                  <option value="newest">Newest leaf</option>
                  <option value="oldest">Oldest leaf</option>
                  <option value="children">Most children</option>
                  <option value="name">Project name</option>
                </select>
              </div>
            </>
          )}
        </div>
      </section>

      {error && (
        <ErrorBanner
          title="Could not load log entries"
          message={error}
          onRetry={() => setReloadToken((n) => n + 1)}
        />
      )}

      <section className={styles.resultsSection} aria-label="Log entries">
        <div className={styles.resultsBar}>
          <span className={styles.resultsCount}>
            {loading
              ? 'Loading entries…'
              : isSemanticMode
                ? `${entries.length} semantic match${entries.length === 1 ? '' : 'es'} for “${activeQuery}”`
                : `Showing ${entries.length} of ${total.toLocaleString()} entries`}
          </span>
          {!isSemanticMode && total > PAGE_LIMIT && (
            <span className={`${styles.pageMeta} mono`}>
              Page {page} / {totalPages}
            </span>
          )}
        </div>

        {loading ? (
          <div className={styles.list}>
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className={styles.card}>
                <div className={`skeleton ${styles.skelTitle}`} />
                <div className={`skeleton ${styles.skelLine}`} />
              </div>
            ))}
          </div>
        ) : entries.length === 0 && !error ? (
          <div className={styles.emptyState}>
            <h2>No matching entries found</h2>
            <p>
              {isSemanticMode
                ? 'Try broadening your semantic query or clearing the domain filter.'
                : 'No entries match the current filters.'}
            </p>
            {(activeQuery || domain || nodeType || verified) && (
              <button
                type="button"
                className={styles.resetBtn}
                onClick={() => {
                  setQueryInput('');
                  setDomainInput('');
                  setSearchParams({});
                }}
              >
                Reset all filters
              </button>
            )}
          </div>
        ) : (
          <div className={styles.list}>
            {entries.map((entry) => (
              <article key={entry.leaf_index} className={styles.card}>
                <div className={styles.cardTop}>
                  <div className={styles.cardTitleGroup}>
                    <Link to={`/entry/${entry.leaf_index}`} className={styles.projectLink}>
                      <span className={`${styles.leafPrefix} mono`}>#{entry.leaf_index}</span>
                      <span className={styles.titleDash} aria-hidden="true">
                        —
                      </span>
                      <span>{entry.project_name}</span>
                    </Link>
                    {entry.version && <span className={`${styles.versionTag} mono`}>v{entry.version}</span>}
                    {entry.license && <span className={`${styles.versionTag} mono`}>{entry.license}</span>}
                  </div>

                  {isSemanticMode && typeof entry.similarity_score === 'number' && (
                    <div
                      className={`${styles.scoreBadge} mono`}
                      title="BGE-M3 semantic cosine similarity score"
                    >
                      BGE-M3 {(entry.similarity_score * 100).toFixed(1)}%
                    </div>
                  )}
                </div>

                {entry.problem_statement && (
                  <p className={styles.excerpt}>{entry.problem_statement}</p>
                )}

                <div className={styles.cardMeta}>
                  <div className={styles.pills}>
                    <NodeTypeBadge nodeType={entry.node_type} />
                    <IndexedBadge indexed={Boolean(entry.relationship)} />
                    <RelationshipPill
                      relationship={entry.relationship}
                      nodeType={entry.node_type}
                      highlighted={isSemanticMode}
                    />
                    <span className={`${styles.domainPill} mono`}>{entry.domain_profile}</span>
                    <BacklinkBadge backlinked={entry.verified} />
                  </div>

                  <div className={`${styles.childrenMeta} mono`}>
                    {entry.children_count} {entry.children_count === 1 ? 'child' : 'children'}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {!isSemanticMode && !loading && totalPages > 1 && (
          <nav className={styles.pagination} aria-label="Pagination">
            <button
              type="button"
              className={styles.pageBtn}
              disabled={page <= 1}
              onClick={() => updateParams({ page: String(page - 1) })}
            >
              ← Previous
            </button>
            <span className={`${styles.pageIndicator} mono`}>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className={styles.pageBtn}
              disabled={page >= totalPages}
              onClick={() => updateParams({ page: String(page + 1) })}
            >
              Next →
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}
