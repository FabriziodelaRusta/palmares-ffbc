import type { MouseEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Layers, RotateCcw, X } from 'lucide-react';
import type { SortRule } from '../utils/tableSort';

interface SortHeaderButtonProps {
  colKey: string;
  label: string;
  sorts: SortRule[];
  align?: 'left' | 'right';
  onToggle: (key: string, shiftKey: boolean) => void;
}

export function SortHeaderButton({
  colKey,
  label,
  sorts,
  align = 'left',
  onToggle,
}: SortHeaderButtonProps) {
  const idx = sorts.findIndex((s) => s.key === colKey);
  const rule = idx >= 0 ? sorts[idx] : null;

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    onToggle(colKey, e.shiftKey);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title="Cliquer pour trier (Maj+Clic pour tri multiple)"
      className={`group inline-flex items-center gap-1 font-medium transition-colors whitespace-nowrap ${
        align === 'right' ? 'justify-end' : 'justify-start'
      } ${rule ? 'text-blue-800' : 'text-slate-600 hover:text-slate-900'}`}
    >
      <span>{label}</span>
      {rule ? (
        <span className="inline-flex items-center gap-0.5 text-blue-700">
          {rule.dir === 'asc' ? (
            <ArrowUp className="h-3.5 w-3.5" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5" />
          )}
          {sorts.length > 1 && (
            <span className="font-mono text-[10px] font-bold leading-none">{idx + 1}</span>
          )}
        </span>
      ) : (
        <ArrowUpDown className="h-3 w-3 text-slate-300 transition-colors group-hover:text-slate-500" />
      )}
    </button>
  );
}

interface MultiSortBarProps {
  sorts: SortRule[];
  labels: Record<string, string>;
  multiMode: boolean;
  onToggleMultiMode: () => void;
  onFlipRule: (key: string) => void;
  onRemoveRule: (key: string) => void;
  onReset: () => void;
}

export function MultiSortBar({
  sorts,
  labels,
  multiMode,
  onToggleMultiMode,
  onFlipRule,
  onRemoveRule,
  onReset,
}: MultiSortBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs no-print">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleMultiMode}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
            multiMode
              ? 'border-blue-700 bg-blue-700 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
          }`}
          title="Activez pour empiler plusieurs colonnes en un clic (ou maintenez Maj + Clic)"
        >
          <Layers className="h-3.5 w-3.5" />
          Tri multiple {multiMode ? 'actif' : ''}
        </button>

        {sorts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-slate-600">
            <span className="text-slate-400">Ordre :</span>
            {sorts.map((rule, i) => (
              <span
                key={rule.key}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-800"
              >
                <span className="font-mono text-[11px] font-semibold text-blue-700">{i + 1}.</span>
                <span className="font-medium">{labels[rule.key] ?? rule.key}</span>
                <button
                  type="button"
                  onClick={() => onFlipRule(rule.key)}
                  className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  title="Inverser le sens du tri"
                  aria-label={`Inverser le tri pour ${labels[rule.key] ?? rule.key}`}
                >
                  {rule.dir === 'asc' ? (
                    <ArrowUp className="h-3 w-3" />
                  ) : (
                    <ArrowDown className="h-3 w-3" />
                  )}
                </button>
                {sorts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveRule(rule.key)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-700"
                    title="Retirer ce critère"
                    aria-label={`Retirer ${labels[rule.key] ?? rule.key}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 text-slate-500">
        <span className="hidden sm:inline">Astuce : Maj + Clic pour ajouter une colonne</span>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
        >
          <RotateCcw className="h-3 w-3" />
          Réinitialiser
        </button>
      </div>
    </div>
  );
}
