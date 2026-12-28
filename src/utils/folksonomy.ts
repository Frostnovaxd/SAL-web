import taxonomySpec from '../../schemas/taxonomy-v0.1.json';
import type { EntryDetail } from '../types/sal';

export type FolksonomyStatus = 'approved' | 'candidate' | 'unapproved' | 'emerging_meta';

export type ManifestSection =
  | 'taxonomy.tags'
  | 'taxonomy.candidate_tags'
  | 'technical.languages'
  | 'technical.platforms'
  | 'technical.interfaces'
  | 'domain_profile.extensibility'
  | 'domain_profile.genre';

export interface FolksonomyEntryRef {
  leaf_index: number;
  project_name: string;
}

export interface FolksonomyTagItem {
  key: string;
  tag: string;
  section: ManifestSection;
  status: FolksonomyStatus;
  officialDomain: string | null;
  observedDomains: string[];
  entries: FolksonomyEntryRef[];
  count: number;
}

export interface OfficialDomainInfo {
  id: string;
  name: string;
  description: string;
  cpc_references: string[];
  starter_tags: string[];
}

export const OFFICIAL_TAXONOMY_VERSION = taxonomySpec.taxonomy_version;
export const OFFICIAL_DOMAINS: OfficialDomainInfo[] = taxonomySpec.domains;

export function buildFolksonomyIndex(entries: EntryDetail[]): {
  items: FolksonomyTagItem[];
  officialTagCount: number;
  usedOfficialTagCount: number;
  candidateCount: number;
  unapprovedCount: number;
  technicalMetaCount: number;
} {
  // Map each official starter_tag -> its domain id
  const officialTagDomain = new Map<string, string>();
  for (const domain of OFFICIAL_DOMAINS) {
    for (const tag of domain.starter_tags) {
      if (!officialTagDomain.has(tag)) {
        officialTagDomain.set(tag, domain.id);
      }
    }
  }

  const itemMap = new Map<string, FolksonomyTagItem>();

  // Seed all official starter tags under taxonomy.tags with count 0
  for (const domain of OFFICIAL_DOMAINS) {
    for (const tag of domain.starter_tags) {
      const key = `taxonomy.tags::${tag}`;
      if (!itemMap.has(key)) {
        itemMap.set(key, {
          key,
          tag,
          section: 'taxonomy.tags',
          status: 'approved',
          officialDomain: domain.id,
          observedDomains: [],
          entries: [],
          count: 0,
        });
      }
    }
  }

  const record = (
    rawTag: string,
    section: ManifestSection,
    entry: EntryDetail,
    statusOverride?: FolksonomyStatus,
  ) => {
    const tag = rawTag.trim();
    if (!tag) return;
    const key = `${section}::${tag.toLowerCase()}`;
    const existing = itemMap.get(key);
    const domain = entry.taxonomy_domain ?? entry.domain_profile;

    if (existing) {
      if (!existing.entries.some((e) => e.leaf_index === entry.leaf_index)) {
        existing.entries.push({ leaf_index: entry.leaf_index, project_name: entry.project_name });
        existing.count = existing.entries.length;
      }
      if (domain && !existing.observedDomains.includes(domain)) {
        existing.observedDomains.push(domain);
      }
      return;
    }

    const officialDomain = officialTagDomain.get(tag.toLowerCase()) ?? null;
    const status: FolksonomyStatus =
      statusOverride ??
      (section === 'taxonomy.tags'
        ? officialDomain
          ? 'approved'
          : 'unapproved'
        : section === 'taxonomy.candidate_tags'
          ? 'candidate'
          : 'emerging_meta');

    itemMap.set(key, {
      key,
      tag,
      section,
      status,
      officialDomain,
      observedDomains: domain ? [domain] : [],
      entries: [{ leaf_index: entry.leaf_index, project_name: entry.project_name }],
      count: 1,
    });
  };

  for (const entry of entries) {
    for (const tag of entry.tags) {
      record(tag, 'taxonomy.tags', entry);
    }
    for (const tag of entry.candidate_tags) {
      record(tag, 'taxonomy.candidate_tags', entry, 'candidate');
    }
    for (const lang of entry.technical.languages) {
      record(lang, 'technical.languages', entry, 'emerging_meta');
    }
    for (const platform of entry.technical.platforms) {
      record(platform, 'technical.platforms', entry, 'emerging_meta');
    }
    for (const iface of entry.technical.interfaces) {
      record(iface, 'technical.interfaces', entry, 'emerging_meta');
    }
    for (const ext of entry.profile_meta.extensibility) {
      record(ext, 'domain_profile.extensibility', entry, 'emerging_meta');
    }
    for (const genre of entry.profile_meta.genre) {
      record(genre, 'domain_profile.genre', entry, 'emerging_meta');
    }
  }

  const items = Array.from(itemMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.tag.localeCompare(b.tag);
  });

  const usedOfficialTagCount = items.filter(
    (i) => i.status === 'approved' && i.count > 0,
  ).length;
  const candidateCount = items.filter((i) => i.status === 'candidate').length;
  const unapprovedCount = items.filter((i) => i.status === 'unapproved').length;
  const technicalMetaCount = items.filter((i) => i.status === 'emerging_meta').length;

  return {
    items,
    officialTagCount: officialTagDomain.size,
    usedOfficialTagCount,
    candidateCount,
    unapprovedCount,
    technicalMetaCount,
  };
}
