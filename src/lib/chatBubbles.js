// The two chat bubbles, shared by StudioChat and the preview page (/__chat-look), so the
// screenshots of a change show exactly what the chat draws.
//
// ARIA's reply sits in a box like Duet's (GENIUS, Dec 20 2026): light grey here, white on
// ApplyRight's cream and a raised grey in dark mode (palettes.css). The user's bubble takes
// the theme's colour (palettes.css, .ar-user-bubble).
export const ARIA_BUBBLE =
  'ar-aria-bubble rounded-[22px] bg-[#f2f2f2] px-[18px] py-3 text-[17px] font-[450] leading-6 text-[#141414] break-words dark:bg-[#262626] dark:text-slate-50';

export const USER_BUBBLE =
  'ar-user-bubble bg-[rgb(242,240,240)] text-[rgb(31,31,31)] dark:bg-slate-800 dark:text-slate-50 rounded-[22px] px-[18px] py-3 text-[17px] leading-6 whitespace-pre-wrap break-words';
