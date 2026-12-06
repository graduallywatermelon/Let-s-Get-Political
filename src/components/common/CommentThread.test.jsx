import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import CommentThread from './CommentThread';
import { FloorProvider } from '../../store/FloorContext';
import { SEAT_TOKEN, USER, downFetch, reply, router, seatBody, signedIn } from '../../test/fakes';

const COMMENTS_KEY = ['lsgp', 'v1', 'comments'].join('.');

function renderThread(fetchStub, asWhom = USER) {
  if (asWhom) signedIn(SEAT_TOKEN, asWhom);
  if (fetchStub) vi.stubGlobal('fetch', fetchStub);
  return render(
    <FloorProvider>
      <CommentThread refKey="bill:1" title="Debate on clause 4" />
    </FloorProvider>,
  );
}

function comment(id, author, text) {
  return { id, author, text, at: '2026-12-0' + id + 'T09:00:00Z', mine: false, flags: 0 };
}

describe('the debate', () => {
  it('shows what the floor already has on the record', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
        'GET /api/comments?ref=bill:1': () => reply(200, [comment('1', 'Rhea', 'The floor needs this bill.'), comment('2', 'Ade', 'It needs it by Thursday.')]),
      }),
    );
    renderThread();
    expect(await screen.findByText('The floor needs this bill.')).toBeInTheDocument();
    expect(screen.getByText('Ade')).toBeInTheDocument();
    expect(screen.getByText('Debate on clause 4')).toBeInTheDocument();
  });

  it('says so when nothing has been entered yet', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
        'GET /api/comments?ref=bill:1': () => reply(200, []),
      }),
    );
    renderThread();
    expect(await screen.findByText(/Nothing on the record yet/i)).toBeInTheDocument();
  });

  it('enters the debate on the floor and asks for the thread again', async () => {
    const f = router({
      'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
      'GET /api/comments?ref=bill:1': () => reply(200, []),
      'POST /api/comments': () => reply(200, comment('9', 'A citizen', 'Order!')),
    });
    vi.stubGlobal('fetch', f);
    renderThread();
    await userEvent.type(await screen.findByLabelText('Comment text'), 'Order!');
    await userEvent.click(screen.getByRole('button', { name: /Enter the debate/i }));
    await waitFor(() => expect(f.callsFor('POST', '/api/comments')).toHaveLength(1));
    const sent = f.callsFor('POST', '/api/comments')[0];
    expect(sent.body).toMatchObject({ ref: 'bill:1', text: 'Order!' });
    expect(sent.headers.authorization).toBe('Bearer ' + SEAT_TOKEN);
    expect(f.callsFor('GET', '/api/comments?ref=bill:1').length).toBeGreaterThan(1);
    expect(screen.queryByText('Order!')).not.toBeInTheDocument();
  });

  it('carries the standing the citizen typed up to the floor', async () => {
    const f = router({
      'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
      'GET /api/comments?ref=bill:1': () => reply(200, []),
      'POST /api/comments': () => reply(200, comment('9', 'A citizen', 'Order!')),
    });
    vi.stubGlobal('fetch', f);
    renderThread();
    await userEvent.type(await screen.findByLabelText('Your standing or name'), 'Delegate for Portugal');
    await userEvent.type(screen.getByLabelText('Comment text'), 'Order!');
    await userEvent.click(screen.getByRole('button', { name: /Enter the debate/i }));
    await waitFor(() => expect(f.callsFor('POST', '/api/comments')).toHaveLength(1));
    expect(f.callsFor('POST', '/api/comments')[0].body.standing).toBe('Delegate for Portugal');
  });

  it('keeps the argument on this device, and says so, when the floor is offline', async () => {
    vi.stubGlobal('fetch', downFetch());
    renderThread();
    await userEvent.type(await screen.findByLabelText('Comment text'), 'Order!');
    await userEvent.click(screen.getByRole('button', { name: /Enter the debate/i }));
    expect(await screen.findByText(/offline — kept on this device/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(COMMENTS_KEY))[0]).toMatchObject({ ref: 'bill:1', text: 'Order!' });
  });

  it('shows what the floor said when it refuses the argument', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
        'GET /api/comments?ref=bill:1': () => reply(200, []),
        'POST /api/comments': () => reply(400, { error: { code: 'BAD_INPUT', message: 'Say something first.', field: 'text' } }),
      }),
    );
    renderThread();
    await userEvent.type(await screen.findByLabelText('Comment text'), 'Order!');
    await userEvent.click(screen.getByRole('button', { name: /Enter the debate/i }));
    expect(await screen.findByText('Say something first.')).toBeInTheDocument();
    expect(localStorage.getItem(COMMENTS_KEY)).toBeNull();
  });

  it('will not let a four-character minimum through the button', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)),
        'GET /api/comments?ref=bill:1': () => reply(200, []),
      }),
    );
    renderThread();
    const box = await screen.findByLabelText('Comment text');
    expect(screen.getByRole('button', { name: /Enter the debate/i })).toBeDisabled();
    await userEvent.type(box, 'abc');
    expect(screen.getByRole('button', { name: /Enter the debate/i })).toBeDisabled();
    await userEvent.type(box, 'd');
    expect(screen.getByRole('button', { name: /Enter the debate/i })).toBeEnabled();
  });

  it('asks somebody with no account to sign in before they can speak', async () => {
    const f = router({ 'GET /api/comments?ref=bill:1': () => reply(200, []) });
    renderThread(f, null);
    const box = await screen.findByLabelText('Comment text');
    await userEvent.type(box, 'I would like to second that.');
    await userEvent.click(screen.getByRole('button', { name: /Enter the debate/i }));
    expect(await screen.findByText(/sign in to argue in the debate/i)).toBeInTheDocument();
    expect(f.callsFor('POST', '/api/comments')).toHaveLength(0);
    expect(localStorage.getItem(COMMENTS_KEY)).toBeNull();
  });
});
