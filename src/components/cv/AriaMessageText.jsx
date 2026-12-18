import React, { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { useTranslation } from 'react-i18next';
import { healTail } from '../../lib/markdownTail';
import CopyMessageButton from './CopyMessageButton';

// Aria's words, as markdown.
//
// They used to be printed as a raw string in a <span>. The user's own bubble had
// `whitespace-pre-wrap`; Aria's did not — so her paragraph breaks collapsed into one long
// run and any **bold** she reached for showed its asterisks. Every reply arrived as a wall
// of text.
//
// Two things make this more than dropping <ReactMarkdown> in:
//
//  1. THE TYPEWRITER. A fresh reply types itself in, and the old one did that by returning
//     `text.slice(0, count)` — a bare string, which a parser cannot use. Worse, slicing
//     markdown mid-token puts the raw syntax on screen for a few frames: you would watch
//     "**bol" appear and then snap into bold. So the slice is HEALED before parsing (see
//     healTail) and the partial markup is never rendered at all.
//  2. THE ROW IS A FLEX COLUMN with a gap, and the orbit mark is its last child. Sibling
//     <p> elements would each become flex items and inherit that gap, and the mark would
//     stop being last. Everything therefore renders inside ONE block-level child.
//
// No rehype-raw: HTML in model output stays inert text, which is the right default for
// anything a model writes into a page.

const TYPE_CHARS_PER_TICK = 3;
const TYPE_TICK_MS = 16;

// Chat prose, not a document. Headings are deliberately flattened to bold text: index.css
// puts a display serif on every h1–h6 outside the CV templates, so one stray "##" would
// otherwise blow a bubble apart.
const boldParagraph = (props) => <p className="mb-3 font-semibold last:mb-0">{props.children}</p>;

/**
 * The words of one rendered bullet, for the clipboard.
 *
 * Read off the RENDERED children rather than by slicing the markdown source on the node's
 * position offsets. Two reasons: the source is a moving target while the reply types
 * itself in, and the children are already the plain text the user is looking at — which
 * is what they expect to land on the clipboard.
 */
const childText = (node) => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(childText).join('');
  return childText(node?.props?.children);
};

// THE STARTERS, AS ROWS YOU CAN TAKE.
//
// While a role or project is being interviewed, Aria ends her question with two or three
// half-finished openings ("I cut ___ by ") for someone staring at an empty box. They used
// to come out as an ordinary bulleted list with a faint copy glyph squeezed in front of
// each line and the quote marks still on — they read like more of her prose, not like
// something to pick up and use.
//
// Now they sit in one soft grey group, a row each with a hairline between, the way a list
// of choices looks everywhere else in the Studio. The quote marks come off (the row is the
// quotation), the "___" becomes a visible blank to fill, and the copy control is a round
// button at the end of the row, always on screen rather than waiting for a hover that a
// phone never sends. Copying still gives the plain words, with the blank as "___".

const QUOTES = /^[\s"'“”‘’]+|[\s"'“”‘’]+$/g;
const BLANK = /_{3,}/;

// Drop the wrapping quote marks from the first and last runs of text.
const unquote = (children) => {
  const list = React.Children.toArray(children);
  if (!list.length) return list;
  const first = list[0];
  if (typeof first === 'string') list[0] = first.replace(/^[\s"'“”‘’]+/, '');
  const lastIndex = list.length - 1;
  const last = list[lastIndex];
  if (typeof last === 'string') list[lastIndex] = last.replace(/[\s"'“”‘’]+$/, '');
  return list;
};

// "___" → a drawn blank. Only plain text runs are touched; bold or a link stays as it is.
const withBlanks = (children, blankLabel) =>
  children.flatMap((child, i) => {
    if (typeof child !== 'string' || !BLANK.test(child)) return [child];
    return child.split(/(_{3,})/).map((part, j) =>
      BLANK.test(part) ? (
        <span
          key={`blank-${i}-${j}`}
          data-blank=""
          className="mx-0.5 inline-block w-10 translate-y-[3px] border-b-2 border-slate-300 dark:border-slate-600"
        >
          <span className="sr-only">{blankLabel}</span>
        </span>
      ) : (
        part
      )
    );
  });

const StarterList = (props) => (
  <ul
    data-starters=""
    className="mb-3 list-none divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white last:mb-0 dark:divide-white/[0.06] dark:border-slate-700 dark:bg-slate-900"
  >
    {props.children}
  </ul>
);

// `copyable` is off while the reply is still typing itself in: mid-type a row is a
// fragment, and a copy button beside it would hand over half a sentence.
const makeStarterItem = (copyable) => {
  const StarterItem = (props) => {
    const { t } = useTranslation();
    const text = childText(props.children).replace(QUOTES, '').trim();
    return (
      <li className="flex items-center gap-2 py-2.5 pl-4 pr-1.5">
        <span className="min-w-0 flex-1">
          {withBlanks(unquote(props.children), t('ariaStudio.chat.starterBlank'))}
        </span>
        {copyable && text ? (
          <CopyMessageButton
            text={text}
            compact
            reveal="starter-copy"
            className="h-9 w-9 shrink-0 justify-center rounded-full p-0! hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          />
        ) : (
          <span className="h-9 w-9 shrink-0" aria-hidden="true" />
        )}
      </li>
    );
  };
  return StarterItem;
};

const COMPONENTS = {
  p: (props) => <p className="mb-3 last:mb-0">{props.children}</p>,
  strong: (props) => <strong className="font-semibold">{props.children}</strong>,
  em: (props) => <em className="italic">{props.children}</em>,
  ul: (props) => <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0">{props.children}</ul>,
  ol: (props) => <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0">{props.children}</ol>,
  li: (props) => <li className="pl-0.5">{props.children}</li>,
  code: (props) => (
    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[15px] dark:bg-slate-800">
      {props.children}
    </code>
  ),
  a: (props) => (
    <a
      href={props.href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2"
    >
      {props.children}
    </a>
  ),
  blockquote: (props) => (
    <blockquote className="mb-3 border-l-2 border-slate-300 pl-3 last:mb-0 dark:border-slate-600">
      {props.children}
    </blockquote>
  ),
  hr: () => null,
  h1: boldParagraph,
  h2: boldParagraph,
  h3: boldParagraph,
  h4: boldParagraph,
  h5: boldParagraph,
  h6: boldParagraph,
};

// Same renderer, with the starters as rows. Built once at module scope rather than per
// render, so ReactMarkdown is not handed a new components object on every typewriter tick.
// Two of them: the rows take their shape from the first character typed (so nothing jumps
// when the reply finishes), and only the copy buttons wait for the end.
const COMPONENTS_STARTERS_TYPING = { ...COMPONENTS, ul: StarterList, li: makeStarterItem(false) };
const COMPONENTS_STARTERS = { ...COMPONENTS, ul: StarterList, li: makeStarterItem(true) };

/**
 * @param {object}   p
 * @param {string}   p.text   Aria's reply, as markdown
 * @param {boolean}  [p.typed]  already revealed (restored history) → render it whole
 * @param {boolean}  [p.reduce] prefers-reduced-motion → no typing, same as the old bailout
 * @param {Function} [p.onDone] fired once the reveal finishes; keeps StudioChat's
 *                              revealedRef contract so reopening a session never re-types
 * @param {boolean} [p.bulletCopy] give each bullet its own copy control. Off by default
 *                              and switched on only while a ROLE or PROJECT is being
 *                              interviewed — that is where her bullets are example
 *                              answers to reuse. Everywhere else they are just prose in
 *                              a list, and a control on every line would be clutter.
 */
// NOTHING THAT LOOKS LIKE A SERIALIZED OBJECT MAY BE SHOWN AS A MESSAGE.
//
// A user was once handed `{"reply":"That's an excellent example! ...","intent":"ready",...`
// as Aria's message, because the model ran out of budget mid-object and the server could
// not tell a truncated object from prose. Both halves of that are fixed on the server now —
// this is the last line of defence, in the single component every Aria message on every
// surface renders through, so no future caller can reintroduce it.
//
// A brace alone is not enough: prose can open with one. It takes a quoted key immediately
// after, which is what a serialized object always has and a sentence never does.
const looksLikeJsonObject = (value) => /^\s*\{\s*"[A-Za-z_$][\w$]*"\s*:/.test(String(value || ''));

const AriaMessageText = ({ text, typed = false, reduce = false, onDone, bulletCopy = false }) => {
  const { t } = useTranslation();
  const raw = String(text || '');
  const full = looksLikeJsonObject(raw) ? t('ariaStudio.chat.replyUnreadable') : raw;
  const [count, setCount] = useState(typed || reduce ? full.length : 0);

  useEffect(() => {
    if (typed) {
      setCount(full.length);
      return undefined;
    }
    if (reduce) {
      setCount(full.length);
      onDone?.();
      return undefined;
    }
    let n = 0;
    setCount(0);
    const id = setInterval(() => {
      n = Math.min(full.length, n + TYPE_CHARS_PER_TICK);
      setCount(n);
      if (n >= full.length) {
        clearInterval(id);
        onDone?.();
      }
    }, TYPE_TICK_MS);
    return () => clearInterval(id);
    // onDone is a fresh closure every render; re-running on it would restart the reveal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, typed, reduce]);

  const done = count >= full.length;
  const source = useMemo(() => (done ? full : healTail(full.slice(0, count))), [full, count, done]);

  // Copy buttons only once the reveal has finished. Mid-type, a bullet is a fragment — a
  // copy control beside it would hand over half a sentence.
  const components = bulletCopy
    ? done
      ? COMPONENTS_STARTERS
      : COMPONENTS_STARTERS_TYPING
    : COMPONENTS;

  return (
    // `break-words` belongs HERE rather than on each host: it was on three of the four
    // surfaces that render this and missing on the fourth, which is the kind of thing that
    // is only ever noticed by the one user who pastes a URL.
    <div className="aria-md break-words">
      <ReactMarkdown components={components}>{source}</ReactMarkdown>
    </div>
  );
};

export default AriaMessageText;
