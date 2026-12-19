import React from 'react';

// The small mark before a fit label: full for a strong fit, half for a good one, an open
// ring for a stretch. Ink, not traffic-light colours: a stretch is a job worth a look,
// never a red mark against the person.
const FitDot = ({ level, className = '' }) => {
  const base = `inline-block h-2.5 w-2.5 shrink-0 rounded-full ${className}`;
  if (level === 'strong')
    return <span aria-hidden="true" className={`${base} bg-[#1c2a5e] dark:bg-slate-100`} />;
  if (level === 'good')
    return (
      <span
        aria-hidden="true"
        className={`${base} border-[1.5px] border-[#1c2a5e] text-[#1c2a5e] dark:border-slate-100 dark:text-slate-100`}
        style={{ background: 'linear-gradient(90deg, currentColor 50%, transparent 50%)' }}
      />
    );
  return (
    <span
      aria-hidden="true"
      className={`${base} border-[1.5px] border-slate-400 dark:border-slate-500`}
    />
  );
};

export default FitDot;
