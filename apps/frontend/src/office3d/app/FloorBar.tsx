/**
 * Floor selector over the office (config.json `companies`): one tab per company plus "Other",
 * each with its agent count and a pulsing badge while someone there waits for the user.
 * Renders nothing when the service sends no floors (demo mode, or no companies configured),
 * except in the building view, where it lists every storey, ground floor first.
 */
import { useMemo } from 'react';
import { useT } from '../i18n/index.ts';
import { currentFloor, floorOf, floorTally, freeStoreyNumber, isFreeStorey, OTHER_FLOOR, storeyIndex, storeyOf } from '../state/floors.ts';
import { useOfficeStore } from '../state/store.ts';
import { useStoreys } from '../state/useStoreys.ts';

/** Name of a floor or storey for the user. */
export function useFloorName(): (id: string) => string {
  const t = useT();
  return (id) => (id === OTHER_FLOOR ? t('app.floors.other') : isFreeStorey(id) ? t('app.floors.free', { n: freeStoreyNumber(id) }) : id);
}

export function FloorBar() {
  const t = useT();
  const nameOf = useFloorName();
  const building = useOfficeStore((s) => s.settings.building);
  const whole = useOfficeStore((s) => s.wholeBuilding) && building;
  const companies = useOfficeStore((s) => s.connection.floors);
  const chosen = useOfficeStore((s) => s.floor);
  const agentsMap = useOfficeStore((s) => s.agents);
  const storeys = useStoreys();
  const agents = useMemo(() => Object.values(agentsMap), [agentsMap]);

  if (!building && companies.length === 0) return null;
  const list = building ? storeys : [...companies, OTHER_FLOOR];
  const floor = building ? storeys[storeyIndex(storeys, chosen)] : currentFloor(companies, chosen);

  const go = (id: string | null) => {
    const s = useOfficeStore.getState();
    s.follow(null);
    s.select(null);
    if (id === null) s.setWholeBuilding(true);
    else s.setFloor(id);
  };

  const tab = (active: boolean) => (active ? 'on' : '');

  return (
    <nav
      aria-label={t('app.floors.label')}
      className="o3-floors"
    >
      <div>
        {building && (
          <button type="button" aria-pressed={whole} onClick={() => go(null)} className={tab(whole)}>
            {t('app.floors.whole')}
          </button>
        )}
        {list.map((id, i) => {
          const n = floorTally(agents, id, building ? (a) => storeyOf(a, companies, storeys) : floorOf);
          const active = !whole && id === floor;
          return (
            <button key={id} type="button" aria-pressed={active} onClick={() => go(id)} className={tab(active)}>
              {building && <small>{i + 1}</small>}
              {nameOf(id)}
              {!isFreeStorey(id) && <small>{n.agents}</small>}
              {n.waiting > 0 && (
                <span
                  className="o3-wait"
                  title={t('app.floors.waiting', { count: n.waiting })}
                >
                  {n.waiting}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
