import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { fetchEntry, fetchEntryLineage, SalApiError } from '../api/salClient';
import { BadgeEmbedBox } from '../components/BadgeEmbedBox';
import { CopyButton } from '../components/CopyButton';
import { ErrorBanner } from '../components/ErrorBanner';
import { LineageTree } from '../components/LineageTree';
import {
  BacklinkBadge,
  IndexedBadge,
  NodeTypeBadge,
  RelationshipPill,
} from '../components/Pills';
import { salConfig } from '../config';
import type { ArtifactProof, EntryDetail, LineageResponse } from '../types/sal';
import {
  formatTimestamp,
  getCheckpointUrl,
  getDataTileUrl,
  truncateMiddle,
} from '../utils/tlog';
import { NotFoundPage } from './NotFoundPage';
import styles from './EntryDetailPage.module.css';

function formatArtifactProof(proof: ArtifactProof): string | null {
  if (!proof) return null;
  if (typeof proof === 'string') return proof;
  const parts: string[] = [];
  if (proof.type && proof.hash) {
    parts.push(`${proof.type}:${proof.hash}`);
  } else if (proof.algorithm && proof.digest) {
    parts.push(`${proof.algorithm}:${proof.digest}`);
  } else if (proof.hash) {
    parts.push(String(proof.hash));
  } else if (proof.digest) {
    parts.push(String(proof.digest));
  }
  if (proof.commit) parts.push(`commit=${proof.commit}`);
  if (proof.tag) parts.push(`tag=${proof.tag}`);
  return parts.length > 0 ? parts.join(' · ') : JSON.stringify(proof);
}

export function EntryDetailPage() {
  const { leafIndex: rawParam } = useParams();
  const parsedLeaf =
    rawParam !== undefined && /^\d+$/.test(rawParam) ? Number(rawParam) : Number.NaN;
  const isValidLeaf = Number.isSafeInteger(parsedLeaf) && parsedLeaf >= 0;

  const [entry, setEntry] = useState<EntryDetail | null>(null);
  const [lineage, setLineage] = useState<LineageResponse | null>(null);
  const [lineageError, setLineageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!isValidLeaf) {
      setLoading(false);
      setNotFound(true);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError(null);
    setLineageError(null);

    Promise.allSettled([
      fetchEntry(parsedLeaf, controller.signal),
      fetchEntryLineage(parsedLeaf, controller.signal),
    ]).then(([entryResult, lineageResult]) => {
      if (controller.signal.aborted) return;

      if (entryResult.status === 'rejected') {
        const err = entryResult.reason;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof SalApiError && err.isNotFound) {
          setNotFound(true);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load entry details from SAL API.',
          );
        }
        setLoading(false);
        return;
      }

      setEntry(entryResult.value);

      if (lineageResult.status === 'fulfilled') {
        setLineage(lineageResult.value);
      } else {
        const lErr = lineageResult.reason;
        if (!(lErr instanceof DOMException && lErr.name === 'AbortError')) {
          setLineage(null);
          setLineageError(lErr instanceof Error ? lErr.message : 'Unable to fetch lineage');
        }
      }

      setLoading(false);
    });

    return () => controller.abort();
  }, [isValidLeaf, parsedLeaf, reloadToken]);

  if (notFound) {
    return (
      <NotFoundPage
        title="Entry not found"
        message={
          rawParam
            ? `No transparency log entry exists for leaf #${rawParam}.`
            : 'The requested log entry does not exist.'
        }
      />
    );
  }

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.breadcrumb}>
          <Link to="/">← Back to Explorer</Link>
        </div>
        <div className={styles.card}>
          <div className={`skeleton ${styles.skelHeading}`} />
          <div className={`skeleton ${styles.skelSub}`} />
          <div className={`skeleton ${styles.skelBlock}`} />
        </div>
      </div>
    );
  }

  if (error || !entry) {
    return (
      <div className={styles.page}>
        <div className={styles.breadcrumb}>
          <Link to="/">← Back to Explorer</Link>
        </div>
        <ErrorBanner
          title="Could not load entry"
          message={error ?? 'Entry data could not be retrieved.'}
          onRetry={() => setReloadToken((n) => n + 1)}
        />
      </div>
    );
  }

  const rawTileUrl = getDataTileUrl(salConfig.logUrl, entry.leaf_index);
  const checkpointUrl = getCheckpointUrl(salConfig.logUrl);
  const formattedProof = formatArtifactProof(entry.artifact_proof);
  const confidencePct = entry.verdict
    ? Math.max(0, Math.min(100, Math.round(entry.verdict.confidence * (entry.verdict.confidence <= 1 ? 100 : 1))))
    : 0;

  return (
    <div className={styles.page}>
      <div className={styles.breadcrumb}>
        <Link to="/">← Back to Explorer</Link>
        <span className={`${styles.breadcrumbLeaf} mono`}>Leaf #{entry.leaf_index}</span>
      </div>

      {/* Header Card */}
      <header className={styles.headerCard}>
        <div className={styles.headerTop}>
          <div className={styles.titleBlock}>
            <h1 className={styles.title}>
              <span className="mono">#{entry.leaf_index}</span> — {entry.project_name}
            </h1>
            <div className={styles.headerBadges}>
              <NodeTypeBadge nodeType={entry.node_type} />
              <IndexedBadge indexed={Boolean(entry.verdict?.relationship)} />
              <RelationshipPill
                relationship={entry.verdict?.relationship}
                nodeType={entry.node_type}
              />
              <span className={`${styles.metaChip} mono`}>{entry.domain_profile}</span>
              {entry.version && <span className={`${styles.metaChip} mono`}>v{entry.version}</span>}
              {entry.license && <span className={`${styles.metaChip} mono`}>{entry.license}</span>}
            </div>
          </div>
          {entry.submitted_at && (
            <div className={styles.submittedAt}>
              <span className={styles.metaLabel}>Logged</span>
              <span className="mono">{formatTimestamp(entry.submitted_at)}</span>
            </div>
          )}
        </div>

        {entry.metadata_update_leaf_index !== null && entry.metadata_update_leaf_index !== undefined && (
          <div className={styles.overlayCallout} role="note">
            <span>
              Mutable metadata overlaid by append-only update leaf{' '}
              <strong className="mono">#{entry.metadata_update_leaf_index}</strong>. Original
              functional claims remain immutable at leaf{' '}
              <strong className="mono">#{entry.leaf_index}</strong>.
            </span>
            <a
              href={getDataTileUrl(salConfig.logUrl, entry.metadata_update_leaf_index)}
              target="_blank"
              rel="noopener noreferrer"
              className="mono"
            >
              Inspect update tile ↗
            </a>
          </div>
        )}

        {entry.link_verifications.length > 0 && (
          <div className={styles.linksSection}>
            <div className={styles.linksHeader}>
              <span className={styles.sectionSubLabel}>Project Links &amp; Backlink Verification</span>
              {entry.last_checked_at && (
                <span className={`${styles.checkedAt} mono`}>
                  Last checked: {formatTimestamp(entry.last_checked_at)}
                </span>
              )}
            </div>
            <ul className={styles.linkList}>
              {entry.link_verifications.map((item) => (
                <li key={`${item.label}-${item.url}`} className={styles.linkRow}>
                  <div className={styles.linkLeft}>
                    <span className={styles.linkKind}>{item.label}</span>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${styles.linkUrl} mono`}
                    >
                      {item.url} ↗
                    </a>
                  </div>
                  <div className={styles.linkRight}>
                    <BacklinkBadge
                      backlinked={item.verified}
                      label={item.verified ? 'backlinked' : 'no backlink'}
                    />
                    {item.last_checked_at && item.last_checked_at !== entry.last_checked_at && (
                      <span className={`${styles.itemChecked} mono`}>
                        {formatTimestamp(item.last_checked_at)}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <div className={styles.twoCol}>
        <div className={styles.primaryCol}>
          {/* Immutable Functional Claims */}
          <section className={styles.card} aria-labelledby="claims-heading">
            <h2 id="claims-heading" className={styles.cardTitle}>
              Immutable Functional Claims
            </h2>

            <div className={styles.fieldBlock}>
              <h3 className={styles.fieldLabel}>Problem Statement</h3>
              <p className={styles.prose}>{entry.problem_statement || 'No problem statement recorded.'}</p>
            </div>

            {entry.target_user && (
              <div className={styles.fieldBlock}>
                <h3 className={styles.fieldLabel}>Target User</h3>
                <p className={styles.prose}>{entry.target_user}</p>
              </div>
            )}

            <div className={styles.fieldBlock}>
              <h3 className={styles.fieldLabel}>Functional Claims</h3>
              {entry.functional_claims.length > 0 ? (
                <ol className={styles.claimsList}>
                  {entry.functional_claims.map((claim, idx) => (
                    <li key={idx} className={styles.claimItem}>
                      {claim}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className={styles.muted}>No functional claims listed.</p>
              )}
            </div>

            {(entry.taxonomy.length > 0 || entry.cpc_codes.length > 0 || entry.tags.length > 0) && (
              <div className={styles.taxonomyGrid}>
                {entry.taxonomy.length > 0 && (
                  <div>
                    <h3 className={styles.fieldLabel}>Taxonomy</h3>
                    <div className={styles.tagRow}>
                      {entry.taxonomy.map((t) => (
                        <span key={t} className={`${styles.tag} mono`}>
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {entry.cpc_codes.length > 0 && (
                  <div>
                    <h3 className={styles.fieldLabel}>CPC Codes</h3>
                    <div className={styles.tagRow}>
                      {entry.cpc_codes.map((code) => (
                        <span key={code} className={`${styles.tag} mono`}>
                          {code}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {entry.tags.length > 0 && (
                  <div>
                    <h3 className={styles.fieldLabel}>Tags</h3>
                    <div className={styles.tagRow}>
                      {entry.tags.map((tag) => (
                        <span key={tag} className={`${styles.tag} mono`}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* AI Verdict Panel */}
          <section className={styles.card} aria-labelledby="verdict-heading">
            <div className={styles.cardHeaderRow}>
              <h2 id="verdict-heading" className={styles.cardTitle}>
                AI Classification Verdict
              </h2>
              {entry.verdict && (
                <span className={`${styles.rubricTag} mono`}>{entry.verdict.rubric_version}</span>
              )}
            </div>

            {entry.verdict ? (
              <div className={styles.verdictBody}>
                <div className={styles.verdictTop}>
                  <div className={styles.verdictMetric}>
                    <span className={styles.fieldLabel}>Relationship</span>
                    <RelationshipPill relationship={entry.verdict.relationship} highlighted />
                  </div>

                  <div className={styles.confidenceWrap}>
                    <div className={styles.confidenceHeader}>
                      <span className={styles.fieldLabel}>Confidence</span>
                      <span className="mono">{confidencePct}%</span>
                    </div>
                    <div
                      className={styles.confidenceTrack}
                      role="progressbar"
                      aria-valuenow={confidencePct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Verdict confidence"
                    >
                      <div
                        className={styles.confidenceFill}
                        style={{ width: `${confidencePct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {entry.verdict.rationale && (
                  <div className={styles.fieldBlock}>
                    <h3 className={styles.fieldLabel}>Rationale</h3>
                    <p className={styles.prose}>{entry.verdict.rationale}</p>
                  </div>
                )}

                <div className={styles.verdictPointers}>
                  {entry.verdict.parent_leaf_index !== null &&
                    entry.verdict.parent_leaf_index !== undefined && (
                      <div className={styles.pointerItem}>
                        <span className={styles.fieldLabel}>Parent Entry</span>
                        <Link
                          to={`/entry/${entry.verdict.parent_leaf_index}`}
                          className="mono"
                        >
                          Leaf #{entry.verdict.parent_leaf_index} →
                        </Link>
                      </div>
                    )}

                  {entry.verdict.verdict_leaf_index !== null &&
                    entry.verdict.verdict_leaf_index !== undefined && (
                      <div className={styles.pointerItem}>
                        <span className={styles.fieldLabel}>Verdict Leaf Pointer</span>
                        <a
                          href={getDataTileUrl(salConfig.logUrl, entry.verdict.verdict_leaf_index)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mono"
                        >
                          Leaf #{entry.verdict.verdict_leaf_index} (raw tile ↗)
                        </a>
                      </div>
                    )}
                </div>
              </div>
            ) : (
              <p className={styles.muted}>No classification verdict has been indexed for this entry yet.</p>
            )}
          </section>

          {/* Lineage Visualization */}
          <section className={styles.card} aria-labelledby="lineage-heading">
            <h2 id="lineage-heading" className={styles.cardTitle}>
              Provenance Lineage
            </h2>
            <LineageTree
              lineage={lineage}
              error={lineageError}
              fallbackCurrent={{
                leaf_index: entry.leaf_index,
                project_name: entry.project_name,
                node_type: entry.node_type,
                relationship: entry.verdict?.relationship,
                domain_profile: entry.domain_profile,
              }}
            />
          </section>
        </div>

        <aside className={styles.sideCol}>
          {/* Cryptographic Proof Summary */}
          <section className={styles.card} aria-labelledby="proof-heading">
            <h2 id="proof-heading" className={styles.cardTitle}>
              Cryptographic Proof
            </h2>

            <dl className={styles.proofList}>
              <div className={styles.proofRow}>
                <dt>Checkpoint Origin</dt>
                <dd className="mono">{entry.checkpoint_origin || salConfig.origin}</dd>
              </div>

              <div className={styles.proofRow}>
                <dt>Signer Public Key</dt>
                <dd>
                  {entry.public_key ? (
                    <div className={styles.copyInline}>
                      <code title={entry.public_key}>{truncateMiddle(entry.public_key, 12, 8)}</code>
                      <CopyButton
                        text={entry.public_key}
                        label="Copy"
                        ariaLabel="Copy signer public key"
                      />
                    </div>
                  ) : (
                    <span className={styles.muted}>Not provided</span>
                  )}
                </dd>
              </div>

              <div className={styles.proofRow}>
                <dt>Artifact Proof</dt>
                <dd>
                  {formattedProof ? (
                    <div className={styles.copyInline}>
                      <code className={styles.breakAll}>{truncateMiddle(formattedProof, 18, 12)}</code>
                      <CopyButton
                        text={formattedProof}
                        label="Copy"
                        ariaLabel="Copy artifact proof"
                      />
                    </div>
                  ) : (
                    <span className={styles.muted}>None recorded</span>
                  )}
                </dd>
              </div>
            </dl>

            <div className={styles.proofActions}>
              <a
                href={rawTileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.proofBtnPrimary}
              >
                Inspect Raw Log Tile ↗
              </a>
              <a
                href={checkpointUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.proofBtnSecondary}
              >
                Signed Checkpoint ↗
              </a>
            </div>
          </section>

          {/* Badge Embed Box */}
          <section className={styles.card} aria-labelledby="badge-heading">
            <h2 id="badge-heading" className={styles.cardTitle}>
              Badge Embed
            </h2>
            <BadgeEmbedBox leafIndex={entry.leaf_index} />
          </section>
        </aside>
      </div>
    </div>
  );
}
