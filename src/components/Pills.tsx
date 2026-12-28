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

export function RelationshipPill({
  relationship,
  highlighted = false,
}: {
  relationship?: string | null;
  highlighted?: boolean;
}) {
  if (!relationship) return null;
  const normalized = relationship.toLowerCase();
  const variant =
    normalized === 'independent'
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

export function VerifiedBadge({ verified, label }: { verified: boolean; label?: string }) {
  return (
    <span
      className={`${styles.pill} ${verified ? styles.ok : styles.neutral}`}
      title={verified ? 'Verified backlink to SAL entry' : 'No verified backlink detected'}
    >
      <span aria-hidden="true">{verified ? '✓' : '○'}</span>
      {label ?? (verified ? 'verified' : 'unverified')}
    </span>
  );
}
