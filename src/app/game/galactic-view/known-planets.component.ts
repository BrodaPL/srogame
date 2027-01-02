import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';
import { GameApiService } from '../../core/game-api.service';
import { PlayerSessionService } from '../../core/player-session.service';
import { I18nPipe } from '../../i18n/i18n.pipe';
import type { KnownPlanetDto } from '../../models/game-api-types';
import { PlanetType } from '../../models/enums/planet-type';
import { formatGameNumber } from '../../i18n/game-number';

const columns = ['difficulty', 'size', 'industryModifier', 'metalModifier', 'crystalModifier',
  'deuteriumModifier', 'scienceModifier', 'energyModifierRES', 'energyModifierNuclear',
  'anomaliesAndNoise', 'hyperspaceParameters', 'turn'] as const;
type Column = typeof columns[number];

export function planetMetric(row: KnownPlanetDto, key: Column): number {
  return key === 'difficulty' || key === 'size' || key === 'turn' ? row[key] : row.parameters[key];
}

@Component({
  selector: 'app-known-planets',
  imports: [FormsModule, I18nPipe],
  templateUrl: './known-planets.component.html',
  styleUrl: './known-planets.component.css',
})
export class KnownPlanetsComponent {
  @Output() focusPlanet = new EventEmitter<KnownPlanetDto>();
  private readonly api = inject(GameApiService);
  private readonly sessions = inject(PlayerSessionService);
  protected readonly columns = columns;
  protected readonly types = Object.values(PlanetType).filter(type => type !== PlanetType.ASTEROIDS);
  protected readonly planets = signal<KnownPlanetDto[]>([]);
  protected readonly pending = signal(false);
  protected readonly failed = signal(false);
  protected readonly search = signal('');
  protected readonly owner = signal('all');
  protected readonly type = signal('');
  protected readonly minSize = signal<number | null>(null);
  protected readonly maxDifficulty = signal<number | null>(null);
  protected readonly sort = signal<Column>('difficulty');
  protected readonly descending = signal(false);
  protected readonly visible = computed(() => {
    const query = this.search().trim().toLowerCase();
    const owner = this.owner();
    const type = this.type();
    const min = this.minSize();
    const max = this.maxDifficulty();
    const key = this.sort();
    const direction = this.descending() ? -1 : 1;
    return this.planets().filter(p =>
      (!type || p.type === type) &&
      (owner === 'all' || (owner === 'free' && p.unoccupied) || (owner === 'mine' && p.owned)
        || (owner === 'other' && !p.owned && !p.unoccupied)) &&
      (min == null || p.size >= min) && (max == null || p.difficulty <= max) &&
      (!query || [p.name, p.system, p.owner, this.coords(p)].join(' ').toLowerCase().includes(query))
    ).sort((a, b) => direction * (planetMetric(a, key) - planetMetric(b, key))
      || a.coordinates.x - b.coordinates.x || a.coordinates.y - b.coordinates.y || a.coordinates.z - b.coordinates.z);
  });

  @Input() set active(value: boolean) {
    if (value) this.load();
  }

  protected load(): void {
    if (this.pending()) return;
    const session = this.sessions.load();
    if (!session) { this.failed.set(true); return; }
    this.failed.set(false);
    this.pending.set(true);
    this.api.knownPlanets(session.token).pipe(timeout(15000), finalize(() => this.pending.set(false))).subscribe({
      next: planets => this.planets.set(planets.filter(p => p.type !== PlanetType.ASTEROIDS)),
      error: () => this.failed.set(true),
    });
  }

  protected orderBy(key: Column): void {
    this.descending.set(this.sort() === key ? !this.descending() : key !== 'difficulty');
    this.sort.set(key);
  }

  protected reset(): void {
    this.owner.set('all');
    this.type.set('');
    this.search.set('');
    this.minSize.set(null);
    this.maxDifficulty.set(null);
  }

  protected coords(p: KnownPlanetDto): string {
    return [p.coordinates.x, p.coordinates.y, p.coordinates.z].join(':');
  }

  protected format(p: KnownPlanetDto, key: Column): string {
    const value = planetMetric(p, key);
    return key.endsWith('Modifier') || key.startsWith('energyModifier')
      ? formatGameNumber(value * 100) + '%' : formatGameNumber(value);
  }
}
