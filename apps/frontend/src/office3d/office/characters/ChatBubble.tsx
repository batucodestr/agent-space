import { useOfficeStore } from '../../state/store.ts';
import { SceneHtml } from '../util/SceneHtml.tsx';

const MAX_CHARS = 180;

/** Speech balloon: the real text an agent just sent (agent.message event), shown for a few seconds by the bridge. */
export function ChatBubble({ agentKey, y, headY }: { agentKey: string; y: number; headY: number }) {
  const last = useOfficeStore((s) => {
    const list = s.chats[agentKey];
    return list && list.length ? list[list.length - 1] : undefined;
  });
  const viewingThisAgent = useOfficeStore((s) => s.viewMode === 'agentView' && s.viewAgentKey === agentKey);
  const close = useOfficeStore((s) => s.viewMode !== 'overview');
  if (!last || viewingThisAgent) return null;

  const shown = last.text.length > MAX_CHARS ? `${last.text.slice(0, MAX_CHARS)}…` : last.text;

  return (
    <group position={[0, close ? headY : y, 0]}>
      <SceneHtml zIndexRange={[45, 41]}>
        <div style={{ transform: close ? 'translate(48px, -100%)' : 'translate(-50%, -100%)' }} className={`o3-bubble-wrap${close ? ' near' : ''}`}>
          <div role="status" aria-live="polite" className="o3-bubble">{shown}</div>
        </div>
      </SceneHtml>
    </group>
  );
}
