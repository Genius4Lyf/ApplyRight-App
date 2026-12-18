import React from 'react';
import { ChevronRight } from 'lucide-react';

// GROUPED ROWS, the way Claude Duet lays out a list of choices (GENIUS, Dec 2026: "make
// e sharp" like Duet's cards). One white card, the choices as full-width rows with an
// icon, a label, an optional note or price on the right, and a chevron; thin dividers
// between them that start where the text starts, not at the card's edge.
//
// It replaces the older look these build cards had: a bordered box per choice, each
// with a grey circle behind its icon, stacked with gaps — several small cards inside a
// card. Rows are one surface, so a list of five choices reads as one list.
//
// `CardRows` sits flush with the card's edges (the card itself is overflow-hidden), so
// the rows' hover and the dividers run the full width.
export const CardRows = ({ children, className = '' }) => (
  <div className={`border-t border-slate-100 dark:border-slate-800 ${className}`}>{children}</div>
);

export const CardRow = ({ icon, label, hint, meta, onClick, disabled, chevron = true }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="group flex w-full items-stretch gap-3 pl-4 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50 disabled:opacity-50 dark:hover:bg-white/5 dark:focus-visible:bg-white/5"
  >
    {icon && (
      <span
        aria-hidden="true"
        className="flex w-5 shrink-0 items-center justify-center text-slate-500 dark:text-slate-400"
      >
        {icon}
      </span>
    )}
    <span className="flex min-w-0 flex-1 items-center gap-3 border-t border-slate-100 py-3 pr-4 group-first:border-t-0 dark:border-slate-800">
      <span className="min-w-0 flex-1">
        <span className="aria-keep-size block text-[16px] font-medium leading-snug text-slate-900 dark:text-white sm:text-[15px]">
          {label}
        </span>
        {hint && (
          <span className="aria-keep-size mt-0.5 block text-[14px] leading-snug text-slate-500 dark:text-slate-400 sm:text-[13px]">
            {hint}
          </span>
        )}
      </span>
      {meta && (
        <span className="aria-keep-size shrink-0 text-[14px] tabular-nums text-slate-400 dark:text-slate-500 sm:text-[13px]">
          {meta}
        </span>
      )}
      {chevron && (
        <ChevronRight
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 dark:text-slate-600"
        />
      )}
    </span>
  </button>
);
