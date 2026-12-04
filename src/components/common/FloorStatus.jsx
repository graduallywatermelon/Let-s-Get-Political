import { useFloor } from '../../store/FloorContext';

/**
 * One line about the java floor: whether it answered the last time we asked, and whose seat this
 * device is holding. The landing page shows it in the header, every other page in the feature bar,
 * both reading the same FloorContext rather than each polling for themselves.
 */
export default function FloorStatus({ className = '' }) {
  const { connection, who } = useFloor();
  const state = connection === 'offline' ? 'offline' : connection === 'live' ? 'live' : 'quiet';
  const name = who && (who.username || who.name);
  const label =
    state === 'offline'
      ? 'floor offline'
      : state === 'live'
        ? name
          ? 'seated as ' + name
          : 'floor live'
        : 'finding the floor';
  return (
    <span className={'nav-floor ' + state + (className ? ' ' + className : '')} role="status" data-testid="floor-status">
      <i aria-hidden="true"></i>
      {label}
    </span>
  );
}
