import { useState } from 'react';
import { X, ChevronRight, ArrowRight } from 'lucide-react';
import { Sheet, useSheetClose } from '../ui/Sheet';
import { Filters, getActionDaysForDate, hasActiveFilters, matchesFilters, shortCategory } from '../data/dataLoader';
import { isWorkday, isFirstWorkdayOfWeek, isFirstWorkdayOfMonth, formatDateNoWeekday, getGermanWeekday } from '../data/dateUtils';
import { cx, BTN_ICON, BTN_PRIMARY, BTN_TERTIARY, PILL, FOCUS } from '../ui/cls';

interface Props {
  date: Date;
  filters: Filters;
  onClose: () => void;
  onShowInStandup: (date: Date, entryIndex: number) => void;
}

export const DayDetailModal = (props: Props) => (
  <Sheet label={`Details für ${formatDateNoWeekday(props.date)}`} onClose={props.onClose}>
    <Body {...props} />
  </Sheet>
);

const Body = ({ date, filters, onShowInStandup }: Props) => {
  const close = useSheetClose();
  const [showAll, setShowAll] = useState(false);
  const allEntries = getActionDaysForDate(date).map((entry, originalIndex) => ({ entry, originalIndex }));
  const filteredActive = hasActiveFilters(filters) && !showAll;
  const needle = filters.q.trim().toLowerCase();
  const visible = filteredActive
    ? allEntries.filter(({ entry }) => matchesFilters(entry, filters, needle))
    : allEntries;
  const hiddenCount = allEntries.length - visible.length;

  const go = (originalIndex: number) => {
    onShowInStandup(date, originalIndex);
    close();
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">{getGermanWeekday(date)}</p>
          <h2 className="text-[22px] font-semibold tabular-nums">{formatDateNoWeekday(date)}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {isWorkday(date) ? (
              <span className={cx(PILL, 'bg-emerald-100 text-emerald-700')}>Arbeitstag</span>
            ) : (
              <span className={cx(PILL, 'bg-slate-200 text-slate-700')}>Wochenende / Feiertag</span>
            )}
            {isFirstWorkdayOfWeek(date) && <span className={cx(PILL, 'bg-amber-100 text-amber-800')}>1. Arbeitstag der Woche</span>}
            {isFirstWorkdayOfMonth(date) && <span className={cx(PILL, 'bg-amber-100 text-amber-800')}>1. Arbeitstag des Monats</span>}
          </div>
        </div>
        <button type="button" aria-label="Schließen" onClick={close} className={cx('h-11 w-11 -mr-2 -mt-1', BTN_ICON)}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <p className="text-sm font-medium uppercase tracking-[0.06em] text-slate-600">
          {visible.length === 0
            ? 'Kein passender Aktionstag'
            : `${visible.length} Aktionstag${visible.length > 1 ? 'e' : ''}${hiddenCount > 0 ? ` (von ${allEntries.length})` : ''}`}
        </p>
        {hiddenCount > 0 && (
          <button type="button" onClick={() => setShowAll(true)} className={cx('h-8 px-3 text-sm', BTN_TERTIARY)}>
            Alle {allEntries.length} zeigen
          </button>
        )}
      </div>

      {visible.length > 0 && (
        <ul className="mt-2">
          {visible.map(({ entry, originalIndex }, idx) => (
            <li key={`${entry.name}-${originalIndex}`}>
              <button
                type="button"
                onClick={() => go(originalIndex)}
                className={cx(
                  'flex min-h-14 w-full items-center justify-between gap-3 border-b border-slate-200 px-3 py-2 text-left transition-colors motion-reduce:transition-none',
                  idx === 0 ? 'bg-slate-100' : 'hover:bg-slate-100',
                  FOCUS
                )}
              >
                <span className="min-w-0">
                  <span className="block text-base font-semibold">{entry.name}</span>
                  <span className="block text-sm text-slate-600">
                    {shortCategory(entry.category)} · {entry.region}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-slate-600" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <button type="button" onClick={() => go(visible[0]?.originalIndex ?? 0)} className={cx('mt-5 h-12 w-full text-base', BTN_PRIMARY)}>
        Im Standup anzeigen <ArrowRight className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
};
