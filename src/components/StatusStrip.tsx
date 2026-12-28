import { salConfig } from '../config';
import type { StatsResponse } from '../types/sal';
import { getCheckpointUrl } from '../utils/tlog';
import styles from './StatusStrip.module.css';

interface StatusStripProps {
  stats: StatsResponse | null;
  loading: boolean;
  error: string | null;
}

export function StatusStrip({ stats, loading, error }: StatusStripProps) {
  const checkpointUrl = getCheckpointUrl(salConfig.logUrl);

  if (loading) {
    return (
      <section className={styles.strip} aria-label="Log status loading">
        <div className={styles.grid}>
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className={styles.cell}>
              <div className={`skeleton ${styles.skelLabel}`} />
              <div className={`skeleton ${styles.skelValue}`} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (error || !stats) {
    return (
      <section className={styles.strip} aria-label="Log status unavailable">
        <div className={styles.errorRow}>
          <span className={styles.errorText}>
            Live stats unavailable{error ? ` (${error})` : ''}
          </span>
          <a
            href={checkpointUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.checkpointLink}
          >
            Inspect Checkpoint ↗
          </a>
        </div>
      </section>
    );
  }

  const indexedCount = stats.last_indexed_leaf + 1;
  const lag = Math.max(0, stats.log_tree_size - indexedCount);
  const isCaughtUp = lag === 0;

  return (
    <section className={styles.strip} aria-label="Transparency log live status">
      <div className={styles.grid}>
        <div className={styles.cell}>
          <span className={styles.label}>Total Submissions</span>
          <span className={`${styles.value} mono`}>{stats.total_submissions.toLocaleString()}</span>
        </div>

        <div className={styles.cell}>
          <span className={styles.label}>Roots / Branches / Leaves</span>
          <span className={`${styles.value} mono`}>
            {stats.roots.toLocaleString()}
            <span className={styles.slash}> / </span>
            {stats.branches.toLocaleString()}
            <span className={styles.slash}> / </span>
            {stats.leaves.toLocaleString()}
          </span>
        </div>

        <div className={styles.cell}>
          <span className={styles.label}>Verified Backlinks</span>
          <span className={`${styles.value} mono`}>{stats.verified_backlinks.toLocaleString()}</span>
        </div>

        <div className={styles.cell}>
          <span className={styles.label}>Indexer Sync</span>
          <div className={styles.syncRow}>
            <span className={`${styles.syncPill} ${isCaughtUp ? styles.caughtUp : styles.lagging}`}>
              <span className={styles.dot} aria-hidden="true" />
              {isCaughtUp ? 'Caught up' : `Lagging by ${lag.toLocaleString()}`}
            </span>
            <a
              href={checkpointUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.checkpointLink} mono`}
              title="Open raw C2SP checkpoint on SAL-log"
            >
              {indexedCount.toLocaleString()}/{stats.log_tree_size.toLocaleString()} ↗
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
