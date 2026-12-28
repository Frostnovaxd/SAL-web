import { Link } from 'react-router';
import type { LineageNode, LineageResponse } from '../types/sal';
import { NodeTypeBadge, RelationshipPill } from './Pills';
import styles from './LineageTree.module.css';

interface LineageTreeProps {
  lineage: LineageResponse | null;
  fallbackCurrent: LineageNode;
  error?: string | null;
}

export function LineageTree({ lineage, fallbackCurrent, error }: LineageTreeProps) {
  if (error) {
    return (
      <div className={styles.notice}>
        Lineage graph unavailable: {error}
      </div>
    );
  }

  const ancestors = lineage?.ancestors ?? [];
  const current = lineage?.current ?? fallbackCurrent;
  const children = lineage?.children ?? [];

  return (
    <div className={styles.tree} role="tree" aria-label="Provenance lineage">
      {ancestors.length > 0 && (
        <div className={styles.section}>
          <div className={styles.sectionLabel}>Ancestors ({ancestors.length})</div>
          <ol className={styles.ancestorChain}>
            {ancestors.map((node, index) => (
              <li key={node.leaf_index} className={styles.chainItem}>
                <Link to={`/entry/${node.leaf_index}`} className={styles.nodeCard}>
                  <span className={`${styles.leafNum} mono`}>#{node.leaf_index}</span>
                  <span className={styles.nodeName}>{node.project_name}</span>
                  <NodeTypeBadge nodeType={node.node_type} />
                  <RelationshipPill relationship={node.relationship} nodeType={node.node_type} />
                </Link>
                <div className={styles.connectorDown} aria-hidden="true">
                  {index < ancestors.length - 1 ? '↓' : '↓'}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className={styles.section}>
        <div className={styles.sectionLabel}>Current Entry</div>
        <div className={`${styles.nodeCard} ${styles.currentNode}`} aria-current="page">
          <span className={`${styles.leafNum} mono`}>#{current.leaf_index}</span>
          <span className={styles.nodeName}>{current.project_name}</span>
          <NodeTypeBadge nodeType={current.node_type} />
          <RelationshipPill relationship={current.relationship} nodeType={current.node_type} />
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.sectionLabel}>Direct Children ({children.length})</div>
        {children.length === 0 ? (
          <p className={styles.emptyChildren}>No direct descendants recorded in the log yet.</p>
        ) : (
          <ul className={styles.childrenList}>
            {children.map((child) => (
              <li key={child.leaf_index} className={styles.childItem}>
                <Link to={`/entry/${child.leaf_index}`} className={styles.nodeCard}>
                  <span className={`${styles.leafNum} mono`}>#{child.leaf_index}</span>
                  <span className={styles.nodeName}>{child.project_name}</span>
                  <NodeTypeBadge nodeType={child.node_type} />
                  <RelationshipPill relationship={child.relationship} nodeType={child.node_type} />
                  {typeof child.children_count === 'number' && child.children_count > 0 && (
                    <span className={`${styles.subCount} mono`}>+{child.children_count}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
