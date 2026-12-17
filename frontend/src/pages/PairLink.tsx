import { Link } from 'react-router';
import { dotExt, FORMATS } from '../formats/formats';

export function PairLink({ from, to }: { from: string; to: string }) {
  return (
    <Link to={`/convert/${from}-to-${to}`} className="inline-flex h-11 items-center gap-1.5 rounded-chip border border-thread bg-surface px-3 hover:bg-thread">
      <span className="ext">{dotExt(from)}</span> to <span className="ext">{dotExt(to)}</span>
      <span className="sr-only">({FORMATS[from]?.label} to {FORMATS[to]?.label})</span>
    </Link>
  );
}
