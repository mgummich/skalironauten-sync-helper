import { useRef, useState, KeyboardEvent } from 'react';
import { Search, X, Check } from 'lucide-react';
import { Sheet, useSheetClose } from '../ui/Sheet';
import { REGIONS } from '../data/dataLoader';
import { cx, BTN_ICON, INPUT, FOCUS } from '../ui/cls';

interface Props {
  value: string;
  onChange: (region: string) => void;
  onClose: () => void;
}

export const RegionPicker = (props: Props) => (
  <Sheet label="Region wählen" onClose={props.onClose}>
    <Body {...props} />
  </Sheet>
);

const Body = ({ value, onChange }: Props) => {
  const close = useSheetClose();
  const [q, setQ] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const needle = q.trim().toLowerCase();
  const options = ['', ...REGIONS.filter((r) => r.toLowerCase().includes(needle))];

  const pick = (r: string) => {
    onChange(r);
    close();
  };

  const focusItem = (idx: number) => {
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button');
    if (buttons?.length) {
      const clamped = Math.max(0, Math.min(idx, buttons.length - 1));
      buttons[clamped]?.focus();
    }
  };

  const onListKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const activeIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (activeIdx === -1) return;
    e.preventDefault();
    focusItem(activeIdx + (e.key === 'ArrowDown' ? 1 : -1));
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold lg:text-[22px]">Region</h2>
        <button type="button" aria-label="Schließen" onClick={close} className={cx('h-11 w-11 -mr-2', BTN_ICON)}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden />
        <input
          type="search"
          aria-label="Region suchen"
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              focusItem(0);
            } else if (e.key === 'Enter') {
              if (!q.trim()) pick('');
              else if (options[1]) pick(options[1]);
            }
          }}
          placeholder="Region suchen …"
          className={cx(INPUT, 'pl-9')}
        />
      </div>
      <ul ref={listRef} aria-label="Regionen" onKeyDown={onListKeyDown} className="mt-3 max-h-[50dvh] overflow-y-auto">
        {options.map((r) => (
          <li key={r || '__all'}>
            <button
              type="button"
              aria-pressed={r === value}
              onClick={() => pick(r)}
              className={cx(
                'flex min-h-11 w-full items-center justify-between border-b border-slate-200 px-3 text-left text-base hover:bg-slate-100',
                r === value && 'font-semibold',
                FOCUS
              )}
            >
              {r || 'Alle Regionen'}
              {r === value && <Check className="h-4 w-4 text-red-700" aria-hidden />}
            </button>
          </li>
        ))}
        {options.length === 1 && <li className="px-3 py-2 text-sm text-slate-600">Keine Region gefunden.</li>}
      </ul>
    </div>
  );
};
