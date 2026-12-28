import { salConfig } from '../config';

export interface BadgeEmbedConfig {
  siteUrl: string;
  apiUrl: string;
}

export interface BadgeEmbeds {
  badgeUrl: string;
  entryUrl: string;
  markdown: string;
  html: string;
}

export function buildBadgeEmbeds(
  leafIndex: number | string,
  config: BadgeEmbedConfig = { siteUrl: salConfig.siteUrl, apiUrl: salConfig.apiUrl },
): BadgeEmbeds {
  const siteUrl = config.siteUrl.replace(/\/+$/, '');
  const apiUrl = config.apiUrl.replace(/\/+$/, '');
  const id = String(leafIndex).trim();

  const badgeUrl = `${apiUrl}/v1/badge/${id}.svg`;
  const entryUrl = `${siteUrl}/entry/${id}`;
  const markdown = `[![SAL Status](${badgeUrl})](${entryUrl})`;
  const html = `<a href="${entryUrl}"><img src="${badgeUrl}" alt="SAL Status" /></a>`;

  return {
    badgeUrl,
    entryUrl,
    markdown,
    html,
  };
}
