import { useState } from 'react';
import { salConfig, type SalConfig } from '../config';
import { buildBadgeEmbeds } from '../utils/badge';
import { CopyButton } from './CopyButton';
import styles from './BadgeEmbedBox.module.css';

interface BadgeEmbedBoxProps {
  leafIndex: number;
  config?: Pick<SalConfig, 'siteUrl' | 'apiUrl'>;
}

export function BadgeEmbedBox({
  leafIndex,
  config = { siteUrl: salConfig.siteUrl, apiUrl: salConfig.apiUrl },
}: BadgeEmbedBoxProps) {
  const [imgError, setImgError] = useState(false);
  const embeds = buildBadgeEmbeds(leafIndex, config);

  return (
    <div className={styles.box}>
      <div className={styles.previewRow}>
        <span className={styles.previewLabel}>Live SVG Preview</span>
        {imgError ? (
          <span className={`${styles.fallback} mono`}>Badge SVG unavailable</span>
        ) : (
          <img
            src={embeds.badgeUrl}
            alt="SAL Status"
            className={styles.badgeImg}
            onError={() => setImgError(true)}
          />
        )}
      </div>

      <div className={styles.snippetBlock}>
        <div className={styles.snippetHeader}>
          <span className={styles.snippetLabel}>Markdown</span>
          <CopyButton
            text={embeds.markdown}
            label="Copy Markdown"
            ariaLabel="Copy Markdown badge embed"
          />
        </div>
        <pre className={styles.code}>
          <code>{embeds.markdown}</code>
        </pre>
      </div>

      <div className={styles.snippetBlock}>
        <div className={styles.snippetHeader}>
          <span className={styles.snippetLabel}>HTML</span>
          <CopyButton text={embeds.html} label="Copy HTML" ariaLabel="Copy HTML badge embed" />
        </div>
        <pre className={styles.code}>
          <code>{embeds.html}</code>
        </pre>
      </div>
    </div>
  );
}
