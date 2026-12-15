import { useEffect } from 'react';
import { useCursor } from '../../hooks/useCursor';

export default function Cursor() {
  useCursor();
  useEffect(() => {
    document.documentElement.classList.add('fancy');
    return () => document.documentElement.classList.remove('fancy');
  }, []);
  return (
    <div id="cursor">
      <span className="cl"></span>
    </div>
  );
}
