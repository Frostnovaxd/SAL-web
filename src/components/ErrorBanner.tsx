import styles from './ErrorBanner.module.css';

interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ title = 'Request failed', message, onRetry }: ErrorBannerProps) {
  return (
    <div className={styles.banner} role="alert">
      <div className={styles.content}>
        <strong className={styles.title}>{title}</strong>
        <p className={styles.message}>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className={styles.retryButton} onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
