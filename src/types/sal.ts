export type NodeType = 'root' | 'branch' | 'leaf' | (string & {});

export type RelationshipType =
  | 'root'
  | 'independent'
  | 'extends'
  | 'reimplements'
  | 'supersedes'
  | 'wraps'
  | 'fork'
  | 'unclassified'
  | (string & {});

export interface StatsResponse {
  total_submissions: number;
  roots: number;
  branches: number;
  leaves: number;
  verified_backlinks: number;
  pending_verdicts?: number;
  last_indexed_leaf: number;
  log_tree_size: number;
  embedding_model?: string | null;
  updated_at?: string | null;
}

export interface EntrySummary {
  leaf_index: number;
  project_name: string;
  version?: string | null;
  license?: string | null;
  node_type: NodeType;
  relationship?: RelationshipType | null;
  domain_profile: string;
  verified: boolean;
  verified_url_count?: number;
  children_count: number;
  parent_leaf_index?: number | null;
  similarity_score?: number | null;
  problem_statement?: string | null;
  submitted_at?: string | null;
  tags?: string[];
}

export interface EntriesResponse {
  entries: EntrySummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface SearchResponse {
  results: EntrySummary[];
  query: string;
  total: number;
}

export interface LinkVerification {
  url: string;
  label: string;
  verified: boolean;
  last_checked_at?: string | null;
  status_code?: number | null;
}

export interface ArtifactProofObject {
  type?: string;
  hash?: string;
  algorithm?: string;
  digest?: string;
  commit?: string;
  tag?: string;
  [key: string]: unknown;
}

export type ArtifactProof = ArtifactProofObject | string | null;

export interface Verdict {
  relationship: RelationshipType;
  confidence: number;
  rubric_version: string;
  rationale: string;
  parent_leaf_index?: number | null;
  verdict_leaf_index?: number | null;
  created_at?: string | null;
}

export interface EntryTechnical {
  languages: string[];
  platforms: string[];
  interfaces: string[];
}

export interface EntryProfileMeta {
  profile_type?: string | null;
  deployment_model?: string | null;
  data_persistence?: string | null;
  extensibility: string[];
  genre: string[];
  engine?: string | null;
}

export interface EntryDetail {
  leaf_index: number;
  project_name: string;
  version?: string | null;
  license?: string | null;
  node_type: NodeType;
  domain_profile: string;
  taxonomy_domain?: string | null;
  homepage_url?: string | null;
  repository_url?: string | null;
  canonical_urls: string[];
  link_verifications: LinkVerification[];
  last_checked_at?: string | null;
  metadata_update_leaf_index?: number | null;
  problem_statement: string;
  target_user?: string | null;
  functional_claims: string[];
  taxonomy: string[];
  cpc_codes: string[];
  tags: string[];
  candidate_tags: string[];
  technical: EntryTechnical;
  profile_meta: EntryProfileMeta;
  artifact_proof: ArtifactProof;
  public_key?: string | null;
  checkpoint_origin?: string | null;
  submitted_at?: string | null;
  verdict?: Verdict | null;
  children_count: number;
}

export interface LineageNode {
  leaf_index: number;
  project_name: string;
  node_type: NodeType;
  relationship?: RelationshipType | null;
  domain_profile?: string | null;
  verified?: boolean;
  children_count?: number;
}

export interface LineageResponse {
  current: LineageNode | null;
  ancestors: LineageNode[];
  children: LineageNode[];
}
