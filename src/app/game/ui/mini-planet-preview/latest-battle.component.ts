import { Component, Input, OnChanges, OnDestroy, inject, signal } from '@angular/core';
import { Subscription, timeout } from 'rxjs';
import { GameApiService } from '../../../core/game-api.service';
import { PlayerSessionService } from '../../../core/player-session.service';
import { I18nPipe } from '../../../i18n/i18n.pipe';
import { I18nService } from '../../../i18n/i18n.service';
import { resolveRuntimeText, resolveRuntimeTextBlock } from '../../../i18n/runtime-text.utils';
import { formatMetricText } from '../../../i18n/game-number';
import type { ClientPlanetDto } from '../../../models/game-api-types';

@Component({
  selector: 'app-latest-battle',
  imports: [I18nPipe],
  template: `
    <button class="battle" type="button" (click)="show(dialog, $event)"
      [attr.aria-label]="('common.gameplay.battle' | t) + ' · ' + planet.basicInfo.name">
      ⚔ {{ 'common.gameplay.battle' | t }}
    </button>
    <dialog #dialog [attr.aria-label]="'common.gameplay.battle' | t" (click)="$event.stopPropagation()">
      <header>
        <strong>{{ planet.basicInfo.name }} · {{ 'common.gameplay.battle' | t }}</strong>
        <button type="button" (click)="dialog.close()">{{ 'common.gameplay.close' | t }}</button>
      </header>
      @if (message()) {
        <p>{{ message() | t }}</p>
      } @else {
        <h3>{{ title() }}</h3>
        <p class="body">{{ body() }}</p>
      }
    </dialog>
  `,
  styles: `
    :host { position: relative; display: inline-flex; }
    button {
      border: 1px solid #bc975d75; border-radius: 6px; background: #18212c;
      color: #ffce85; cursor: pointer; font-size: .79rem; padding: 5px 9px;
    }
    button:hover { border-color: #ffce85; }
    dialog {
      color: #e6edf5; border: 1px solid #43505f; background: #131e29;
      border-radius: 12px; width: min(690px, 94vw); max-height: 80dvh;
      padding: 0 16px; text-align: left; font-size: .91rem; line-height: 1.55;
      overflow-wrap: anywhere; overscroll-behavior: contain;
    }
    dialog::backdrop { background: #05080baf; }
    header { display:flex; align-items:center; justify-content:space-between; gap: 8px;
      position: sticky; top: 0; padding: 12px 0; background:#131e29; border-bottom:1px solid #354354; }
    h3 { color: #8adfce; font-size: 1rem; }
    .body { white-space: pre-line; }
  `
})
export class LatestBattleComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) planet!: ClientPlanetDto;
  private readonly api = inject(GameApiService);
  private readonly sessions = inject(PlayerSessionService);
  private readonly i18n = inject(I18nService);
  private request?: Subscription;
  private active?: HTMLDialogElement;
  protected readonly title = signal('');
  protected readonly body = signal('');
  protected readonly message = signal('');

  protected show(dialog: HTMLDialogElement, event: Event): void {
    event.stopPropagation();
    this.request?.unsubscribe();
    this.active = dialog;
    this.message.set('common.gameplay.loadingBattle');
    dialog.showModal();
    const session = this.sessions.load();
    if (!session) { this.message.set('common.gameplay.battleError'); return; }
    this.request = this.api.latestBattle(this.planet.coordinates, session.token)
      .pipe(timeout(10000)).subscribe({
        next: report => {
          if (!report) { this.message.set('common.gameplay.noBattle'); return; }
          this.title.set(resolveRuntimeText(this.i18n, report.title) + ' · ' +
            this.i18n.t('common.gameplay.turnNumber', { turn: report.createdTurn }));
          this.body.set(formatMetricText(resolveRuntimeTextBlock(this.i18n, report.body)));
          this.message.set('');
        },
        error: () => this.message.set('common.gameplay.battleError'),
      });
  }

  ngOnChanges(): void {
    this.request?.unsubscribe();
    this.active?.close();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }
}
