import React from 'react';

// The drawer opener's glyph: three left-aligned lines, each shorter than the one above.
// GENIUS asked for this shape (the one Claude Duet's drawer button uses) in place of the
// sidebar-panel glyph. Drawn here rather than taken from an icon set, which has no line
// stack in quite this order. Sized and coloured like a lucide icon: pass a className.
const DrawerMenuIcon = ({ className = 'h-5 w-5', ...rest }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    aria-hidden="true"
    className={className}
    data-icon="drawer-menu"
    {...rest}
  >
    <path d="M4 6.5h16" />
    <path d="M4 12h12" />
    <path d="M4 17.5h7" />
  </svg>
);

export default DrawerMenuIcon;
