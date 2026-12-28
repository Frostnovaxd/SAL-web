import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Layout } from '../components/Layout';
import { resolveSalConfig } from '../config';
import { ConnectPage } from '../pages/ConnectPage';

describe('Conditional VITE_SAL_GATEWAY_URL rendering', () => {
  it('omits all web-submit and login UI when VITE_SAL_GATEWAY_URL is empty', () => {
    const config = resolveSalConfig({ VITE_SAL_GATEWAY_URL: '' });

    render(
      <MemoryRouter initialEntries={['/connect']}>
        <Routes>
          <Route element={<Layout config={config} />}>
            <Route path="/connect" element={<ConnectPage config={config} />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Sign in with GitHub/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Submit via Web/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hosted Web Submission Gateway/i)).not.toBeInTheDocument();
  });

  it('renders top-nav link and Connect CTA when VITE_SAL_GATEWAY_URL is set', () => {
    const config = resolveSalConfig({
      VITE_SAL_GATEWAY_URL: 'https://submit.arflabs.dev/',
    });

    render(
      <MemoryRouter initialEntries={['/connect']}>
        <Routes>
          <Route element={<Layout config={config} />}>
            <Route path="/connect" element={<ConnectPage config={config} />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const ctaLink = screen.getByRole('link', {
      name: /Sign in with GitHub \/ Submit via Web/i,
    });
    expect(ctaLink).toBeInTheDocument();
    expect(ctaLink).toHaveAttribute('href', 'https://submit.arflabs.dev');

    const navLink = screen.getByRole('link', { name: /^Submit via Web/i });
    expect(navLink).toBeInTheDocument();
    expect(navLink).toHaveAttribute('href', 'https://submit.arflabs.dev');
  });
});
