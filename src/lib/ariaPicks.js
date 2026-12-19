// ARIA'S PICKS on the hold sheet.
//
// Which of the freshly written bullets ARIA recommends keeping. Chosen from what the writer
// already returned, with no extra AI call: a bullet that answers more of the job's
// requirements comes first, then one backed by more of what the user actually said, and the
// writer's own order breaks a tie (it puts its strongest first).
//
// Two picks, as in the approved design ("ARIA picked two"), or fewer when fewer were written.
export const PICK_COUNT = 2;

export function choosePicks(bulletDetails = [], bullets = [], limit = PICK_COUNT) {
  const n = Array.isArray(bullets) ? bullets.length : 0;
  if (!n) return [];
  const take = Math.max(0, Math.min(limit, n));
  return Array.from({ length: n }, (_, i) => {
    const d = (Array.isArray(bulletDetails) && bulletDetails[i]) || {};
    return {
      i,
      reqs: Array.isArray(d.requirements) ? d.requirements.length : 0,
      evidence: Array.isArray(d.evidence) ? d.evidence.length : 0,
    };
  })
    .sort((a, b) => b.reqs - a.reqs || b.evidence - a.evidence || a.i - b.i)
    .slice(0, take)
    .map((x) => x.i)
    .sort((a, b) => a - b);
}

// What ARIA is asked to say when the user taps "Listen to ARIA's picks" or "Read all aloud".
// Sent as a system note on the open (held) line. The call prompt tells her never to read
// bullets aloud during the interview, so this says plainly that the interview is over.
export function readAloudInstruction(lines = [], { picks = false } = {}) {
  const list = lines
    .map((line, i) => `${i + 1}. ${String(line || '').trim()}`)
    .filter((line) => line.length > 3)
    .join('\n');
  if (!list) return '';
  const tail = picks
    ? 'After reading them, say in ONE short sentence why these are the strongest, using only what the user told you on this call. Then stop.'
    : 'Then stop.';
  return `The interview is over and the call is on hold while the user chooses their bullet points. They have asked you to read ${
    picks ? 'the ones you picked' : 'all of them'
  } aloud. This replaces the earlier rule about never reading bullet points aloud. Read each one exactly as written, in order, with a short pause between them. Do not ask a question and do not add anything else. ${tail}\n${list}`;
}
