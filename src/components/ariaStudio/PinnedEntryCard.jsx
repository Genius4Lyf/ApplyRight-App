import React, { useEffect, useRef, useState } from 'react';

import { Check, ChevronDown, MessageSquare, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { entryProgress, bulletCount } from '../../lib/studioFlow';
import SectionIcon from './SectionIcon';
import FocusRoom from './FocusRoom';

// The role being built, pinned to the top of the conversation.
//
// It exists because building a CV entry is a long exchange, and without it the thing you
// are actually working on scrolls away — you lose track of what's captured and what's
// still missing. Pinned, it stays a stable reference point while the chat moves under it.
//
// SOURCE OF TRUTH IS THE DRAFT ENTRY. Every value here is read from `entry` (looked up by
// _sortId in the parent) and never mirrored into local state — the only local state is
// whether the card is expanded. That's what makes it survive a refresh with the same
// contents, and what stops it drifting from the document it claims to describe.

// Per-section wording. The card is ONE component parameterised by section — forking it
// per section would mean three copies of the pin/counter/expand logic drifting apart.
// Keys, not text — resolved via t() at render so the runtime UI language decides.
const COPY = {
  experience: {
    labelKey: 'ariaStudio.pinnedEntry.copy.experience.label',
    blankKey: 'ariaStudio.pinnedEntry.copy.experience.blank',
    nextKey: 'ariaStudio.pinnedEntry.copy.experience.next',
    doneKey: 'ariaStudio.pinnedEntry.copy.experience.done',
  },
  project: {
    labelKey: 'ariaStudio.pinnedEntry.copy.project.label',
    blankKey: 'ariaStudio.pinnedEntry.copy.project.blank',
    nextKey: 'ariaStudio.pinnedEntry.copy.project.next',
    doneKey: 'ariaStudio.pinnedEntry.copy.project.done',
  },
  education: {
    labelKey: 'ariaStudio.pinnedEntry.copy.education.label',
    blankKey: 'ariaStudio.pinnedEntry.copy.education.blank',
    nextKey: 'ariaStudio.pinnedEntry.copy.education.next',
    doneKey: 'ariaStudio.pinnedEntry.copy.education.done',
  },
};

// The card's paper. The header and the body that drops out of it are two separate boxes
// (see the render), so the border/background/shadow that make them read as one sheet are
// written once here rather than typed twice and left to drift apart.
// It floats OVER the conversation (sticky, translucent, backdrop-blurred), so it needs a
// shadow to sit above the text scrolling under it — a hairline alone left it reading as
// part of the thread it is supposed to stay clear of.
const CARD_CHROME =
  'border border-slate-200 dark:border-slate-800 border-l-2 border-l-slate-900 dark:border-l-white bg-white/95 dark:bg-slate-900/95 backdrop-blur shadow-sm';

// THE ROOM'S ROWS. Plain rows on the room's own white, with hairlines between them and a
// round check on the left that fills in as ARIA captures each field. No grey panel behind
// them: on a phone a tinted box inside a white screen read as a form from another app.
const ROOM_LIST = 'divide-y divide-slate-100 dark:divide-white/[0.06]';
// The one box with a border in the room is the field being edited, so the eye goes to it.
const ROOM_INPUT =
  'h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[16px] text-slate-900 outline-none transition-shadow placeholder:text-slate-400 focus:border-slate-900 focus:ring-4 focus:ring-slate-900/[0.06] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-white dark:focus:ring-white/10';
const ROOM_INPUT_LABEL =
  'mb-1.5 block text-[12.5px] font-medium text-slate-500 dark:text-slate-400';
// Same paper as the Studio's other floating header controls (see FLOATING_PILL in
// AriaStudio), so the building pill sits in that row as one of the set.
const PILL_CHROME =
  'border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)] hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900 dark:shadow-black/30 dark:hover:bg-slate-800';

// ─── Which captured fields can be corrected in place ───
//
// A WHITELIST, not "everything the row can render". The interview asks one question at a
// time and mishearing one of them is ordinary — the company typed into the role title —
// but until now the only way back was to finish the CV and unlock the Live Preview.
//
// Only the SCALAR capture fields are here. The three deliberate omissions:
//   entryType / type — chip-picked, and the pick also drives what Aria asks next; a free
//     text box would let a value in that no prompt knows how to interpret.
//   achievements     — a bullet LIST, generated and applied through applyRoleBulletDiff.
//     A single-line input is the wrong instrument, and the coach already owns them.
const EDITABLE_TEXT_FIELDS = [
  'title',
  'company',
  'degree',
  'school',
  'graduationDate',
  'link',
  'cgpa',
];
// Everything except link/cgpa identifies the entry, so clearing one would leave the CV
// holding a nameless row. A link or a CGPA is genuinely optional and may be emptied.
const REQUIRED_TEXT_FIELDS = ['title', 'company', 'degree', 'school', 'graduationDate'];
const isEditableField = (key) => key === 'dates' || EDITABLE_TEXT_FIELDS.includes(key);

const PinnedEntryCard = ({
  entry,
  section = 'experience',
  typePicked,
  typeLabel,
  onNextRole,
  onDone,
  // STILL UNWIRED, deliberately. StudioChat is this card's only caller and passes no
  // onEdit, so the ✎ below never renders today.
  //
  // Hooking it to the Live Preview's inline manual editor (3c-i) isn't a matter of passing
  // a callback: that editor is rendered BY THE SHEET, in the slot the entry occupies, and
  // this card lives in the chat column where there is no such slot. Wiring it would mean
  // giving StudioChat its own editing state and its own copy of the editor host — a second
  // place that decides what "editing an entry" means, next to the pinned interview that is
  // already writing into the same entry. That belongs with the manual-vs-Aria choice in
  // 3c-ii, which has to answer the pinned-entry question anyway.
  onEdit,
  // CORRECT one captured field in place. Takes the SAME narrow patch the interview's own
  // capture sends — { title } or { startDate, endDate, isCurrent } — and returns { ok }.
  // The caller (StudioChat → applyEntryEdit) owns the optimistic write, the narrow
  // { _id, <list> } save, and the rollback + toast if it fails; this card only decides
  // WHICH key changed and what it becomes. Absent → no ✎ renders, as before.
  onFieldSave,
  // STOP, without finishing. `onDone` is gated on the entry being complete and stamps the
  // section done; this one closes the interview and leaves everything already applied in
  // place. It is the only exit that works when the user opened the interview by mistake.
  // Absent → no Cancel renders.
  onCancel,
  busy,
  messagePulse = 0,
  reviewHint = '',
  onReviewHintOpen,
  // Always starts collapsed; the user decides when this status summary opens.
  defaultExpanded = false,
  // Fired when the user opens the card, so whatever else is open can stand down.
  onOpen,
  // See RequirementBar: the backdrop needs the falling edge too.
  onOpenChange,
  // Bumped by the parent to close this. One-directional on purpose — it can only ever
  // collapse, never re-open, so two panels can never fight over who is showing.
  collapseSignal = 0,
  // 'card' — the original strip pinned inside the conversation, with a dropdown body.
  // 'pill' — a round pill for the Studio's top row; tapping it opens the whole screen to
  //          the role (FocusRoom) with no chat box underneath, and X brings everything back.
  variant = 'card',
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultExpanded);
  const [interacting, setInteracting] = useState(false);
  // WHICH field is being corrected, or null. One at a time — an inline editor is a
  // correction, not a form, and two open at once invites a half-typed second edit being
  // abandoned by saving the first.
  const [editingKey, setEditingKey] = useState(null);
  // The open editor's working copy. Seeded from the entry when the ✎ is tapped and thrown
  // away on cancel, so nothing here can drift from the draft while it's closed.
  const [draft, setDraft] = useState({ text: '', start: '', end: '', isCurrent: false });
  const [saving, setSaving] = useState(false);
  // The opened editor's first input, so the caret lands where the correction is typed
  // instead of leaving the user to hunt for a box that appeared mid-card.
  const editorInputRef = useRef(null);
  const bulletTotal = bulletCount(entry);
  // Scrolling the achievements list is real engagement, but on touch it fires neither
  // mouseenter nor focus — so `interacting` stays false and the idle timer below would
  // shut the card mid-scroll. Re-arm that timer on activity instead of pinning
  // `interacting` true: touch has no matching "leave" event, so pinning it would wedge
  // the card open for good.
  const [activity, setActivity] = useState(0);
  const lastBump = useRef(0);
  const bumpActivity = () => {
    // Scroll fires continuously; re-arming twice a second is enough.
    const now = performance.now();
    if (now - lastBump.current < 500) return;
    lastBump.current = now;
    setActivity((n) => n + 1);
  };

  const toggleOpen = () => {
    setOpen((wasOpen) => {
      const next = !wasOpen;
      if (next && reviewHint) onReviewHintOpen?.();
      if (next) onOpen?.();
      return next;
    });
  };

  useEffect(() => {
    if (collapseSignal) setOpen(false);
  }, [collapseSignal]);

  // Report open AND close, not just open. onOpen exists so the OTHER floating panel can
  // stand down, which only ever needs the rising edge; the backdrop behind them needs both
  // edges, or it blurs the conversation and never un-blurs it. An effect rather than a call
  // inside the toggle because `open` also changes from collapseSignal and on arrival, and a
  // backdrop that missed those would be stuck on.
  //
  // The cleanup is the other half, and it is not decorative. "Next role" re-keys this
  // card to the new entry and "Done with work history" removes it altogether, so in both
  // cases the card that was OPEN simply disappears — and a component that vanishes never
  // gets to run the line above with `false`. The parent was left holding pinOpen=true and
  // the backdrop stayed blurred over a conversation with nothing floating above it.
  // Safe on an ordinary change too: React runs the cleanup and the effect in the same
  // commit, so the false/true pair batches to true and nothing flickers.
  useEffect(() => {
    onOpenChange?.(open);
    return () => onOpenChange?.(false);
  }, [open, onOpenChange]);
  // This is a glanceable progress summary, not another form. Close it after a brief
  // idle window, but never while the user is hovering or keyboard-focused inside it.
  useEffect(() => {
    // Never in the room: it is a place the user chose to go, and it closes on their X.
    if (!open || interacting || variant === 'pill') return undefined;
    const timer = setTimeout(() => setOpen(false), 5000);
    return () => clearTimeout(timer);
  }, [open, interacting, entry?._sortId, bulletTotal, activity, variant]);
  if (!entry) return null;

  const copy = COPY[section] || COPY.experience;
  const { fields, done, total } = entryProgress(entry, section, { typePicked });
  const bullets = (entry.description || '')
    .split('\n')
    .map((l) => l.replace(/^[•\-*\s]+/, '').trim())
    .filter(Boolean);

  const heading =
    [entry.title || entry.degree, entry.company || entry.school].filter(Boolean).join(' · ') ||
    t(copy.blankKey);

  const dateValue = entry.startDate
    ? `${entry.startDate} – ${entry.isCurrent ? t('ariaStudio.pinnedEntry.present') : entry.endDate || '?'}`
    : '';

  const valueFor = (key) => {
    if (key === 'dates') return dateValue;
    if (key === 'type') return typeLabel || '';
    if (key === 'entryType') return t(`ariaStudio.chat.experienceType.${entry.entryType}`);
    if (key === 'achievements')
      return bulletCount(entry)
        ? t('ariaStudio.pinnedEntry.addedCount', { n: bulletCount(entry) })
        : '';
    return entry[key] || '';
  };

  // A field is correctable only when it is a whitelisted scalar, it has ALREADY been
  // captured (f.done), and the parent gave us somewhere to write. Offering ✎ on a field
  // the interview hasn't reached yet would put two ways to answer the same question on
  // screen at once — the capture card is already asking it.
  const canEdit = (f) => !!onFieldSave && !!f.done && isEditableField(f.key);

  const startEditing = (f) => {
    setEditingKey(f.key);
    // Seed from the ENTRY, not from whatever the last editor held: the point of the ✎ is
    // to correct what is actually saved, so the input has to open on that.
    setDraft({
      text: f.key === 'dates' ? '' : entry[f.key] || '',
      start: entry.startDate || '',
      end: entry.endDate || '',
      isCurrent: !!entry.isCurrent,
    });
    // requestAnimationFrame: the input doesn't exist yet this tick. Optional-called so
    // jsdom without rAF still opens the editor, it just doesn't move focus.
    window.requestAnimationFrame?.(() => editorInputRef.current?.focus());
  };

  // Escape and Cancel are the same act — close and write NOTHING. No patch, no save, no
  // rollback to reason about.
  const cancelEditing = () => setEditingKey(null);

  const textEditValid = (key) => !REQUIRED_TEXT_FIELDS.includes(key) || !!draft.text.trim();
  const datesEditValid = !!draft.start.trim();

  // ONE narrow patch per save — exactly the shape applyEntryEdit expects, and never more
  // keys than the field the user opened. `dates` is the one field that is three keys on
  // the entry, so it sends all three together: an end date left behind by a role that is
  // now current would render as "2021 – Present" on a document that also stores 2024.
  const submitEdit = async (f) => {
    if (saving) return;
    const patch =
      f.key === 'dates'
        ? {
            startDate: draft.start.trim(),
            endDate: draft.isCurrent ? '' : draft.end.trim(),
            isCurrent: draft.isCurrent,
          }
        : { [f.key]: draft.text.trim() };
    setSaving(true);
    try {
      const res = await onFieldSave?.(patch);
      // A failed save has ALREADY been rolled back and toasted by the writer, so the
      // editor deliberately stays open — closing it would throw away what the user typed
      // and leave them re-typing a correction that never landed. `undefined` counts as
      // success for a caller that doesn't report one.
      if (res === undefined || res === true || res?.ok) setEditingKey(null);
    } finally {
      setSaving(false);
    }
  };

  // The quiet control shared by every editable row. Small and grey until hovered — a
  // correction affordance, not a call to action competing with Aria's question.
  const editButton = (f) => (
    <button
      type="button"
      onClick={() => startEditing(f)}
      aria-label={t('ariaStudio.pinnedEntry.editField', { field: t(f.labelKey) })}
      className="shrink-0 text-[12px] leading-none px-1 py-0.5 rounded text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
    >
      ✎
    </button>
  );

  const editorActions = (f, valid) => (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => submitEdit(f)}
        disabled={saving || !valid}
        className="btn-primary px-2.5 py-1 text-[12px] disabled:opacity-40"
      >
        {saving ? t('ariaStudio.pinnedEntry.saving') : t('ariaStudio.pinnedEntry.saveField')}
      </button>
      <button
        type="button"
        onClick={cancelEditing}
        disabled={saving}
        className="text-[12px] font-semibold px-2 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50"
      >
        {t('common.cancel')}
      </button>
    </div>
  );

  // Enter saves, Escape abandons — the same two keys the capture card the value came from
  // already answers to, so correcting a field feels like re-answering the question.
  const onEditorKeyDown = (f, valid) => (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (valid) submitEdit(f);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  };

  // The captured fields, as rows, for the in-chat card. The room has its own rows below;
  // both write through the same submitEdit, so a correction is the same patch either way.
  const renderFields = () =>
    fields.map((f) => {
      const value = valueFor(f.key);
      const editing = editingKey === f.key;
      return (
        <div key={f.key} className="flex items-baseline gap-2 min-w-0">
          <dt className="shrink-0 w-24 font-mono text-[9px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
            {t(f.labelKey)}
          </dt>
          {/* The dates editor is three controls, so the row it replaces stops
              being a single-line value. Everything else keeps the read-only
              <dd> exactly as it was, with the ✎ trailing the value. */}
          {editing && f.key === 'dates' ? (
            <dd className="min-w-0 flex-1 space-y-1.5">
              <label className="block">
                <span className="font-mono text-[9px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  {t('ariaStudio.roleCapture.started')}
                </span>
                <input
                  type="text"
                  value={draft.start}
                  ref={editorInputRef}
                  onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))}
                  onKeyDown={onEditorKeyDown(f, datesEditValid)}
                  placeholder={t('ariaStudio.roleCapture.startedPlaceholder')}
                  className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-[16px] text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[14px] text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.isCurrent}
                  onChange={(e) => setDraft((d) => ({ ...d, isCurrent: e.target.checked }))}
                  className="rounded border-slate-300 dark:border-slate-600"
                />
                {t('ariaStudio.roleCapture.stillWorkHere')}
              </label>
              {/* Hidden rather than disabled while current: there is no end
                  date to correct on a role that hasn't ended. */}
              {!draft.isCurrent && (
                <label className="block">
                  <span className="font-mono text-[9px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    {t('ariaStudio.roleCapture.ended')}
                  </span>
                  <input
                    type="text"
                    value={draft.end}
                    onChange={(e) => setDraft((d) => ({ ...d, end: e.target.value }))}
                    onKeyDown={onEditorKeyDown(f, datesEditValid)}
                    placeholder={t('ariaStudio.roleCapture.endedPlaceholder')}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-[16px] text-slate-900 dark:text-slate-100"
                  />
                </label>
              )}
              {editorActions(f, datesEditValid)}
            </dd>
          ) : editing ? (
            <dd className="min-w-0 flex-1 space-y-1.5">
              <input
                type="text"
                value={draft.text}
                ref={editorInputRef}
                onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                onKeyDown={onEditorKeyDown(f, textEditValid(f.key))}
                aria-label={t('ariaStudio.pinnedEntry.editField', {
                  field: t(f.labelKey),
                })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-[16px] text-slate-900 dark:text-slate-100"
              />
              {editorActions(f, textEditValid(f.key))}
            </dd>
          ) : (
            <>
              <dd
                className={`min-w-0 flex-1 truncate text-[16px] ${
                  f.done
                    ? 'text-slate-800 dark:text-slate-100'
                    : 'italic text-slate-400 dark:text-slate-500'
                }`}
              >
                {f.done && value
                  ? value
                  : f.optional
                    ? t('ariaStudio.pinnedEntry.optional')
                    : t('ariaStudio.pinnedEntry.notYet')}
              </dd>
              {canEdit(f) && editButton(f)}
            </>
          )}
        </div>
      );
    });

  // ─── The room's rows ───
  //
  // Each captured field is one row: a round check that fills in once ARIA has it, the
  // label above the value so a long role title wraps instead of being squeezed into half
  // the width, and a pencil on the right where the thumb is. The first field ARIA hasn't
  // got yet says that ARIA is on it, so the room also answers "what happens next".
  //
  // Tapping the pencil turns that one row into a small white card with a real input and
  // round Save / Cancel buttons. It is the only bordered thing on the screen while it is
  // open, which is what makes the edit feel like a moment and not another form.
  const firstPendingKey = fields.find((f) => !f.done && !f.optional)?.key;

  const roomActions = (f, valid) => (
    <div className="mt-4 flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={cancelEditing}
        disabled={saving}
        className="h-10 rounded-full px-4 text-[14px] font-semibold text-slate-500 transition-colors hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:text-white"
      >
        {t('common.cancel')}
      </button>
      <button
        type="button"
        onClick={() => submitEdit(f)}
        disabled={saving || !valid}
        className="h-10 rounded-full bg-slate-900 px-5 text-[14px] font-semibold text-white transition-[opacity,transform] active:scale-[0.98] disabled:opacity-30 dark:bg-white dark:text-slate-900"
      >
        {saving ? t('ariaStudio.pinnedEntry.saving') : t('ariaStudio.pinnedEntry.saveField')}
      </button>
    </div>
  );

  const roomEditor = (f) => (
    <div
      data-room-editor=""
      className="my-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.18)] dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40"
    >
      <p className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
        <Pencil className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        {t('ariaStudio.pinnedEntry.editField', { field: t(f.labelKey) })}
      </p>
      {f.key === 'dates' ? (
        <>
          <div className={`grid gap-3 ${draft.isCurrent ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <label className="block min-w-0">
              <span className={ROOM_INPUT_LABEL}>{t('ariaStudio.roleCapture.started')}</span>
              <input
                type="text"
                value={draft.start}
                ref={editorInputRef}
                onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))}
                onKeyDown={onEditorKeyDown(f, datesEditValid)}
                placeholder={t('ariaStudio.roleCapture.startedPlaceholder')}
                className={ROOM_INPUT}
              />
            </label>
            {/* Hidden rather than disabled while current: there is no end date to
                correct on a role that hasn't ended. */}
            {!draft.isCurrent && (
              <label className="block min-w-0">
                <span className={ROOM_INPUT_LABEL}>{t('ariaStudio.roleCapture.ended')}</span>
                <input
                  type="text"
                  value={draft.end}
                  onChange={(e) => setDraft((d) => ({ ...d, end: e.target.value }))}
                  onKeyDown={onEditorKeyDown(f, datesEditValid)}
                  placeholder={t('ariaStudio.roleCapture.endedPlaceholder')}
                  className={ROOM_INPUT}
                />
              </label>
            )}
          </div>
          {/* A switch, drawn over a real checkbox so it still reads as one to a screen
              reader and to the keyboard. */}
          <label className="mt-4 flex cursor-pointer items-center justify-between gap-3">
            <span className="text-[15px] text-slate-700 dark:text-slate-200">
              {t('ariaStudio.roleCapture.stillWorkHere')}
            </span>
            <span className="relative inline-flex shrink-0">
              <input
                type="checkbox"
                checked={draft.isCurrent}
                onChange={(e) => setDraft((d) => ({ ...d, isCurrent: e.target.checked }))}
                className="peer sr-only"
              />
              <span
                className="h-7 w-12 rounded-full bg-slate-200 transition-colors peer-checked:bg-emerald-500 peer-focus-visible:ring-4 peer-focus-visible:ring-emerald-500/20 dark:bg-slate-700"
                aria-hidden="true"
              />
              <span
                className="pointer-events-none absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5"
                aria-hidden="true"
              />
            </span>
          </label>
          {roomActions(f, datesEditValid)}
        </>
      ) : (
        <>
          <input
            type="text"
            value={draft.text}
            ref={editorInputRef}
            onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
            onKeyDown={onEditorKeyDown(f, textEditValid(f.key))}
            aria-label={t('ariaStudio.pinnedEntry.editField', { field: t(f.labelKey) })}
            className={ROOM_INPUT}
          />
          {roomActions(f, textEditValid(f.key))}
        </>
      )}
    </div>
  );

  const renderRoomFields = () =>
    fields.map((f) => {
      if (editingKey === f.key) return <div key={f.key}>{roomEditor(f)}</div>;
      const value = valueFor(f.key);
      const asking = f.key === firstPendingKey;
      return (
        <div key={f.key} data-room-row={f.key} className="flex items-center gap-3.5 py-4">
          <span
            aria-hidden="true"
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
              f.done
                ? 'bg-emerald-500 text-white'
                : asking
                  ? 'border-[1.5px] border-emerald-500'
                  : 'border-[1.5px] border-dashed border-slate-300 dark:border-slate-600'
            }`}
          >
            {f.done ? (
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
            ) : asking ? (
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500 motion-reduce:animate-none" />
            ) : null}
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-[12.5px] font-medium text-slate-500 dark:text-slate-400">
              {t(f.labelKey)}
            </dt>
            <dd
              className={`mt-0.5 break-words text-[16.5px] leading-snug ${
                f.done
                  ? 'text-slate-900 dark:text-white'
                  : asking
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {f.done && value
                ? value
                : asking
                  ? t('ariaStudio.pinnedEntry.askingNow')
                  : f.optional
                    ? t('ariaStudio.pinnedEntry.optional')
                    : t('ariaStudio.pinnedEntry.notYet')}
            </dd>
          </div>
          {canEdit(f) && (
            <button
              type="button"
              onClick={() => startEditing(f)}
              aria-label={t('ariaStudio.pinnedEntry.editField', { field: t(f.labelKey) })}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      );
    });

  if (variant === 'pill') {
    const place = entry.company || entry.school || '';
    const roomTitle = entry.title || entry.degree || t(copy.blankKey);
    const progressLine = t('ariaStudio.pinnedEntry.progress', { done, total });
    const complete = done >= total;
    const stillToGo = fields.filter((f) => !f.done && !f.optional).map((f) => t(f.labelKey));
    const closeRoom = () => {
      setEditingKey(null);
      setOpen(false);
    };
    return (
      <>
        <button
          type="button"
          data-building-pill=""
          onClick={toggleOpen}
          aria-expanded={open}
          aria-label={t('ariaStudio.pinnedEntry.openRoom', { title: heading })}
          title={heading}
          className={`pointer-events-auto flex h-11 w-full min-w-0 max-w-full items-center gap-2 rounded-full pl-1.5 pr-3.5 text-left transition-colors sm:w-auto sm:max-w-[420px] ${PILL_CHROME}`}
        >
          {/* The same living icon the card had: the role is being worked on right now. */}
          <span
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/10"
            aria-hidden="true"
          >
            <span className="absolute inline-flex h-8 w-8 animate-ping rounded-full bg-emerald-400/25 motion-reduce:animate-none" />
            <SectionIcon
              section={section}
              className="relative h-4 w-4 text-emerald-600 dark:text-emerald-400"
            />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[14px] font-bold leading-[18px] text-slate-900 dark:text-white">
              {heading}
            </span>
            <span
              key={`pill-progress-${messagePulse}`}
              className={`truncate text-[11.5px] leading-[15px] ${
                done === total
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t(copy.labelKey)} · {done}/{total}
              {bulletTotal > 0
                ? ` · ${t('ariaStudio.pinnedEntry.savedBullets', { n: bulletTotal })}`
                : ''}
            </span>
          </span>
          {reviewHint && (
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
              title={reviewHint}
              aria-hidden="true"
            />
          )}
        </button>

        <FocusRoom
          open={open}
          onClose={closeRoom}
          label={heading}
          eyebrow={t(copy.labelKey)}
          icon={<SectionIcon section={section} className="h-3.5 w-3.5" />}
          title={roomTitle}
          subtitle={[place, progressLine].filter(Boolean).join(' · ')}
          footer={
            <div className="flex flex-col gap-2.5">
              {/* While a field is still missing there is no greyed-out "Next role" to
                  stare at: the room says what's left and the main button takes you
                  back to ARIA to answer it. Once everything is in, it becomes Next. */}
              {!complete && stillToGo.length > 0 && (
                <p className="px-1 text-center text-[13px] text-slate-500 dark:text-slate-400">
                  {t('ariaStudio.pinnedEntry.stillToGo', { fields: stillToGo.join(', ') })}
                </p>
              )}
              {complete ? (
                <button
                  type="button"
                  onClick={onNextRole}
                  disabled={busy}
                  className="h-12 w-full rounded-full bg-slate-900 text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-slate-900"
                >
                  {busy === 'next' ? t('ariaStudio.pinnedEntry.saving') : t(copy.nextKey)}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={closeRoom}
                  className="h-12 w-full rounded-full bg-slate-900 text-[15px] font-semibold text-white transition-transform active:scale-[0.98] dark:bg-white dark:text-slate-900"
                >
                  {t('ariaStudio.pinnedEntry.backToAria')}
                </button>
              )}
              <button
                type="button"
                onClick={onDone}
                disabled={busy}
                className="h-12 w-full rounded-full border border-slate-200 bg-white text-[15px] font-semibold text-slate-800 transition-colors hover:border-slate-300 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600"
              >
                {busy === 'done' ? t('ariaStudio.pinnedEntry.finishing') : t(copy.doneKey)}
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={busy}
                  className="mx-auto px-3 py-1 text-[13px] font-medium text-slate-400 transition-colors hover:text-rose-600 disabled:opacity-50 dark:text-slate-500 dark:hover:text-rose-400"
                >
                  {t('ariaStudio.pinnedEntry.cancel')}
                </button>
              )}
            </div>
          }
        >
          {/* How far along: one short segment per field, filled as ARIA captures it, so
              it reads at a glance without counting. */}
          <div
            className="flex gap-1.5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-label={progressLine}
          >
            {Array.from({ length: total }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${
                  i < done ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <dl
            className={`ar-room-list mt-4 ${ROOM_LIST}`}
            aria-label={t('ariaStudio.pinnedEntry.detailsPanel')}
          >
            {renderRoomFields()}
          </dl>

          {bullets.length > 0 && (
            <section className="mt-8" aria-label={t('ariaStudio.pinnedEntry.achievementsList')}>
              <h3 className="flex items-baseline gap-2 text-[17px] font-semibold text-slate-900 dark:text-white">
                {t('ariaStudio.pinnedEntry.achievementsList')}
                <span className="text-[13px] font-medium text-slate-400">{bullets.length}</span>
              </h3>
              <ul className={`ar-room-list ar-room-bullets mt-2 ${ROOM_LIST}`}>
                {bullets.map((b, i) => (
                  <li
                    key={i}
                    className="flex gap-3 py-3.5 text-[15.5px] leading-relaxed text-slate-800 dark:text-slate-100"
                  >
                    <span
                      className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                      aria-hidden="true"
                    />
                    <span className="min-w-0">{b}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </FocusRoom>
      </>
    );
  }

  return (
    // Only the HEADER occupies space in the transcript; the body hangs off it absolutely.
    // This is what makes opening the card a dropdown rather than a reflow — an in-flow
    // body grows the scroller's content by its full height and shoves the whole
    // conversation down the moment you tap the chevron.
    //
    // The interaction handlers live out here, on the wrapper, precisely because the body
    // is no longer a descendant of the bordered header: hung off the header instead, a
    // pointer moving from header into body would read as leaving the card and let the
    // idle timer close it mid-read.
    <div
      className="ar-build relative"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onTouchStart={bumpActivity}
      onFocusCapture={() => setInteracting(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false);
      }}
    >
      <div
        className={`rounded-xl ${CARD_CHROME} ${
          // Square off where the body meets it, so the two boxes read as one sheet.
          open ? 'rounded-b-none' : ''
        }`}
      >
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-left"
        >
          {/* THE SAME LANGUAGE AS THE REQUIREMENT BAR — no fill, no separate status dot.
              It carried both a pulsing circle AND an icon AND a filled chip to say one
              thing: an interview is open. Three devices for one fact, and the chip's
              background made a label out of it. The icon does the living now, exactly as
              the briefcase does above the composer, and the word sits in the same quiet
              mono as every other eyebrow on the screen. */}
          <span
            role="status"
            title={t('ariaStudio.pinnedEntry.liveStatus')}
            className="shrink-0 inline-flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500"
          >
            <span className="relative flex h-4 w-4 items-center justify-center" aria-hidden="true">
              <span className="absolute inline-flex h-4 w-4 animate-ping rounded-full bg-emerald-400/40 motion-reduce:animate-none" />
              <SectionIcon
                section={section}
                className="relative w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
              />
            </span>
            <span>{t(copy.labelKey)}</span>
          </span>
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-slate-800 dark:text-slate-100">
            {heading}
          </span>
          {/* The n/n counter, and the pulse target for a section with NO bullets.
              messagePulse fires whenever something just landed on this entry; it used to
              decorate the bullet chip only, which is gated on bulletTotal > 0 — so in
              education, the one section that never has bullets, the nudge had nothing to
              land on and silently did nothing. */}
          <span
            key={`entry-progress-${bulletTotal > 0 ? 0 : messagePulse}`}
            className={`relative shrink-0 font-mono text-[12px] font-bold tabular-nums ${
              done === total
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-400 dark:text-slate-500'
            } ${
              messagePulse > 0 && bulletTotal === 0
                ? 'animate-[bounce_0.8s_ease-in-out_2] motion-reduce:animate-none'
                : ''
            }`}
          >
            {messagePulse > 0 && bulletTotal === 0 && (
              <span
                className="absolute -inset-1 rounded-full bg-emerald-400/60 opacity-0 animate-[ping_0.9s_cubic-bezier(0,0,0.2,1)_1] motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">
              {done}/{total}
            </span>
          </span>
          {bulletTotal > 0 && (
            <span
              key={`saved-bullets-${messagePulse}`}
              role="status"
              className={`relative shrink-0 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400 ${
                messagePulse > 0
                  ? 'animate-[bounce_0.8s_ease-in-out_2] motion-reduce:animate-none'
                  : ''
              }`}
              title={t('ariaStudio.pinnedEntry.savedBullets', { n: bulletTotal })}
            >
              {messagePulse > 0 && (
                <span
                  className="absolute inset-0 rounded-full bg-emerald-400/60 opacity-0 animate-[ping_0.9s_cubic-bezier(0,0,0.2,1)_1] motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              <MessageSquare className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
              <span className="relative z-10 font-mono text-[10px] font-bold tabular-nums">
                {bulletTotal}
              </span>
              <span className="sr-only">
                {t('ariaStudio.pinnedEntry.savedBullets', { n: bulletTotal })}
              </span>
            </span>
          )}
          <ChevronDown
            className={`shrink-0 w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {reviewHint && !open && (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              onReviewHintOpen?.();
            }}
            className="w-full border-t border-slate-100 dark:border-slate-800 px-3 py-1.5 flex items-center justify-end gap-1.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/10 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            {reviewHint}
          </button>
        )}
      </div>

      {/* `top-full` pins it to the header's bottom edge; `left/right-0` span the wrapper,
          which is the header's border box, so the two line up exactly. The header's own
          bottom border is the divider between them — hence `border-t-0` here, or the
          seam would be a double hairline. */}
      {/* INERT while collapsed. opacity-0 hides this from sight but not from the browser:
          the buttons inside stayed in the accessibility tree and in the tab order, so a
          keyboard user could focus "Done with education" on a panel they could not see —
          and once the same two actions were also offered in the chat, a screen reader
          announced each of them twice. pointer-events-none only ever stopped the mouse. */}
      <div
        inert={!open}
        aria-hidden={!open}
        className={`absolute left-0 right-0 top-full z-10 grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className={`overflow-hidden rounded-b-xl ${CARD_CHROME} border-t-0`}>
          {/* ONE SCROLLER, BOUNDED BY THE CHAT AREA — not by the window.
              The bullets used to be the only thing that scrolled, capped at
              min(34vh, 260px), on the theory that fixed fields plus a capped list plus
              the action row would always fit. They did not. `vh` measures the WINDOW,
              and everything docked under the conversation — the requirement bar, the
              composer, the AI notice, the two call chips — is height this panel does not
              have. On a laptop at 100% that arithmetic put "Next role" and "Done with
              work history" behind the composer, so the two ways out of a role were
              invisible and nothing on screen said where they had gone.
              So the whole body scrolls against the scroller's REAL height (published by
              StudioChat as --studio-chat-h; the vh fallback only applies before the first
              measurement), and the decisions are pinned to the bottom of it. They are now
              on screen whenever any part of this panel is, at any content length — and a
              nested scroll-within-a-scroll is gone with it. */}
          <div
            // A scroll container unreachable by keyboard is a WCAG 2.1.1 failure — it has
            // to take focus for arrows/PageDown to move it.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            role="group"
            aria-label={t('ariaStudio.pinnedEntry.detailsPanel')}
            onScroll={bumpActivity}
            className="custom-scrollbar max-h-[calc(var(--studio-chat-h,70vh)-4rem)] overflow-y-auto overscroll-contain px-3 pt-2.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 dark:focus-visible:ring-slate-600"
          >
            <dl className="space-y-1.5">{renderFields()}</dl>

            {/* No longer its own scroller — the body above is. A role can collect a dozen
                achievements and they simply run on; the pinned action row below is what
                stops them burying the way out. */}
            {bullets.length > 0 && (
              <div
                role="group"
                aria-label={t('ariaStudio.pinnedEntry.achievementsList')}
                className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800"
              >
                <ul className="space-y-1">
                  {bullets.map((b, i) => (
                    <li
                      key={i}
                      className="flex gap-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300"
                    >
                      {/* A list glyph — decoration, not Aria and not an action. */}
                      <span className="shrink-0 text-slate-400 dark:text-slate-500">•</span>
                      <span className="min-w-0">{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* On a phone the two decisions — carry on, or close the section — go
                full-width and stacked; the two quiet controls stay on one row beneath
                them. `sm:contents` dissolves that sub-row from `sm` up, so Edit and Cancel
                become direct children of this flex row again and Cancel's `ml-auto` keeps
                pushing it to the far right exactly as before. */}
            {/* PINNED TO THE BOTTOM OF THE PANEL. These two are the only ways out of a
                role interview; a user who cannot see them has to work out that the answer
                is to scroll a box they may not know scrolls. Sticky, so they ride at the
                foot of the panel however long the achievements get. The negative margin
                cancels the body's side padding so the bar spans the full card width, and
                the translucent fill matches the card's own so content scrolls under it
                rather than through it. */}
            <div className="sticky bottom-0 -mx-3 mt-3 flex flex-col gap-2 border-t border-slate-100 bg-white/95 px-3 pb-3 pt-2.5 backdrop-blur sm:flex-row sm:flex-wrap sm:items-center dark:border-slate-800 dark:bg-slate-900/95">
              <button
                type="button"
                onClick={onNextRole}
                disabled={busy || done < total}
                title={done < total ? t('ariaStudio.pinnedEntry.finishFirst') : undefined}
                className="btn-primary w-full sm:w-auto px-3.5 py-2.5 sm:py-1.5 text-[14px] disabled:opacity-40"
              >
                {busy === 'next' ? t('ariaStudio.pinnedEntry.saving') : t(copy.nextKey)}
              </button>
              <button
                type="button"
                onClick={onDone}
                disabled={busy}
                className="w-full sm:w-auto text-[12px] font-semibold px-3 py-2.5 sm:py-1.5 rounded-lg sm:rounded-full border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                {busy === 'done' ? t('ariaStudio.pinnedEntry.finishing') : t(copy.doneKey)}
              </button>
              <div className="flex w-full items-center sm:contents">
                {onEdit && (
                  <button
                    type="button"
                    onClick={onEdit}
                    disabled={busy}
                    className="text-[12px] font-semibold px-2 py-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-950 dark:hover:text-white transition-colors disabled:opacity-50"
                  >
                    ✎ {t('ariaStudio.pinnedEntry.edit')}
                  </button>
                )}
                {/* DANGER, not another quiet grey link. It is the only control here that
                  throws work away, and it sat in the same muted grey as "Edit" — which
                  made the one destructive action the least visible thing in the row.
                  Rose text on a hover fill, not a filled button: it must read as serious
                  without competing with "Next role" for the primary slot. */}
                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    disabled={busy}
                    className="ml-auto text-[12px] font-semibold px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 transition-colors disabled:opacity-50"
                  >
                    {t('ariaStudio.pinnedEntry.cancel')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PinnedEntryCard;
