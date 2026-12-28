import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { fetchEntries, SalApiError } from '../api/salClient';
import { ErrorBanner } from '../components/ErrorBanner';
import {
  BacklinkBadge,
  IndexedBadge,
  NodeTypeBadge,
  RelationshipPill,
} from '../components/Pills';
import type { EntrySummary } from '../types/sal';
import styles from './GraphPage.module.css';

interface PositionedNode {
  entry: EntrySummary;
  x: number;
  y: number;
  depth: number;
}

interface GraphEdge {
  from: PositionedNode;
  to: PositionedNode;
  label?: string | null;
}

const NODE_W = 236;
const NODE_H = 74;
const GAP_X = 36;
const GAP_Y = 82;
const PAD_X = 40;
const PAD_Y = 36;

function truncateLabel(text: string, maxLen = 24): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function getNodeAccentColor(nodeType: string): string {
  const n = nodeType.toLowerCase();
  if (n === 'root') return '#22c55e';
  if (n === 'branch') return '#38bdf8';
  if (n === 'leaf') return '#a855f7';
  return '#94a3b8';
}

function computeLayeredLayout(entries: EntrySummary[]) {
  const byId = new Map<number, EntrySummary>();
  for (const e of entries) byId.set(e.leaf_index, e);

  const depthCache = new Map<number, number>();
  const computeDepth = (leafIndex: number, visiting = new Set<number>()): number => {
    if (depthCache.has(leafIndex)) return depthCache.get(leafIndex)!;
    const node = byId.get(leafIndex);
    if (!node || node.parent_leaf_index === null || node.parent_leaf_index === undefined) {
      depthCache.set(leafIndex, 0);
      return 0;
    }
    if (visiting.has(leafIndex) || !byId.has(node.parent_leaf_index)) {
      depthCache.set(leafIndex, 0);
      return 0;
    }
    visiting.add(leafIndex);
    const d = computeDepth(node.parent_leaf_index, visiting) + 1;
    depthCache.set(leafIndex, d);
    return d;
  };

  const tiers = new Map<number, EntrySummary[]>();
  for (const entry of entries) {
    const d = computeDepth(entry.leaf_index);
    const list = tiers.get(d) ?? [];
    list.push(entry);
    tiers.set(d, list);
  }

  const sortedDepths = Array.from(tiers.keys()).sort((a, b) => a - b);
  let maxRowCount = 1;
  for (const d of sortedDepths) {
    const row = tiers.get(d)!;
    row.sort((a, b) => a.leaf_index - b.leaf_index);
    maxRowCount = Math.max(maxRowCount, row.length);
  }

  const canvasWidth = Math.max(
    720,
    PAD_X * 2 + maxRowCount * NODE_W + Math.max(0, maxRowCount - 1) * GAP_X,
  );
  const canvasHeight = Math.max(
    320,
    PAD_Y * 2 + sortedDepths.length * NODE_H + Math.max(0, sortedDepths.length - 1) * GAP_Y,
  );

  const positioned = new Map<number, PositionedNode>();
  sortedDepths.forEach((depth, rowIdx) => {
    const row = tiers.get(depth)!;
    const rowWidth = row.length * NODE_W + Math.max(0, row.length - 1) * GAP_X;
    const startX = (canvasWidth - rowWidth) / 2;
    const y = PAD_Y + rowIdx * (NODE_H + GAP_Y);

    row.forEach((entry, colIdx) => {
      const x = startX + colIdx * (NODE_W + GAP_X);
      positioned.set(entry.leaf_index, { entry, x, y, depth });
    });
  });

  const edges: GraphEdge[] = [];
  for (const node of positioned.values()) {
    const parentId = node.entry.parent_leaf_index;
    if (parentId !== null && parentId !== undefined && positioned.has(parentId)) {
      const rel = node.entry.relationship;
      const showLabel =
        rel && rel.toLowerCase() !== node.entry.node_type.toLowerCase() ? rel.toLowerCase() : null;
      edges.push({
        from: positioned.get(parentId)!,
        to: node,
        label: showLabel,
      });
    }
  }

  return {
    nodes: Array.from(positioned.values()),
    nodeMap: positioned,
    edges,
    width: canvasWidth,
    height: canvasHeight,
  };
}

function collectLineageIds(targetId: number, entries: EntrySummary[]): Set<number> {
  const byId = new Map<number, EntrySummary>();
  const childrenMap = new Map<number, number[]>();
  for (const e of entries) {
    byId.set(e.leaf_index, e);
    if (e.parent_leaf_index !== null && e.parent_leaf_index !== undefined) {
      const list = childrenMap.get(e.parent_leaf_index) ?? [];
      list.push(e.leaf_index);
      childrenMap.set(e.parent_leaf_index, list);
    }
  }

  const related = new Set<number>([targetId]);

  // Walk ancestors
  let cursor = byId.get(targetId);
  while (cursor && cursor.parent_leaf_index !== null && cursor.parent_leaf_index !== undefined) {
    if (related.has(cursor.parent_leaf_index)) break;
    related.add(cursor.parent_leaf_index);
    cursor = byId.get(cursor.parent_leaf_index);
  }

  // Walk descendants (BFS)
  const queue = [targetId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const childId of childrenMap.get(id) ?? []) {
      if (!related.has(childId)) {
        related.add(childId);
        queue.push(childId);
      }
    }
  }

  return related;
}

export function GraphPage() {
  const [entries, setEntries] = useState<EntrySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [search, setSearch] = useState('');
  const [nodeTypeFilter, setNodeTypeFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [backlinkFilter, setBacklinkFilter] = useState('');
  const [connectedOnly, setConnectedOnly] = useState(false);

  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchEntries({ limit: 200, offset: 0, sort: 'oldest' }, controller.signal)
      .then((res) => {
        setEntries(res.entries);
        if (res.entries.length > 0) {
          setSelectedId((prev) => prev ?? res.entries[0].leaf_index);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof SalApiError
            ? err.message
            : 'Unable to load entries for graph visualization.',
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [reloadToken]);

  const availableDomains = useMemo(() => {
    return Array.from(new Set(entries.map((e) => e.domain_profile))).sort();
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hasChild = new Set<number>();
    for (const e of entries) {
      if (e.parent_leaf_index !== null && e.parent_leaf_index !== undefined) {
        hasChild.add(e.parent_leaf_index);
      }
    }

    return entries.filter((entry) => {
      if (nodeTypeFilter && entry.node_type.toLowerCase() !== nodeTypeFilter) return false;
      if (domainFilter && entry.domain_profile !== domainFilter) return false;
      if (backlinkFilter === 'true' && !entry.verified) return false;
      if (backlinkFilter === 'false' && entry.verified) return false;
      if (connectedOnly) {
        const isConnected =
          (entry.parent_leaf_index !== null && entry.parent_leaf_index !== undefined) ||
          hasChild.has(entry.leaf_index) ||
          entry.children_count > 0;
        if (!isConnected) return false;
      }
      if (q) {
        const haystack = `#${entry.leaf_index} ${entry.project_name} ${entry.domain_profile}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [entries, search, nodeTypeFilter, domainFilter, backlinkFilter, connectedOnly]);

  const layout = useMemo(() => computeLayeredLayout(filteredEntries), [filteredEntries]);

  const activeFocusId = hoveredId ?? selectedId;
  const highlightedIds = useMemo(() => {
    if (activeFocusId === null) return null;
    if (!layout.nodeMap.has(activeFocusId)) return null;
    return collectLineageIds(activeFocusId, filteredEntries);
  }, [activeFocusId, filteredEntries, layout.nodeMap]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.leaf_index === selectedId) ?? null,
    [entries, selectedId],
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Provenance Graph</h1>
          <p className={styles.subtitle}>
            Interactive lineage graph of Software Authenticity Ledger submissions. Click any node to
            inspect its metadata or highlight connected ancestors and descendants.
          </p>
        </div>
        <div className={styles.zoomControls} aria-label="Graph zoom controls">
          <button
            type="button"
            className={styles.zoomBtn}
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className={`${styles.zoomBtn} mono`}
            onClick={() => setZoom(1)}
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className={styles.zoomBtn}
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
          >
            +
          </button>
        </div>
      </header>

      <section className={styles.filterBar} aria-label="Graph filters">
        <div className={styles.filterGroup}>
          <label htmlFor="graph-search" className={styles.filterLabel}>
            Find Node
          </label>
          <input
            id="graph-search"
            type="search"
            className={styles.filterInput}
            placeholder="Filter by #leaf or project…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="graph-node-type" className={styles.filterLabel}>
            Node Type
          </label>
          <select
            id="graph-node-type"
            className={styles.filterSelect}
            value={nodeTypeFilter}
            onChange={(e) => setNodeTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            <option value="root">Root</option>
            <option value="branch">Branch</option>
            <option value="leaf">Leaf</option>
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="graph-domain" className={styles.filterLabel}>
            Domain Profile
          </label>
          <select
            id="graph-domain"
            className={styles.filterSelect}
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
          >
            <option value="">All profiles</option>
            {availableDomains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="graph-backlink" className={styles.filterLabel}>
            Backlink
          </label>
          <select
            id="graph-backlink"
            className={styles.filterSelect}
            value={backlinkFilter}
            onChange={(e) => setBacklinkFilter(e.target.value)}
          >
            <option value="">Any status</option>
            <option value="true">Backlinked</option>
            <option value="false">SAL badge unused</option>
          </select>
        </div>

        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={connectedOnly}
            onChange={(e) => setConnectedOnly(e.target.checked)}
          />
          <span>Connected lineage only</span>
        </label>
      </section>

      {error && (
        <ErrorBanner
          title="Could not load graph data"
          message={error}
          onRetry={() => setReloadToken((n) => n + 1)}
        />
      )}

      <div className={styles.workspace}>
        <div className={styles.canvasCard}>
          <div className={styles.canvasHeader}>
            <span className="mono">
              {loading
                ? 'Loading graph…'
                : `${layout.nodes.length} node${layout.nodes.length === 1 ? '' : 's'} · ${layout.edges.length} edge${layout.edges.length === 1 ? '' : 's'}`}
            </span>
            <div className={styles.legend}>
              <span className={styles.legendItem}>
                <span className={styles.swatch} style={{ background: '#22c55e' }} /> Root
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch} style={{ background: '#38bdf8' }} /> Branch
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch} style={{ background: '#a855f7' }} /> Leaf
              </span>
            </div>
          </div>

          <div className={styles.canvasScroll}>
            {loading ? (
              <div className={styles.loadingBox}>
                <div className={`skeleton ${styles.skelCanvas}`} />
              </div>
            ) : layout.nodes.length === 0 ? (
              <div className={styles.emptyBox}>
                <p>No nodes match the active graph filters.</p>
                {(search || nodeTypeFilter || domainFilter || backlinkFilter || connectedOnly) && (
                  <button
                    type="button"
                    className={styles.resetBtn}
                    onClick={() => {
                      setSearch('');
                      setNodeTypeFilter('');
                      setDomainFilter('');
                      setBacklinkFilter('');
                      setConnectedOnly(false);
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <svg
                className={styles.svg}
                width={layout.width * zoom}
                height={layout.height * zoom}
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                role="img"
                aria-label="SAL provenance lineage graph"
              >
                <defs>
                  <marker
                    id="sal-arrow"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--border-strong)" />
                  </marker>
                  <marker
                    id="sal-arrow-active"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
                  </marker>
                </defs>

                {/* Edges */}
                {layout.edges.map((edge) => {
                  const x1 = edge.from.x + NODE_W / 2;
                  const y1 = edge.from.y + NODE_H;
                  const x2 = edge.to.x + NODE_W / 2;
                  const y2 = edge.to.y;
                  const midY = (y1 + y2) / 2;
                  const isHighlighted =
                    highlightedIds !== null &&
                    highlightedIds.has(edge.from.entry.leaf_index) &&
                    highlightedIds.has(edge.to.entry.leaf_index);

                  return (
                    <g
                      key={`${edge.from.entry.leaf_index}-${edge.to.entry.leaf_index}`}
                      opacity={highlightedIds && !isHighlighted ? 0.25 : 1}
                    >
                      <path
                        d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2 - 2}`}
                        fill="none"
                        stroke={isHighlighted ? 'var(--accent)' : 'var(--border-strong)'}
                        strokeWidth={isHighlighted ? 2.2 : 1.5}
                        markerEnd={isHighlighted ? 'url(#sal-arrow-active)' : 'url(#sal-arrow)'}
                      />
                      {edge.label && (
                        <text
                          x={(x1 + x2) / 2}
                          y={midY - 4}
                          textAnchor="middle"
                          className={styles.edgeLabel}
                        >
                          {edge.label}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Nodes */}
                {layout.nodes.map((node) => {
                  const { entry, x, y } = node;
                  const isSelected = selectedId === entry.leaf_index;
                  const isDimmed =
                    highlightedIds !== null && !highlightedIds.has(entry.leaf_index);
                  const accent = getNodeAccentColor(entry.node_type);

                  return (
                    <g
                      key={entry.leaf_index}
                      transform={`translate(${x}, ${y})`}
                      className={styles.nodeGroup}
                      opacity={isDimmed ? 0.35 : 1}
                      onClick={() => setSelectedId(entry.leaf_index)}
                      onMouseEnter={() => setHoveredId(entry.leaf_index)}
                      onMouseLeave={() => setHoveredId(null)}
                      role="button"
                      tabIndex={0}
                      aria-label={`Leaf #${entry.leaf_index} — ${entry.project_name}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(entry.leaf_index);
                        }
                      }}
                    >
                      <rect
                        width={NODE_W}
                        height={NODE_H}
                        rx={8}
                        fill="var(--bg-surface)"
                        stroke={isSelected ? 'var(--accent)' : 'var(--border-default)'}
                        strokeWidth={isSelected ? 2.2 : 1.2}
                      />
                      <rect x={0} y={0} width={5} height={NODE_H} rx={2} fill={accent} />
                      <text x={14} y={24} className={styles.nodeTitle}>
                        #{entry.leaf_index} — {truncateLabel(entry.project_name, 22)}
                      </text>
                      <text x={14} y={44} className={styles.nodeMeta}>
                        {entry.node_type.toLowerCase()} · {entry.domain_profile}
                      </text>
                      <text x={14} y={62} className={styles.nodeStatus}>
                        {entry.relationship ? '✓ indexed' : '◷ pending'} ·{' '}
                        {entry.verified ? '✓ backlinked' : '○ badge unused'}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>

        {/* Selected Node Inspector */}
        <aside className={styles.inspector} aria-label="Selected node details">
          {selectedEntry ? (
            <>
              <div className={styles.inspectorHeader}>
                <span className={`${styles.inspectorLeaf} mono`}>
                  Leaf #{selectedEntry.leaf_index}
                </span>
                <h2 className={styles.inspectorTitle}>
                  #{selectedEntry.leaf_index} — {selectedEntry.project_name}
                </h2>
                <div className={styles.inspectorPills}>
                  <NodeTypeBadge nodeType={selectedEntry.node_type} />
                  <IndexedBadge indexed={Boolean(selectedEntry.relationship)} />
                  <RelationshipPill
                    relationship={selectedEntry.relationship}
                    nodeType={selectedEntry.node_type}
                  />
                  <BacklinkBadge backlinked={selectedEntry.verified} />
                </div>
              </div>

              {selectedEntry.problem_statement && (
                <p className={styles.inspectorProse}>{selectedEntry.problem_statement}</p>
              )}

              <dl className={styles.inspectorMeta}>
                <div>
                  <dt>Domain Profile</dt>
                  <dd className="mono">{selectedEntry.domain_profile}</dd>
                </div>
                {selectedEntry.license && (
                  <div>
                    <dt>License</dt>
                    <dd className="mono">{selectedEntry.license}</dd>
                  </div>
                )}
                <div>
                  <dt>Parent</dt>
                  <dd className="mono">
                    {selectedEntry.parent_leaf_index !== null &&
                    selectedEntry.parent_leaf_index !== undefined ? (
                      <button
                        type="button"
                        className={styles.inlineLinkBtn}
                        onClick={() => setSelectedId(selectedEntry.parent_leaf_index!)}
                      >
                        Leaf #{selectedEntry.parent_leaf_index}
                      </button>
                    ) : (
                      'None (Root)'
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Direct Children</dt>
                  <dd className="mono">{selectedEntry.children_count}</dd>
                </div>
              </dl>

              <Link to={`/entry/${selectedEntry.leaf_index}`} className={styles.openEntryBtn}>
                Open Full Entry →
              </Link>
            </>
          ) : (
            <p className={styles.emptyInspector}>
              Select a node in the graph to inspect its metadata and provenance links.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
