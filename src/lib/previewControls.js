// ONE CONTROL STYLE FOR THE WHOLE EDIT PANEL.
//
// The panel had grown four different treatments for the same kind of thing — a small,
// optional action on a section:
//
//   Edit / Draft with Aria (summary)   rounded-full, hairline slate-200 border
//   Add manually / Build with Aria     no border at all, a bare text button
//   Add skill                          square, DASHED slate-300 border
//   Suggest skills with Aria           square, solid slate-200 border
//
// Four shapes for one job, so nothing read as belonging to anything else, and the two
// borderless ones barely read as buttons.
//
// This is that one shape: the rounded pill the summary already used, with an INK border
// instead of a hairline. Ink because these controls are the panel's actual work — adding
// a role, asking Aria for skills — and a 200-weight border on white makes a control look
// disabled rather than quiet. Ink in dark mode is white; slate-900 on a slate-950 card
// would be a border you cannot see.
//
// Sized for a thumb on a phone (13.5px, a 36px-tall target) and stepped down to the old
// size from `sm:` up, where a pointer is precise.
export const PREVIEW_PILL =
  'inline-flex items-center gap-1.5 rounded-full border border-slate-900 px-3.5 py-2 sm:px-2.5 sm:py-1 ' +
  'text-[13.5px] sm:text-[11.5px] font-medium text-slate-700 transition-colors ' +
  'hover:bg-slate-900 hover:text-white ' +
  'dark:border-slate-200 dark:text-slate-200 dark:hover:bg-slate-100 dark:hover:text-slate-900 ' +
  'disabled:cursor-not-allowed disabled:opacity-40';

// Row-level controls (rename a group, delete an entry) USED to hide until the row was
// hovered, on hover-capable devices only:
//
//   opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100
//
// which meant every one of these was invisible on a desktop until you happened to move
// the pointer over the right row — including "Edit" and "Draft with Aria", the two things
// the panel exists for. It also made the panel behave differently on a laptop and a phone
// for no reason a user could see.
//
// They are visible now. They were already visible on touch, so this is not a new density
// so much as the end of a divergence — and they are quiet enough (small, slate-400) that
// showing them costs the document nothing.
export const ROW_CONTROL = 'opacity-100 transition-[opacity,color,border-color]';

// ONE INPUT STYLE FOR EVERY EDITOR IN THE PANEL.
//
// Each block had grown its own copy of a 12px input. On a phone that is a problem twice
// over: 12px is hard to read while typing, and iOS zooms the whole page into any input
// under 16px the moment it is focused, so every tap on a field jumped the layout. Phone
// inputs are 16px now, with a 44px-tall target, and step down from `sm:` up.
const FIELD_BASE =
  'rounded-xl border border-slate-200 bg-white px-3 py-2.5 sm:px-2.5 sm:py-1.5 ' +
  'text-[16px] sm:text-[12.5px] text-slate-800 placeholder-slate-400 outline-none ' +
  'transition-[border-color,box-shadow] focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 ' +
  'dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder-slate-500 ' +
  'dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20 ' +
  'disabled:cursor-not-allowed disabled:opacity-50';
export const PREVIEW_FIELD = `w-full ${FIELD_BASE}`;
export const PREVIEW_FIELD_INLINE = `min-w-0 flex-1 ${FIELD_BASE}`;
export const PREVIEW_FIELD_LABEL =
  'mb-1.5 block text-[13px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400';
// The small helper line inside a block ("Certifications", "Languages", a group name):
// plain words in sentence case, not 9px mono capitals that a phone can barely show.
export const PREVIEW_SUBHEAD =
  'text-[13px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400';
