import { Link } from 'react-router';
import styles from './NotFoundPage.module.css';

interface NotFoundPageProps {
  title?: string;
  message?: string;
}

export function NotFoundPage({
  title = 'Page not found',
  message = 'The route or transparency log entry you requested could not be found.',
}: NotFoundPageProps) {
  return (
    <section className={styles.container} aria-labelledby="not-found-title">
      <div className={`${styles.code} mono`}>404</div>
      <h1 id="not-found-title" className={styles.title}>
        {title}
      </h1>
      <p className={styles.message}>{message}</p>
      <div className={styles.actions}>
        <Link to="/" className={styles.primaryLink}>
          Return to Explorer
        </Link>
        <Link to="/connect" className={styles.secondaryLink}>
          CLI &amp; MCP Setup
        </Link>
      </div>
    </section>
  );
}
