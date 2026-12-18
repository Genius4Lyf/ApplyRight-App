import React, { useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, GripVertical, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AriaOrbit from '../cv/AriaOrbit';
import { ROW_CONTROL } from '../../lib/previewControls';

// A template-neutral entry wrapper. The CV body always occupies the full row width;
// controls are anchored in the paper margin, so revealing them never indents a title
// or bullet. Only the drag handle stays direct — all secondary actions share one menu.
const PreviewEntryRow = ({
  id,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onEdit,
  onEditWithAria,
  canEditWithAria = false,
  onRemove,
  canRemove = true,
  removeReason = '',
  isActive = false,
  readOnly = false,
  // A THIRD scope, alongside readOnly and isActive: Aria is mid-interview somewhere in
  // this document, so no row may be reordered, hand-edited or deleted out from under her.
  // Deliberately NOT folded into readOnly — that prop also HIDES things (an empty
  // certifications block returns null under it), and sections vanishing for the length of
  // an interview would read as the panel breaking.
  locked = false,
  // () => void — stop the interview this row is the subject of. Only ever passed to the
  // active row, which is the one showing the marker.
  onCancelActive,
  children,
}) => {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: isActive || readOnly || locked,
  });
  const [confirming, setConfirming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (event) => {
      if (menuButtonRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      setMenuOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const showReorder = total > 1;
  // `readOnly` is the whole-document lock (an incomplete build session), where `isActive`
  // is the one row Aria is interviewing. Different scopes, same consequence for this row:
  // it renders its content and nothing else.
  const showControls = !isActive && !readOnly && (showReorder || !!onEdit || !!onRemove);
  const offersAriaEdit = !!(canEditWithAria && onEditWithAria);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 'auto',
  };
  // 36px round targets on a phone, the old 28px from `sm:` up.
  const control =
    'inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:border-slate-300 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-100';
  const menuItem =
    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 sm:px-2 sm:py-1.5 text-left text-[14.5px] sm:text-[12px] text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800';
  const visibility = ROW_CONTROL;

  const choose = (action) => {
    setMenuOpen(false);
    action?.();
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative py-3.5 first:pt-0 last:pb-0 transition-colors ${
        showControls ? 'pr-12 sm:pr-9' : 'pr-1'
      } ${
        // The control stack sits absolutely at the row's top-right and is taller than a
        // short row (a degree and a year), so without a floor it hung past the row and
        // into the "Add education" footer's buttons. Reserve the stack's height.
        showControls && !confirming
          ? showReorder
            ? 'min-h-[88px] sm:min-h-[104px]'
            : 'min-h-[88px] sm:min-h-[72px]'
          : ''
      } ${
        isActive
          ? 'rounded-xl bg-slate-50 px-2 ring-1 ring-slate-300 dark:bg-white/5 dark:ring-slate-600'
          : ''
      }`}
    >
      {/* Stacked, not side-by-side — a phone has no hover state so these two controls
          sit permanently visible; stacking them keeps the reserved right-margin to ONE
          button's width instead of two, leaving a long title/company line more room
          before it has to wrap. */}
      {showControls && !confirming && (
        <div
          className={`absolute right-0 top-0 z-20 flex flex-col items-end gap-1 transition-opacity ${
            menuOpen ? 'opacity-100' : visibility
          }`}
        >
          {showReorder && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              disabled={locked}
              aria-label={t('common.sortable.dragToReorder')}
              title={
                locked
                  ? t('ariaStudio.livePreview.lockedWhileAria')
                  : t('common.sortable.dragToReorder')
              }
              // A drag needs a long-press on touch, which nobody discovers; the menu's
              // Move up / Move down does the same job there, so the grip is for pointers.
              className={`${control} cursor-grab touch-none active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40 [@media(hover:none)]:hidden`}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          )}
          {/* EDIT, ONE TAP. It used to sit inside the ⋮ menu, so the commonest thing
              anyone does on this page took two taps and a guess. The menu keeps it too,
              beside Edit with Aria, move and remove. */}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit()}
              disabled={locked}
              aria-label={t('ariaStudio.livePreview.editManually')}
              title={
                locked
                  ? t('ariaStudio.livePreview.lockedWhileAria')
                  : t('ariaStudio.livePreview.editManually')
              }
              className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-full border border-slate-900 bg-slate-900 text-white shadow-sm transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
          <div className="relative">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              disabled={locked}
              aria-label={t('ariaStudio.livePreview.editEntry')}
              title={
                locked
                  ? t('ariaStudio.livePreview.lockedWhileAria')
                  : t('ariaStudio.livePreview.entryActions')
              }
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className={`${control} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </button>

            {menuOpen && (
              <div
                ref={menuRef}
                role="menu"
                className="absolute right-0 top-[calc(100%+6px)] z-30 min-w-[210px] sm:min-w-[178px] rounded-2xl sm:rounded-xl border border-slate-200 bg-white p-1.5 sm:p-1 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.3)] dark:border-slate-800 dark:bg-slate-900"
              >
                {onEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => choose(onEdit)}
                    className={menuItem}
                  >
                    <Pencil className="h-4 w-4 sm:h-3 sm:w-3 shrink-0 text-slate-400" />
                    <span className="flex-1">{t('ariaStudio.livePreview.editManually')}</span>
                  </button>
                )}
                {offersAriaEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => choose(onEditWithAria)}
                    className={menuItem}
                  >
                    <AriaOrbit size={14} tone="mono" />
                    <span className="flex-1">{t('ariaStudio.livePreview.editWithAria')}</span>
                  </button>
                )}

                {showReorder && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => choose(onMoveUp)}
                      disabled={index === 0}
                      className={menuItem}
                    >
                      <ChevronUp className="h-4 w-4 sm:h-3 sm:w-3 shrink-0" />
                      {t('common.sortable.moveUp')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => choose(onMoveDown)}
                      disabled={index === total - 1}
                      className={menuItem}
                    >
                      <ChevronDown className="h-4 w-4 sm:h-3 sm:w-3 shrink-0" />
                      {t('common.sortable.moveDown')}
                    </button>
                  </>
                )}

                {onRemove && canRemove && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirming(true);
                      }}
                      className={`${menuItem} text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40`}
                    >
                      <Trash2 className="h-4 w-4 sm:h-3 sm:w-3 shrink-0" />
                      {t('ariaStudio.livePreview.removeEntry')}
                    </button>
                  </>
                )}
                {/* Last required entry: the same row, disabled, with the reason on hover.
                    Showing WHY deletion is blocked beats hiding the control — a missing
                    action reads as a bug, a disabled one with a tooltip reads as a rule.
                    No onClick, so it can never arm the confirm. */}
                {onRemove && !canRemove && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      disabled
                      title={removeReason}
                      className={menuItem}
                    >
                      <Trash2 className="h-4 w-4 sm:h-3 sm:w-3 shrink-0" />
                      {t('ariaStudio.livePreview.removeEntry')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {isActive && (
        <div
          className="absolute -top-3.5 right-2 flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2 py-0.5 shadow-sm dark:border-emerald-500/30 dark:bg-slate-900"
          role="status"
          aria-live="polite"
        >
          <AriaOrbit size={12} tone="mono" className="shrink-0" />
          <span className="whitespace-nowrap text-[12px] sm:text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400">
            {t('ariaStudio.livePreview.ariaIsHere')}
          </span>
          {/* The way out, ON the marker that says why everything else is inert. Telling
              someone their panel is locked and putting the unlock in another column is
              how a lock becomes a trap. */}
          {onCancelActive && (
            <button
              type="button"
              onClick={onCancelActive}
              className="whitespace-nowrap rounded-full px-2 text-[12px] sm:text-[10.5px] font-semibold text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              {t('ariaStudio.livePreview.cancelAria')}
            </button>
          )}
        </div>
      )}

      <div className="min-w-0">
        {children}

        {confirming && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-rose-200 bg-white px-3 py-2 dark:border-rose-900 dark:bg-slate-900">
            <span className="mr-auto text-[14px] sm:text-[11.5px] font-medium text-rose-700 dark:text-rose-300">
              {t('ariaStudio.livePreview.confirmRemove')}
            </span>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                onRemove?.();
              }}
              className="rounded-full bg-rose-600 px-4 py-2 sm:px-2.5 sm:py-1 text-[14px] sm:text-[11px] font-semibold text-white transition-colors hover:bg-rose-700 dark:text-rose-300 dark:hover:text-rose-100"
            >
              {t('ariaStudio.livePreview.removeEntry')}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-full px-3 py-2 sm:px-2 sm:py-1 text-[14px] sm:text-[11px] font-semibold text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t('common.cancel')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PreviewEntryRow;
