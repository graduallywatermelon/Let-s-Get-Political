import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import FeatureBar from './FeatureBar';
import { FloorProvider } from '../../store/FloorContext';
import { SEAT_TOKEN, USER, reply, router, signedIn, whoBody } from '../../test/fakes';

const SEAT_KEY = ['lsgp', 'v1', 'seat'].join('.');

function renderBar(stub) {
  vi.stubGlobal('fetch', stub);
  return render(
    <FloorProvider>
      <MemoryRouter>
        <FeatureBar />
      </MemoryRouter>
    </FloorProvider>,
  );
}

describe('the bar the inner pages wear', () => {
  it('shows who is signed in, the same control the landing page header has', async () => {
    signedIn(SEAT_TOKEN, USER);
    renderBar(router({ 'GET /api/session': () => reply(200, whoBody(USER)) }));
    await waitFor(() => expect(screen.getByTestId('account-box')).toHaveTextContent(/Rhea/i));
  });

  it('offers a way in when nobody is signed in', () => {
    renderBar(router({}));
    expect(screen.getByTestId('account-button')).toHaveTextContent(/sign in/i);
  });

  it('can sign out from an inner page', async () => {
    signedIn(SEAT_TOKEN, USER);
    const f = router({
      'GET /api/session': () => reply(200, whoBody(USER)),
      'DELETE /api/session': () => reply(200, { signedOut: true }),
    });
    renderBar(f);
    await waitFor(() => expect(screen.getByTestId('account-box')).toHaveTextContent(/Rhea/i));
    await userEvent.click(screen.getByTestId('account-signout'));
    await waitFor(() => expect(screen.getByTestId('account-button')).toBeInTheDocument());
    expect(localStorage.getItem(SEAT_KEY)).toBeNull();
  });

  it('keeps its own links', () => {
    renderBar(router({}));
    expect(screen.getByRole('link', { name: /the bills/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /the wiretap/i })).toBeInTheDocument();
  });
});
