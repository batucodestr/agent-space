import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { AgentSnapshot, AgentState } from '../../shared/protocol.ts';
import { useT } from '../../i18n/index.ts';
import { useOfficeStore } from '../../state/store.ts';
import type { AgentSim } from './crowd.ts';
import { useLabelLayout, type LabelEntry } from './labelLayout.ts';
import { SceneHtml } from '../util/SceneHtml.tsx';

const COMPACT_Z: [number, number] = [30, 10];
const EXPANDED_Z: [number, number] = [40, 31];

/** States that need the user's attention keep their text even in the compact tag. */
const LOUD_STATES: ReadonlySet<AgentState> = new Set(['waiting', 'error']);

interface Props {
  agent: AgentSnapshot;
  sim: AgentSim<AgentSnapshot>;
  selected: boolean;
  hovered: boolean;
  /** Anchor height above the floor (character root space). */
  y: number;
}

/**
 * Floating HTML name tag above a character.
 *  - compact (default): color dot, name and a state dot — several agents at one desk cluster
 *    stay readable; waiting/error also keep their state text (they need attention);
 *  - expanded (selected or hovered): name · state text · current tool.
 * Position/scale/opacity are driven by the shared LabelLayout (overlap-free stacking).
 */
export function AgentLabel({ agent, sim, selected, hovered, y }: Props) {
  const t = useT();
  const layout = useLabelLayout();
  const anchor = useRef<THREE.Group>(null);
  const inner = useRef<HTMLDivElement>(null);
  const entry = useRef<LabelEntry | null>(null);
  const dirty = useRef(true);

  const expanded = selected || hovered;
  const showState = expanded || LOUD_STATES.has(agent.state);
  const showTool = expanded && agent.state === 'working' && !!agent.currentTool;
  const name = agent.name.length > 22 ? `${agent.name.slice(0, 21)}…` : agent.name;
  const stateText = t(`state.${agent.state}`);

  // Content changed → re-measure on the next frame.
  useEffect(() => {
    dirty.current = true;
  }, [name, stateText, showState, showTool, agent.currentTool, selected]);

  useEffect(
    () => () => {
      if (entry.current && layout) layout.unregister(entry.current);
      entry.current = null;
    },
    [layout],
  );

  // Register lazily: Html renders its children in a separate root, so the element may appear a frame later.
  useFrame(() => {
    const el = inner.current;
    const a = anchor.current;
    if (!el || !a || !layout) return;
    if (!entry.current) {
      entry.current = layout.register({
        key: agent.key,
        anchor: a,
        el,
        w: el.offsetWidth,
        h: el.offsetHeight,
        opacity: () => sim.fade * (sim.state === 'disconnected' || sim.leaving ? 1.3 : 1),
      });
      dirty.current = false;
    } else if (dirty.current) {
      entry.current.w = el.offsetWidth;
      entry.current.h = el.offsetHeight;
      dirty.current = false;
    }
  });

  return (
    <group ref={anchor} position={[0, y, 0]}>
      {/* Expanded (hovered/selected) tags render above the compact ones. */}
      <SceneHtml zIndexRange={expanded ? EXPANDED_Z : COMPACT_Z}>
        <div style={{ transform: 'translate(-50%, -100%)' }}>
          <div ref={inner} style={{ transformOrigin: '50% 100%' }} className="o3-label-wrap">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                // The first-person avatar ("VOCÊ") is not an agent: nothing to select.
                if (useOfficeStore.getState().agents[agent.key]) useOfficeStore.getState().select(agent.key);
              }}
              onPointerEnter={() => useOfficeStore.getState().hover(agent.key)}
              onPointerLeave={() => {
                const st = useOfficeStore.getState();
                if (st.hoveredKey === agent.key) st.hover(null);
              }}
              className={`o3-label${selected ? ' sel' : hovered ? ' hover' : ''}${LOUD_STATES.has(agent.state) ? ' loud' : ''}`}
              aria-label={`${agent.name} — ${stateText}`}
            >
              <span className="o3-dot" style={{ backgroundColor: agent.color }} />
              <span>{name}</span>
              {showState ? (
                <span className={`o3-st ${agent.state}`}>· {stateText}</span>
              ) : (
                <span className={`o3-sdot ${agent.state}`} title={stateText} />
              )}
              {showTool && <span className="o3-tool">{agent.currentTool}</span>}
            </button>
            <span className="o3-stem" />
          </div>
        </div>
      </SceneHtml>
    </group>
  );
}
