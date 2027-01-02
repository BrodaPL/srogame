import type { ClientPlanetDto, PlayerSession } from '../../models/game-api-types';

type Identity = Pick<PlayerSession, 'currentGameId' | 'id' | 'playerId'>;
function key(session: Identity): string {
  return `srogame:colony:${session.id}:${session.currentGameId}:${session.playerId ?? ''}`;
}

export function colonyId(planet: ClientPlanetDto): string {
  const { x, y, z } = planet.coordinates;
  return `${x}:${y}:${z}`;
}

export function rememberColony(session: Identity | null, planet: ClientPlanetDto): void {
  if (!session?.currentGameId || !planet.info.isOwnedByViewer) return;
  try {
    localStorage.setItem(key(session), colonyId(planet));
  } catch { /* Optional preference, e.g. storage may be disabled. */ }
}

export function restoreColony(session: Identity, owned: ClientPlanetDto[]): string | null {
  if (owned.length === 0) return null;
  let previous: string | null = null;
  try {
    if (session.currentGameId) previous = localStorage.getItem(key(session));
  } catch { /* Use the first owned colony. */ }
  return colonyId(owned.find(planet => colonyId(planet) === previous) ?? owned[0]);
}
