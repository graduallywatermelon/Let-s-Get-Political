import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AccountDialog from './AccountDialog';
import { FloorProvider, useFloor } from '../../store/FloorContext';
import { SEAT_TOKEN, USER, reply, router, seatBody, signedIn } from '../../test/fakes';

function Trigger() {
  const { askSignIn } = useFloor();
  return <button type="button" onClick={() => askSignIn('Sign in to vote on this division.')}>open the form</button>;
}

function renderDialog(stub) {
  vi.stubGlobal('fetch', stub);
  return render(
    <FloorProvider>
      <Trigger />
      <AccountDialog />
    </FloorProvider>,
  );
}

async function open(stub) {
  const out = renderDialog(stub);
  await userEvent.click(screen.getByText('open the form'));
  return out;
}

describe('the sign-in form', () => {
  it('opens on the sign-in tab and says why it opened', async () => {
    await open(router({}));
    const card = await screen.findByRole('dialog');
    expect(card).toHaveTextContent(/Sign in to vote on this division\./);
    expect(screen.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByLabelText(/show as/i)).not.toBeInTheDocument();
  });

  it('switches to the register form, which asks how the debate should see you', async () => {
    await open(router({}));
    await userEvent.click(screen.getByRole('tab', { name: 'Create account' }));
    expect(screen.getByRole('tab', { name: 'Create account' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/show as/i)).toBeInTheDocument();
  });

  it('will not send a name or a password that the floor would refuse', async () => {
    await open(router({}));
    await userEvent.click(screen.getByRole('tab', { name: 'Create account' }));
    const submit = within(screen.getByRole('dialog')).getByRole('button', { name: 'Create account' });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/^name/i), 'rh');
    await userEvent.type(screen.getByLabelText(/password/i), 'meadow42');
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/^name/i), 'ea.m');
    expect(submit).toBeEnabled();
  });

  it('signs in and tells the provider who got in', async () => {
    const f = router({ 'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN, USER)) });
    await open(f);
    await userEvent.type(screen.getByLabelText(/^name/i), 'rhea.m');
    await userEvent.type(screen.getByLabelText(/password/i), 'meadow42');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(f.callsFor('POST', '/api/session')[0].body).toEqual({ username: 'rhea.m', pass: 'meadow42' });
  });

  it('keeps the form open and repeats what the floor said when the password is wrong', async () => {
    const f = router({
      'POST /api/session': () =>
        reply(401, { error: { code: 'BAD_CREDENTIALS', message: 'That name and password do not match.', field: 'pass' } }),
    });
    await open(f);
    await userEvent.type(screen.getByLabelText(/^name/i), 'rhea.m');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrongbutlong1');
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(/do not match/i);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not log you out of a working account when a second one fails', async () => {
    signedIn(SEAT_TOKEN, USER);
    const f = router({
      'GET /api/session': () => reply(200, { signedIn: true, id: USER.id, username: USER.username, name: USER.name, standing: USER.standing }),
      'POST /api/session': () => reply(401, { error: { code: 'BAD_CREDENTIALS', message: 'That name and password do not match.' } }),
    });
    renderDialog(f);
    await userEvent.click(screen.getByText('open the form'));
    await userEvent.type(screen.getByLabelText(/^name/i), 'somebodyelse');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrongbutlong1');
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(/do not match/i);
    expect(screen.getByLabelText(/^name/i)).toHaveValue('somebodyelse');
    const kept = localStorage.getItem(['lsgp', 'v1', 'seat'].join('.'));
    expect(kept).toBe(SEAT_TOKEN);
  });

  it('creates an account, sending the name, the password and what to be called', async () => {
    const f = router({ 'POST /api/accounts': () => reply(200, seatBody(SEAT_TOKEN, USER)) });
    await open(f);
    await userEvent.click(screen.getByRole('tab', { name: 'Create account' }));
    await userEvent.type(screen.getByLabelText(/^name/i), 'rhea.m');
    await userEvent.type(screen.getByLabelText(/password/i), 'meadow42');
    await userEvent.type(screen.getByLabelText(/show as/i), 'Rhea for Portugal');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(f.callsFor('POST', '/api/accounts')[0].body).toEqual({
      username: 'rhea.m',
      pass: 'meadow42',
      name: 'Rhea for Portugal',
    });
  });

  it('closes on escape without asking the floor anything', async () => {
    const f = router({});
    await open(f);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(f.calls).toHaveLength(0);
  });
});
