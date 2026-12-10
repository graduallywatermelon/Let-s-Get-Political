import { useFloor } from '../../store/FloorContext';

export default function AccountBox({ className = '' }) {
  const { seated, who, askSignIn, signOut } = useFloor();

  if (!seated) {
    return (
      <button
        type="button"
        className={'nav-acct ' + className}
        onClick={() => askSignIn('Sign in to vote, argue in the debate and put things on the floor.')}
        data-testid="account-button"
      >
        Sign in
      </button>
    );
  }

  const shown = (who && (who.name || who.username)) || 'Citizen';
  return (
    <span className={'nav-acct signed ' + className} data-testid="account-box">
      <span className="nav-acct-name" title={who && who.username ? '@' + who.username : undefined}>{shown}</span>
      <button type="button" className="nav-acct-out" onClick={() => signOut()} data-testid="account-signout">
        Sign out
      </button>
    </span>
  );
}
