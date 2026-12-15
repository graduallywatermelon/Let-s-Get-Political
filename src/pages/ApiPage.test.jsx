import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ApiPage from './ApiPage';

function show(at = '/api') {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <ApiPage />
    </MemoryRouter>,
  );
}

const INDEX = {
  ok: true,
  read: ['GET /api/health', 'GET /api/bills?org=&q=&status=', 'GET /api/ledger?org=&q= | /api/ledger/L-01'],
  write: ['POST /api/session {username,pass}'],
};

const HEALTH = { ok: true, db: 'lgp@localhost:3306/lgp_web', mysql: '8.0.46', bills: 11, votes: 2 };

afterEach(() => vi.unstubAllGlobals());

describe('the api page', () => {
  it('shows what the floor answered', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const body = url === '/api' ? INDEX : HEALTH;
        return { status: 200, text: async () => JSON.stringify(body) };
      }),
    );
    show();
    await waitFor(() => expect(screen.getByText('11')).toBeInTheDocument());
    expect(screen.getByTestId('api-output')).toHaveTextContent('"ok": true');
    expect(screen.getByText('GET /api/ledger?org=&q= | /api/ledger/L-01')).toBeInTheDocument();
  });

  it('runs the plain paths when you click them', async () => {
    const fetches = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        fetches.push(url);
        const body = url === '/api' ? INDEX : url === '/api/health' ? HEALTH : { bills: [{ id: 1 }] };
        return { status: 200, text: async () => JSON.stringify(body) };
      }),
    );
    show();
    await waitFor(() => expect(screen.getByText('GET /api/health')).toBeInTheDocument());
    screen.getByRole('button', { name: 'GET /api/health' }).click();
    await waitFor(() => expect(screen.getByTestId('api-output')).toHaveTextContent('8.0.46'));
    expect(fetches).toContain('/api/health');
  });

  it('says so when nothing is answering', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('down');
      }),
    );
    show();
    await waitFor(() => expect(screen.getByText(/nothing is answering/i)).toBeInTheDocument());
    expect(screen.getByTestId('api-address')).toHaveTextContent('/api');
  });
});

describe('opening an endpoint straight from the address bar', () => {
  it('shows the health answer at /api/health', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const body = url === '/api' ? INDEX : HEALTH;
        return { status: 200, text: async () => JSON.stringify(body) };
      }),
    );
    show('/api/health');
    await waitFor(() => expect(screen.getByTestId('api-output')).toHaveTextContent('8.0.46'));
    expect(screen.getByText('/api/health')).toBeInTheDocument();
  });
});
