import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { ClientPlanetDto } from '../../models/game-api-types';
import { I18nPipe } from '../../i18n/i18n.pipe';
import { MiniPlanetPreviewComponent } from './mini-planet-preview/mini-planet-preview.component';

@Component({
  selector: 'app-planet-picker',
  imports: [MiniPlanetPreviewComponent, I18nPipe],
  templateUrl: './planet-picker.component.html',
  styleUrl: './planet-picker.component.css',
})
export class PlanetPickerComponent {
  @Input({ required: true }) ownedPlanets: ClientPlanetDto[] = [];
  @Input({ required: true }) selected!: ClientPlanetDto;
  @Input() disabled = false;
  @Output() choose = new EventEmitter<ClientPlanetDto>();
  protected planetListOpen = false;

  protected planetId(planet: ClientPlanetDto): string {
    const { x, y, z } = planet.coordinates;
    return `${x}:${y}:${z}`;
  }
}
