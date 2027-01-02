import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameApiService } from '../../core/game-api.service';
import { PlayerSessionService } from '../../core/player-session.service';
import { I18nPipe } from '../../i18n/i18n.pipe';
import type { ClientPlanetDto } from '../../models/game-api-types';
import { BuildingType } from '../../models/enums/building-type';
import { ShipType } from '../../models/enums/ship-type';
import { ManyShips } from '../../models/fleets/many-ships';
import { InfoPreviewComponent } from '../../shared/tooltip/info-preview.component';
import { finalize, timeout } from 'rxjs';

@Component({
  selector: 'app-colony-controls',
  imports: [RouterLink, InfoPreviewComponent, I18nPipe],
  template: `
    @if (planet.info.isOwnedByViewer) {
      <div class="controls">
        @if (tradeShortcut) {
          @if (hasPort()) {
            <a routerLink="/game/planet" [queryParams]="tradeParams()">{{ 'planetView.overview.tradePort' | t }} ↗</a>
          } @else {
            <span class="locked">{{ 'planetView.overview.tradePort' | t }}
              <app-info-preview [label]="'planetView.overview.tradePort' | t" [text]="'planetView.overview.tradePortLocked' | t" />
            </span>
          }
        }
        <label>
          <strong>{{ 'common.gameplay.drones' | t }} · {{ droneCount() }}</strong>
          <span>{{ 'common.resources.industry' | t }} {{ value() }}%</span>
          <input #slider type="range" min="0" max="100" step="1" [value]="100 - value()"
            [disabled]="saving() || disabled"
            [attr.aria-label]="'common.gameplay.droneShare' | t"
            [attr.aria-valuetext]="('common.resources.shipyard' | t) + ' ' + (100 - value()) + '%'"
            (input)="draft.set(100 - slider.valueAsNumber)" (change)="save(100 - slider.valueAsNumber)" />
          <span>{{ 'common.resources.shipyard' | t }} {{ 100 - value() }}%</span>
        </label>
        <app-info-preview [label]="'common.gameplay.droneShare' | t" [text]="'common.gameplay.droneHint' | t" />
        @if (failed()) { <span role="alert">{{ 'common.gameplay.droneError' | t }}</span> }
      </div>
    }
  `,
  styles: `
    .controls, label, .locked { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 10px; }
    .controls { background: #101923; border: 1px solid #ffffff14; padding: 2px 10px; border-radius: 9px;
      color: #c1d5e6; font-size: .8rem; font-variant-numeric: tabular-nums; }
    strong { color: #91dbce; }
    label { margin-left: auto; }
    input { width: clamp(95px, 12vw, 175px); margin: 0; accent-color: #f6b44c; cursor: pointer; }
    a { color: #9ee9d5; border: 1px solid #437a75; padding: 5px 9px; border-radius: 6px; text-decoration: none; }
    a:hover { background: #234244; }
    .locked { color: #9aaabd; gap: 0; }
    [role=alert] { color: #ffaba7; }
    @media (max-width: 720px) { label { margin: 0; } strong { width: 100%; } }
  `,
})
export class ColonyControlsComponent {
  @Input({required: true}) planet!: ClientPlanetDto;
  @Input() tradeShortcut = true;
  @Input() disabled = false;
  @Output() allocationChanged = new EventEmitter<void>();
  private readonly api = inject(GameApiService);
  private readonly session = inject(PlayerSessionService);
  protected readonly draft = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);

  protected value(): number {
    return this.draft() ?? this.planet.objects.droneIndustryPercent ?? 100;
  }

  protected hasPort(): boolean {
    return this.planet.objects.buildingsLevels.some(b => b.type === BuildingType.INTERSTELLAR_TRADE_PORT && b.level > 0);
  }

  protected tradeParams() {
    return { ...this.planet.coordinates, trade: 1 };
  }

  protected droneCount(): number {
    return ManyShips.countByType(this.planet.objects.ships).get(ShipType.REPAIR_DRONE) ?? 0;
  }

  protected save(percent: number): void {
    const planet = this.planet;
    const session = this.session.load();
    if (!session || this.saving() || !planet.info.isOwnedByViewer) {
      this.draft.set(null);
      return;
    }
    this.saving.set(true);
    this.failed.set(false);
    this.api.saveDroneAllocation(planet.coordinates, percent, session.token)
      .pipe(timeout(10000), finalize(() => {
        this.draft.set(null);
        this.saving.set(false);
      }))
      .subscribe({
        next: result => {
          planet.objects.droneIndustryPercent = result.droneIndustryPercent;
          if (planet === this.planet) this.allocationChanged.emit();
        },
        error: () => this.failed.set(planet === this.planet),
      });
  }
}
