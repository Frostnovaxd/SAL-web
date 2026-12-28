import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { fetchEntries, fetchEntry, SalApiError } from '../api/salClient';
import { ErrorBanner } from '../components/ErrorBanner';
import type { EntryDetail } from '../types/sal';
import {
  buildFolksonomyIndex,
  OFFICIAL_DOMAINS,
  OFFICIAL_TAXONOMY_VERSION,
  type FolksonomyStatus,
  type ManifestSection,
} from '../utils/folksonomy';
import styles from './FolksonomyPage.module.css';

const SECTION_LABELS: Record<ManifestSection, string> = {
  'taxonomy.tags': 'Layer 1 · taxonomy.tags',
  'taxonomy.candidate_tags': 'Layer 1 · taxonomy.candidate_tags',
  'technical.languages': 'Layer 3 · technical.languages',
  'technical.platforms': 'Layer 3 · technical.platforms',
  'technical.interfaces': 'Layer 3 · technical.interfaces',
  'domain_profile.extensibility': 'Layer 4 · profile.extensibility',
  'domain_profile.genre': 'Layer 4 · profile.genre',
};

const STATUS_META: Record<FolksonomyStatus, { label: string; className: string }> = {
  approved: { label: '✓ Approved', className: styles.statusApproved },
  candidate: { label: '✦ Candidate (Emerging)', className: styles.statusCandidate },
  unapproved: { label: '! Unapproved Custom', className: styles.statusUnapproved },
  emerging_meta: { label: '◇ Open Descriptor', className: styles.statusMeta },
};

export function FolksonomyPage() {
  const [details, setDetails] = useState<EntryDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [sectionFilter, setSectionFilter] = useState<string>('');
  const [domainFilter, setDomainFilter] = useState<string>('');
  const [includeUnused, setIncludeUnused] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchEntries({ limit: 100, offset: 0, sort: 'newest' }, controller.signal)
      .then(async (res) => {
        const settled = await Promise.allSettled(
          res.entries.map((entry) => fetchEntry(entry.leaf_index, controller.signal)),
        );
        if (controller.signal.aborted) return;
        const loaded: EntryDetail[] = [];
        for (const r of settled) {
          if (r.status === 'fulfilled') loaded.push(r.value);
        }
        setDetails(loaded);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof SalApiError
            ? err.message
            : 'Unable to load manifests for folksonomy exploration.',
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [reloadToken]);

  const index = useMemo(() => buildFolksonomyIndex(details), [details]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return index.items.filter((item) => {
      if (!includeUnused && item.count === 0) return false;
      if (statusFilter && item.status !== statusFilter) return false;
      if (sectionFilter && item.section !== sectionFilter) return false;
      if (domainFilter) {
        const matchesOfficial = item.officialDomain === domainFilter;
        const matchesObserved = item.observedDomains.includes(domainFilter);
        if (!matchesOfficial && !matchesObserved) return false;
      }
      if (q && !item.tag.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [index.items, includeUnused, statusFilter, sectionFilter, domainFilter, search]);

  const selectedItem = useMemo(
    () => index.items.find((i) => i.key === selectedKey) ?? null,
    [index.items, selectedKey],
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Folksonomy &amp; Taxonomy Explorer</h1>
          <p className={styles.subtitle}>
            Inspect tags across every layer of uploaded manifests against the official{' '}
            <code className="mono">taxonomy-v{OFFICIAL_TAXONOMY_VERSION}.json</code> seed taxonomy —
            distinguishing approved tags, emerging <code className="mono">candidate_tags</code>,
            unapproved custom tags, and Layer 3–4 technical descriptors.
          </p>
        </div>
      </header>

      {/* Summary Strip */}
      <section className={styles.statsGrid} aria-label="Folksonomy summary">
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Official Starter Tags</span>
          <span className={`${styles.statValue} mono`}>
            {index.usedOfficialTagCount} / {index.officialTagCount}
          </span>
          <span className={styles.statHint}>active in uploaded manifests</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Emerging Candidates</span>
          <span className={`${styles.statValue} mono`}>{index.candidateCount}</span>
          <span className={styles.statHint}>proposed via candidate_tags</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Unapproved Custom</span>
          <span className={`${styles.statValue} mono`}>{index.unapprovedCount}</span>
          <span className={styles.statHint}>in taxonomy.tags outside spec</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Tech &amp; Profile Descriptors</span>
          <span className={`${styles.statValue} mono`}>{index.technicalMetaCount}</span>
          <span className={styles.statHint}>languages, platforms, interfaces, extensibility</span>
        </div>
      </section>

      {/* Official Domains Quick Filter */}
      <section className={styles.domainsStrip} aria-label="Official taxonomy domains">
        <div className={styles.domainsHeader}>
          <span className={styles.filterLabel}>Official Domains (taxonomy-v{OFFICIAL_TAXONOMY_VERSION})</span>
          {domainFilter && (
            <button
              type="button"
              className={styles.clearLinkBtn}
              onClick={() => setDomainFilter('')}
            >
              Clear domain filter
            </button>
          )}
        </div>
        <div className={styles.domainChips}>
          {OFFICIAL_DOMAINS.map((domain) => {
            const active = domainFilter === domain.id;
            return (
              <button
                key={domain.id}
                type="button"
                className={`${styles.domainChip} ${active ? styles.domainChipActive : ''}`}
                onClick={() => setDomainFilter(active ? '' : domain.id)}
                title={`${domain.description} (CPC: ${domain.cpc_references.join(', ')})`}
              >
                <span className="mono">{domain.id}</span>
                <span className={styles.domainCpc}>{domain.cpc_references[0]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filters */}
      <section className={styles.filterBar} aria-label="Filter folksonomy tags">
        <div className={styles.filterGroup}>
          <label htmlFor="folk-search" className={styles.filterLabel}>
            Search Tag
          </label>
          <input
            id="folk-search"
            type="search"
            className={styles.filterInput}
            placeholder="e.g. transparency-log, mcp…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="folk-status" className={styles.filterLabel}>
            Approval Status
          </label>
          <select
            id="folk-status"
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="approved">Approved (taxonomy-v{OFFICIAL_TAXONOMY_VERSION})</option>
            <option value="candidate">Candidate (Emerging)</option>
            <option value="unapproved">Unapproved Custom</option>
            <option value="emerging_meta">Technical &amp; Profile Descriptors</option>
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="folk-section" className={styles.filterLabel}>
            Manifest Section
          </label>
          <select
            id="folk-section"
            className={styles.filterSelect}
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
          >
            <option value="">All manifest sections</option>
            {(Object.keys(SECTION_LABELS) as ManifestSection[]).map((sec) => (
              <option key={sec} value={sec}>
                {SECTION_LABELS[sec]}
              </option>
            ))}
          </select>
        </div>

        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={includeUnused}
            onChange={(e) => setIncludeUnused(e.target.checked)}
          />
          <span>Show unused official tags ({index.officialTagCount - index.usedOfficialTagCount})</span>
        </label>
      </section>

      {error && (
        <ErrorBanner
          title="Could not load live manifests"
          message={error}
          onRetry={() => setReloadToken((n) => n + 1)}
        />
      )}

      <div className={styles.workspace}>
        <section className={styles.tagListCard} aria-label="Folksonomy tags">
          <div className={styles.listHeader}>
            <span>
              {loading
                ? 'Scanning manifests…'
                : `Showing ${filteredItems.length} tag${filteredItems.length === 1 ? '' : 's'} across ${details.length} manifest${details.length === 1 ? '' : 's'}`}
            </span>
          </div>

          {loading ? (
            <div className={styles.loadingGrid}>
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className={`skeleton ${styles.skelTag}`} />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className={styles.emptyState}>
              <p>No tags match the current filters.</p>
              {!includeUnused && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setIncludeUnused(true)}
                >
                  Include unused official starter tags
                </button>
              )}
            </div>
          ) : (
            <div className={styles.tagGrid}>
              {filteredItems.map((item) => {
                const statusInfo = STATUS_META[item.status];
                const isSelected = selectedKey === item.key;

                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`${styles.tagCard} ${isSelected ? styles.tagCardSelected : ''}`}
                    onClick={() => setSelectedKey(item.key)}
                  >
                    <div className={styles.tagCardTop}>
                      <span className={`${styles.tagName} mono`}>{item.tag}</span>
                      <span className={`${styles.countBadge} mono`}>{item.count}</span>
                    </div>
                    <div className={styles.tagCardBottom}>
                      <span className={`${styles.statusPill} ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                      <span className={`${styles.sectionTag} mono`}>{item.section}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Tag Inspector */}
        <aside className={styles.inspector} aria-label="Selected tag details">
          {selectedItem ? (
            <>
              <div className={styles.inspectorHeader}>
                <span className={`${styles.sectionTag} mono`}>
                  {SECTION_LABELS[selectedItem.section]}
                </span>
                <h2 className={`${styles.inspectorTitle} mono`}>{selectedItem.tag}</h2>
                <span
                  className={`${styles.statusPill} ${STATUS_META[selectedItem.status].className}`}
                >
                  {STATUS_META[selectedItem.status].label}
                </span>
              </div>

              <dl className={styles.inspectorMeta}>
                <div>
                  <dt>Official Domain</dt>
                  <dd className="mono">{selectedItem.officialDomain ?? 'Not in seed spec'}</dd>
                </div>
                <div>
                  <dt>Usage Count</dt>
                  <dd className="mono">
                    {selectedItem.count} {selectedItem.count === 1 ? 'manifest' : 'manifests'}
                  </dd>
                </div>
              </dl>

              <div className={styles.entriesSection}>
                <h3 className={styles.entriesTitle}>Used In Entries</h3>
                {selectedItem.entries.length === 0 ? (
                  <p className={styles.emptyInspector}>
                    Approved in <code className="mono">taxonomy-v{OFFICIAL_TAXONOMY_VERSION}</code>,
                    not yet used by any uploaded manifest.
                  </p>
                ) : (
                  <ul className={styles.entryLinks}>
                    {selectedItem.entries.map((ref) => (
                      <li key={ref.leaf_index}>
                        <Link to={`/entry/${ref.leaf_index}`} className={styles.entryLink}>
                          <span className="mono">#{ref.leaf_index}</span>
                          <span>— {ref.project_name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <p className={styles.emptyInspector}>
              Select any tag to inspect its approval status, manifest layer, and linked ledger
              entries.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
