import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import VotePanel from './VotePanel';
import { FloorProvider } from '../../store/FloorContext';
import { SEAT_TOKEN, USER, downFetch, reply, router, seatBody, signedIn, whoBody } from '../../test/fakes';

const bill = { id: '1', name: 'Ocean Treaty Accountability Act', ayes: 120, noes: 60 };
const OPEN = { ayes: 120, noes: 60, pct: 67, mine: null };
const CALLED_AYE = { ayes: 121, noes: 60, pct: 67, mine: 'aye' };

const VOTES_KEY = ['lsgp', 'v1', 'votes'].join('.');

function renderPanel(fetchStub, asWhom = USER) {
  if (asWhom) signedIn(SEAT_TOKEN, asWhom);
  vi.stubGlobal('fetch', fetchStub);
  return render(
    <FloorProvider>
      <VotePanel bill={bill} />
    </FloorProvider>,
  );
}

describe('the division bell', () => {
  it('shows the floor’s own tally and lets a citizen call it', async () => {
    const f = router({
      'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
      'GET /api/bills/1/tally': () => reply(200, OPEN),
      'POST /api/bills/1/vote': () => reply(200, CALLED_AYE),
    });
    renderPanel(f);
    const aye = await screen.findByRole('button', { name: /Aye/i });
    await userEvent.click(aye);
    expect(await screen.findByText('Your division bell has rung')).toBeInTheDocument();
    const sent = f.callsFor('POST', '/api/bills/1/vote')[0];
    expect(sent.body).toEqual({ side: 'aye' });
    expect(sent.headers.authorization).toBe('Bearer ' + SEAT_TOKEN);
  });

  it('asks the floor for the count again after the vote lands', async () => {
    const f = router({
      'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
      'GET /api/bills/1/tally': () => reply(200, OPEN),
      'POST /api/bills/1/vote': () => reply(200, CALLED_AYE),
    });
    renderPanel(f);
    await userEvent.click(await screen.findByRole('button', { name: /Nay/i }));
    await waitFor(() => expect(f.callsFor('GET', '/api/bills/1/tally').length).toBeGreaterThan(1));
  });

  it('tells the citizen when the division has closed instead of counting the vote', async () => {
    const f = router({
      'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
      'GET /api/bills/1/tally': () => reply(200, OPEN),
      'POST /api/bills/1/vote': () => reply(409, { error: { code: 'CLOSED', message: 'That division closed. The record is frozen.' } }),
    });
    renderPanel(f);
    await userEvent.click(await screen.findByRole('button', { name: /Aye/i }));
    expect(await screen.findByText(/division closed/i)).toBeInTheDocument();
    expect(localStorage.getItem(VOTES_KEY)).toBeNull();
  });

  it('keeps the vote on the device, and says so, when the floor is offline', async () => {
    renderPanel(downFetch());
    await userEvent.click(await screen.findByRole('button', { name: /Aye/i }));
    expect(await screen.findByText(/kept on this device/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(VOTES_KEY))[0]).toMatchObject({ billId: '1', side: 'aye' });
  });

  it('shows the device’s own offline vote as cast, not as a second one to make', async () => {
    renderPanel(downFetch());
    await userEvent.click(await screen.findByRole('button', { name: /Aye/i }));
    expect(await screen.findByText(/You voted/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aye/i })).not.toBeInTheDocument();
  });

  it('changes the offline vote in place rather than stacking a second one', async () => {
    renderPanel(downFetch());
    await userEvent.click(await screen.findByRole('button', { name: /Aye/i }));
    await userEvent.click(await screen.findByRole('button', { name: /Change my vote/i }));
    const saved = JSON.parse(localStorage.getItem(VOTES_KEY));
    expect(saved).toHaveLength(1);
    expect(saved[0].side).toBe('nay');
  });

  it('asks a citizen with no account to sign in, and writes nothing anywhere', async () => {
    const f = router({ 'GET /api/bills/1/tally': () => reply(200, OPEN) });
    renderPanel(f, null);
    await userEvent.click(await screen.findByRole('button', { name: /Aye/i }));
    expect(await screen.findByText(/sign in to vote on this division/i)).toBeInTheDocument();
    expect(f.callsFor('POST', '/api/bills/1/vote')).toHaveLength(0);
    expect(localStorage.getItem(VOTES_KEY)).toBeNull();
  });
});
