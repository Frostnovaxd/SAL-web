import { useState } from 'react';
import { CopyButton } from '../components/CopyButton';
import { salConfig, type SalConfig } from '../config';
import {
  SAMPLE_DRAFT_MANIFEST,
  validateDraftManifest,
  type ManifestValidationResult,
} from '../utils/manifestValidator';
import styles from './ConnectPage.module.css';

interface ConnectPageProps {
  config?: SalConfig;
}

export function ConnectPage({ config = salConfig }: ConnectPageProps) {
  const [draftJson, setDraftJson] = useState('');
  const [validation, setValidation] = useState<ManifestValidationResult | null>(null);

  const hostedMcpSnippet = JSON.stringify(
    {
      mcpServers: {
        'sal-readonly': {
          url: config.mcpUrl,
        },
      },
    },
    null,
    2,
  );

  const localStdioMcpSnippet = JSON.stringify(
    {
      mcpServers: {
        'sal-local': {
          command: 'sal-mcp',
          args: ['--stdio'],
          env: {
            SAL_MCP_ENABLE_SUBMIT: 'true',
            SAL_API_URL: config.apiUrl,
            SAL_LOG_URL: config.logUrl,
          },
        },
      },
    },
    null,
    2,
  );

  const cliSubmitSnippet = `# Submit a new immutable software art manifest (signed locally)
sal submit \\
  --manifest ./sal-manifest.json \\
  --log-url ${config.logUrl}`;

  const cliUpdateSnippet = `# Append a mutable metadata overlay for an existing leaf index
sal update \\
  --leaf-index 42 \\
  --homepage https://example.org \\
  --repository https://github.com/example/project \\
  --log-url ${config.logUrl}`;

  const handleValidate = () => {
    setValidation(validateDraftManifest(draftJson, config.logUrl));
  };

  const handleLoadSample = () => {
    setDraftJson(SAMPLE_DRAFT_MANIFEST);
    setValidation(validateDraftManifest(SAMPLE_DRAFT_MANIFEST, config.logUrl));
  };

  const hasGateway = Boolean(config.gatewayUrl);

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <h1 className={styles.title}>Connect, Query &amp; Submit</h1>
        <p className={styles.subtitle}>
          <span className="mono">SAL-web</span> is a strictly read-only browser portal. All
          cryptographic signing and transparency log submissions happen locally on your device using{' '}
          <span className="mono">sal-cli</span> or a local stdio MCP server.
        </p>
      </header>

      {hasGateway && (
        <section className={styles.gatewayBanner} aria-label="Web submission gateway">
          <div className={styles.gatewayText}>
            <h2 className={styles.gatewayTitle}>Hosted Web Submission Gateway</h2>
            <p className={styles.gatewayDesc}>
              Prefer submitting from the browser? Continue to the configured external submission
              gateway.
            </p>
          </div>
          <a
            href={config.gatewayUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.gatewayCta}
          >
            Sign in with GitHub / Submit via Web ↗
          </a>
        </section>
      )}

      <div className={styles.grid}>
        {/* Hosted Read-Only MCP */}
        <section className={styles.card} aria-labelledby="hosted-mcp-heading">
          <div className={styles.cardHeader}>
            <div>
              <h2 id="hosted-mcp-heading" className={styles.cardTitle}>
                Hosted MCP (Read-Only)
              </h2>
              <p className={styles.cardDesc}>
                Connect AI assistants and IDE agents to the public read-only{' '}
                <span className="mono">SAL-mcp</span> endpoint for semantic prior-art search and
                lineage inspection.
              </p>
            </div>
            <CopyButton
              text={hostedMcpSnippet}
              label="Copy JSON"
              ariaLabel="Copy hosted MCP JSON config"
            />
          </div>
          <pre className={styles.code}>
            <code>{hostedMcpSnippet}</code>
          </pre>
          <div className={styles.endpointNote}>
            Endpoint: <code className="mono">{config.mcpUrl}</code>
          </div>
        </section>

        {/* Local Stdio MCP */}
        <section className={styles.card} aria-labelledby="local-mcp-heading">
          <div className={styles.cardHeader}>
            <div>
              <h2 id="local-mcp-heading" className={styles.cardTitle}>
                Local stdio MCP (On-Device Signing)
              </h2>
              <p className={styles.cardDesc}>
                Run <span className="mono">sal-mcp</span> locally over stdio to enable submissions.
                Signing keys remain strictly on your local filesystem and are never transmitted to
                any web server or remote MCP host.
              </p>
            </div>
            <CopyButton
              text={localStdioMcpSnippet}
              label="Copy JSON"
              ariaLabel="Copy local stdio MCP JSON config"
            />
          </div>
          <pre className={styles.code}>
            <code>{localStdioMcpSnippet}</code>
          </pre>
        </section>
      </div>

      {/* sal-cli Quickstart */}
      <section className={styles.card} aria-labelledby="cli-heading">
        <h2 id="cli-heading" className={styles.cardTitle}>
          sal-cli Quickstart
        </h2>
        <p className={styles.cardDesc}>
          Submit manifests or append metadata updates directly to{' '}
          <code className="mono">{config.logUrl}</code> with your local Ed25519 keypair.
        </p>

        <div className={styles.cliPair}>
          <div className={styles.snippetBox}>
            <div className={styles.snippetHeader}>
              <span className={styles.snippetLabel}>Submit New Entry</span>
              <CopyButton
                text={cliSubmitSnippet}
                label="Copy command"
                ariaLabel="Copy sal submit command"
              />
            </div>
            <pre className={styles.code}>
              <code>{cliSubmitSnippet}</code>
            </pre>
          </div>

          <div className={styles.snippetBox}>
            <div className={styles.snippetHeader}>
              <span className={styles.snippetLabel}>Append Metadata Update</span>
              <CopyButton
                text={cliUpdateSnippet}
                label="Copy command"
                ariaLabel="Copy sal update command"
              />
            </div>
            <pre className={styles.code}>
              <code>{cliUpdateSnippet}</code>
            </pre>
          </div>
        </div>
      </section>

      {/* Client-Side Draft Manifest Validator */}
      <section className={styles.card} aria-labelledby="validator-heading">
        <div className={styles.cardHeader}>
          <div>
            <h2 id="validator-heading" className={styles.cardTitle}>
              Draft Manifest Validator (Offline / Client-Side)
            </h2>
            <p className={styles.cardDesc}>
              Paste a draft <span className="mono">manifest-v0.1</span> JSON document to check
              required fields locally in your browser and generate a ready-to-run{' '}
              <span className="mono">sal submit</span> command. Nothing is uploaded.
            </p>
          </div>
          <button type="button" className={styles.secondaryBtn} onClick={handleLoadSample}>
            Load Sample
          </button>
        </div>

        <label htmlFor="draft-manifest-input" className="sr-only">
          Draft manifest JSON
        </label>
        <textarea
          id="draft-manifest-input"
          className={`${styles.textarea} mono`}
          rows={11}
          placeholder='{\n  "schema_version": "0.1",\n  "project_name": "...",\n  ...\n}'
          value={draftJson}
          onChange={(e) => setDraftJson(e.target.value)}
          spellCheck={false}
        />

        <div className={styles.validatorActions}>
          <button type="button" className={styles.primaryBtn} onClick={handleValidate}>
            Validate Manifest
          </button>
          {draftJson && (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                setDraftJson('');
                setValidation(null);
              }}
            >
              Clear
            </button>
          )}
        </div>

        {validation && (
          <div
            className={`${styles.validationResult} ${validation.valid ? styles.validBox : styles.invalidBox}`}
            role="status"
          >
            {validation.valid ? (
              <>
                <div className={styles.validHeader}>
                  <strong>✓ Manifest structure is valid (schema v0.1)</strong>
                  {validation.cliCommand && (
                    <CopyButton
                      text={validation.cliCommand}
                      label="Copy sal submit"
                      ariaLabel="Copy generated sal submit command"
                    />
                  )}
                </div>
                {validation.cliCommand && (
                  <pre className={styles.code}>
                    <code>{validation.cliCommand}</code>
                  </pre>
                )}
              </>
            ) : (
              <>
                <strong>Validation found {validation.issues.length} issue(s):</strong>
                <ul className={styles.issueList}>
                  {validation.issues.map((issue, idx) => (
                    <li key={idx}>
                      <code className="mono">{issue.field}</code>: {issue.message}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
