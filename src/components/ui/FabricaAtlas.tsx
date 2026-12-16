import { useEffect, useRef } from 'react';
import { organGroups, type AtlasSignals, type OrganGroup } from '../../engine/organEvidence';
const storageKey = 'insilico.fabrica.study.v1';

function sendSnapshot(target: Window, snapshot: AtlasSignals) {
  const selectedOrgan = Object.entries(organGroups).find(([, group]) =>
    group.keys.includes(snapshot.selectedKey ?? ''))?.[0];
  target.postMessage({ type: 'insilico-atlas-signals', snapshot, selectedOrgan }, '*');
}

export function FabricaAtlas({ onSelect, snapshot, visible }: {
  onSelect: (key: string) => void; snapshot: AtlasSignals; visible: boolean;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(snapshot);
  useEffect(() => {
    latest.current = snapshot;
    if (!visible) return;
    if (frame.current?.contentWindow) sendSnapshot(frame.current.contentWindow, snapshot);
  }, [snapshot, visible]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      const target = frame.current?.contentWindow;
      if (!target || event.source !== target || event.origin !== 'null') return;
      const message = event.data;
      if (message?.type === 'insilico-atlas-select' && typeof message.organ === 'string' && Object.prototype.hasOwnProperty.call(organGroups, message.organ)) {
        onSelect(organGroups[message.organ as OrganGroup].keys[0]);
      }
      if (message?.type === 'insilico-atlas-load') {
        let state = { notes: {}, quizProgress: {} };
        try {
          const saved = localStorage.getItem(storageKey);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed?.notes && typeof parsed.notes === 'object' && !Array.isArray(parsed.notes)) state.notes = parsed.notes;
            if (parsed?.quizProgress && typeof parsed.quizProgress === 'object' && !Array.isArray(parsed.quizProgress)) state.quizProgress = parsed.quizProgress;
          }
        } catch { /* Continue with an empty notebook. */ }
        target.postMessage({ ...state, type: 'insilico-atlas-state' }, '*');
        sendSnapshot(target, latest.current);
      }
      if (message?.type === 'insilico-atlas-save') {
        let saved = false;
        try {
          const value = JSON.stringify({ notes: message.notes, quizProgress: message.quizProgress });
          if (value.length <= 500_000) {
            localStorage.setItem(storageKey, value);
            saved = true;
          }
        } catch { /* The frame reports the failed write below. */ }
        target.postMessage({ type: 'insilico-atlas-save-result', saved }, '*');
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onSelect]);
  return <iframe ref={frame} className="fabrica-atlas-frame" title="Fabrica organ atlas"
    sandbox="allow-scripts" src={import.meta.env.BASE_URL + 'fabrica/index.html'} onLoad={() => {
      if (frame.current?.contentWindow) sendSnapshot(frame.current.contentWindow, latest.current);
    }} />;
}
