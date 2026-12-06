import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Header from './Header';
import AccountDialog from '../common/AccountDialog';
import { FloorProvider } from '../../store/FloorContext';
import { SEAT_TOKEN, USER, reply, router, signedIn, whoBody } from '../../test/fakes';

const SEAT_KEY = ['lsgp', 'v1', 'seat'].join('.');

/** the header as the app renders it: the chrome, plus the one dialog the context can open */
function renderHeader(stub) {
  vi.stubGlobal('fetch', stub);
  return render(
    <FloorProvider>
      <MemoryRouter>
        <Header />
        <AccountDialog />
      </MemoryRouter>
    </FloorProvider>,
  );
}

describe('the account control in the header', () => {
  it('offers a way in when nobody is signed in', () => {
    renderHeader(router({}));
    expect(screen.getByTestId('account-button')).toHaveTextContent(/sign in/i);
    expect(screen.queryByTestId('account-box')).not.toBeInTheDocument();
  });

  it('checks a token the device came back with and shows that person', async () => {
    signedIn(SEAT_TOKEN, USER);
    const f = router({ 'GET /api/session': () => reply(200, whoBody(USER)) });
    renderHeader(f);
    await waitFor(() => expect(screen.getByTestId('account-box')).toHaveTextContent(/Rhea/i));
    expect(f.callsFor('GET', '/api/session')).toHaveLength(1);
    expect(f.callsFor('POST', '/api/session')).toHaveLength(0);
  });

  it('opens the form, with a reason, when the button is pressed', async () => {
    renderHeader(router({}));
    await userEvent.click(screen.getByTestId('account-button'));
    const card = await screen.findByRole('dialog');
    expect(card).toHaveTextContent(/sign in/i);
    expect(card).toHaveTextContent(/vote, argue in the debate/i);
  });

  it('signs the device out and hands the token back to the floor', async () => {
    signedIn(SEAT_TOKEN, USER);
    const f = router({
      'GET /api/session': () => reply(200, whoBody(USER)),
      'DELETE /api/session': () => reply(200, { signedOut: true }),
    });
    renderHeader(f);
    await waitFor(() => expect(screen.getByTestId('account-box')).toHaveTextContent(/Rhea/i));
    await userEvent.click(screen.getByTestId('account-signout'));
    await waitFor(() => expect(screen.getByTestId('account-button')).toBeInTheDocument());
    expect(localStorage.getItem(SEAT_KEY)).toBeNull();
  });

  it('signs in through the form and puts the name in the chrome', async () => {
    const f = router({ 'POST /api/session': () => reply(200, { token: SEAT_TOKEN, user: USER }) });
    renderHeader(f);
    await userEvent.click(screen.getByTestId('account-button'));
    await userEvent.type(screen.getByLabelText(/name/i), 'rhea.m');
    await userEvent.type(screen.getByLabelText(/password/i), 'meadow42');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByTestId('account-box')).toHaveTextContent(/Rhea/i));
    const sent = f.callsFor('POST', '/api/session');
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toEqual({ username: 'rhea.m', pass: 'meadow42' });
  });

  it('does not swallow the rest of the navigation', () => {
    renderHeader(router({}));
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
  });
});
