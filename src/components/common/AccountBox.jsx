import { useFloor } from '../../store/FloorContext';

/**
 * The account control in the chrome: one button when nobody is signed in, the name you signed in as
 * and a sign-out once you are. The form itself is `AccountDialog`, rendered once by App and opened
 * through the context, so a vote button that needs an account can raise it from anywhere.
 */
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
