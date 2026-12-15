import { useEffect, useRef } from 'react';
import { organGroups, type AtlasSignals, type OrganGroup } from '../../engine/organEvidence';
const storageKey = 'insilico.fabrica.study.v1';

export function FabricaAtlas({ onSelect, snapshot }: { onSelect: (key: string) => void; snapshot: AtlasSignals }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(snapshot);
  useEffect(() => {
    latest.current = snapshot;
    frame.current?.contentWindow?.postMessage({ type: 'insilico-atlas-signals', snapshot }, '*');
  }, [snapshot]);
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
          if (saved) state = JSON.parse(saved);
        } catch { /* Continue with an empty notebook. */ }
        target.postMessage({ ...state, type: 'insilico-atlas-state' }, '*');
        target.postMessage({ type: 'insilico-atlas-signals', snapshot: latest.current }, '*');
      }
      if (message?.type === 'insilico-atlas-save') {
        try {
          const value = JSON.stringify({ notes: message.notes, quizProgress: message.quizProgress });
          if (value.length <= 500_000) localStorage.setItem(storageKey, value);
        } catch { /* Keep the interactive atlas usable when storage is blocked. */ }
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onSelect]);
  return <iframe ref={frame} className="fabrica-atlas-frame" title="Fabrica organ atlas"
    sandbox="allow-scripts" src="/fabrica/index.html" onLoad={() => {
      frame.current?.contentWindow?.postMessage({ type: 'insilico-atlas-signals', snapshot: latest.current }, '*');
    }} />;
}
