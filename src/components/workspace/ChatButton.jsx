import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageCircle } from 'lucide-react';

// The way back to the chat from a page outside Aria Studio. The drawer no longer carries
// an "Aria Studio" link (GENIUS, Dec 2026: page links are handled by the nav now), so the
// page's header has this instead: the same round button as the menu one, with the chat
// icon the bottom nav uses for Chat.
const ChatButton = ({ className = '' }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const label = t('workspace.backToChat');
  return (
    <button
      type="button"
      onClick={() => navigate('/aria-studio')}
      aria-label={label}
      title={label}
      className={`flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-[0_2px_10px_rgba(15,23,42,0.08)] transition-colors hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:shadow-black/30 dark:hover:text-white dark:focus-visible:ring-slate-100 ${className}`}
    >
      <MessageCircle className="h-5 w-5 sm:h-4 sm:w-4" />
    </button>
  );
};

export default ChatButton;
