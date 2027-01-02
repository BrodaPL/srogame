import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ClientPlanetDto } from '../../models/game-api-types';
import { rememberColony, restoreColony } from './selected-colony';

const session = { id: 1, playerId: 7, currentGameId: 'galaxy-a' };
const planets = [0, 1].map(z => ({
  coordinates: { x: 2, y: 3, z }, info: { isOwnedByViewer: true }
} as ClientPlanetDto));

describe('active colony', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('remembers the last owned coordinates only for this account, game and player', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: data.get.bind(data), setItem: data.set.bind(data) });
    rememberColony(session, planets[1]);
    expect(restoreColony(session, planets)).toBe('2:3:1');
    expect(restoreColony({ ...session, id: 2 }, planets)).toBe('2:3:0');
    expect(restoreColony({ ...session, playerId: 8 }, planets)).toBe('2:3:0');
    expect(restoreColony({ ...session, currentGameId: 'galaxy-b' }, planets)).toBe('2:3:0');
    expect(restoreColony(session, [planets[0]])).toBe('2:3:0');
    expect(restoreColony(session, [])).toBeNull();
  });

  it('falls back to the first owned planet if storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    rememberColony(session, planets[1]);
    expect(restoreColony(session, planets)).toBe('2:3:0');
  });
});
