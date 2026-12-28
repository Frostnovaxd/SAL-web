import styles from './Pills.module.css';

export function NodeTypeBadge({ nodeType }: { nodeType: string }) {
  const normalized = nodeType.toLowerCase();
  const variant =
    normalized === 'root'
      ? styles.ok
      : normalized === 'branch'
        ? styles.info
        : normalized === 'leaf'
          ? styles.purple
          : styles.neutral;

  return <span className={`${styles.pill} ${variant}`}>{normalized}</span>;
}

export function IndexedBadge({ indexed }: { indexed: boolean }) {
  return (
    <span
      className={`${styles.pill} ${indexed ? styles.ok : styles.warn}`}
      title={
        indexed
          ? 'Indexed and classified by SAL-indexer'
          : 'Logged in SAL-log; awaiting AI verdict indexing'
      }
    >
      <span aria-hidden="true">{indexed ? '✓' : '◷'}</span>
      {indexed ? 'indexed' : 'pending verdict'}
    </span>
  );
}

export function RelationshipPill({
  relationship,
  nodeType,
  highlighted = false,
}: {
  relationship?: string | null;
  nodeType?: string | null;
  highlighted?: boolean;
}) {
  if (!relationship) return null;
  const normalized = relationship.toLowerCase();
  // Avoid repeating "root" next to a "root" node_type badge
  if (nodeType && normalized === nodeType.toLowerCase()) {
    return null;
  }

  const variant =
    normalized === 'independent' || normalized === 'root'
      ? styles.ok
      : normalized === 'extends' || normalized === 'wraps'
        ? styles.info
        : normalized === 'reimplements' || normalized === 'fork'
          ? styles.warn
          : normalized === 'supersedes'
            ? styles.purple
            : styles.neutral;

  return (
    <span className={`${styles.pill} ${variant} ${highlighted ? styles.highlighted : ''}`}>
      {normalized}
    </span>
  );
}

export function BacklinkBadge({
  backlinked,
  label,
}: {
  backlinked: boolean;
  label?: string;
}) {
  return (
    <span
      className={`${styles.pill} ${backlinked ? styles.ok : styles.neutral}`}
      title={
        backlinked
          ? 'Live SAL backlink or badge verified on project URL'
          : 'Entry is cryptographically signed in SAL-log, but no live SAL backlink or badge was detected on its project URLs yet'
      }
    >
      <span aria-hidden="true">{backlinked ? '✓' : '○'}</span>
      {label ?? (backlinked ? 'backlinked' : 'SAL badge unused')}
    </span>
  );
}

/** @deprecated Alias kept for backwards compatibility */
export const VerifiedBadge = ({
  verified,
  label,
}: {
  verified: boolean;
  label?: string;
}) => <BacklinkBadge backlinked={verified} label={label} />;
