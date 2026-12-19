import React, { useEffect, useMemo, useState } from 'react';
import AriaCallScreen from '../components/ariaStudio/AriaCallScreen';
import CallBulletsSheet from '../components/ariaStudio/CallBulletsSheet';
import { applyPaletteClass, isPalette, DEFAULT_PALETTE } from '../utils/palette';

// SCREENSHOT HARNESS — sample data only, never merged. Shows the new call screen and the
// hold sheet without a microphone, a signed-in account or a paid call.
//   /__call-demo?view=hold|listening|handsfree|sheet|write&palette=starfield
const BULLETS = [
  'Taught maths to three JSS2 classes of about 40 students at Government Secondary School, Ikeja.',
  'Set and marked weekly class tests and shared the results with the head of department.',
  'Led the school health club as a CDS project.',
  'Helped prepare the second-term exam timetable.',
];

export default function CallDemo() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view') || 'hold';
  const palette = isPalette(params.get('palette')) ? params.get('palette') : DEFAULT_PALETTE;
  const [selected, setSelected] = useState(() => new Set([0, 1]));
  const [pressing, setPressing] = useState(view === 'listening');
  const picks = useMemo(() => new Set([0, 1]), []);

  // The layout clears palette classes on routes it does not know, after this effect runs,
  // so the harness re-applies its palette once the page has settled.
  useEffect(() => {
    const id = setInterval(() => applyPaletteClass(palette, true), 300);
    return () => {
      clearInterval(id);
      applyPaletteClass(palette, false);
    };
  }, [palette]);

  const sheetView = view === 'sheet' || view === 'write';
  const toggle = (i) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <AriaCallScreen
      state={view === 'handsfree' ? 'listening' : 'speaking'}
      ariaLine="What did a normal week look like at your PPA?"
      entryLabel="NYSC"
      elapsedSec={252}
      secondsLeft={348}
      talkMode={view === 'handsfree' ? 'hands-free' : 'hold'}
      pressing={pressing}
      holding={sheetView}
      onCollapse={() => {}}
      onTalkModeChange={() => {}}
      onPressTalk={() => setPressing(true)}
      onReleaseTalk={() => setPressing(false)}
      onToggleMute={() => {}}
      onEnd={() => {}}
      onCloseHold={() => {}}
      holdContent={
        <CallBulletsSheet
          title="NYSC"
          stage={view === 'write' ? 'picking' : 'results'}
          count={6}
          per={2}
          rec={6}
          onCount={() => {}}
          onWrite={() => {}}
          bullets={BULLETS}
          picks={picks}
          selected={selected}
          onToggle={toggle}
          canListen
          onListenPicks={() => {}}
          onReadAll={() => {}}
          onStopReading={() => {}}
          onSave={() => {}}
          onReroll={() => {}}
        />
      }
    />
  );
}
