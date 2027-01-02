import { Pipe, PipeTransform } from '@angular/core';
import { formatGameNumber, formatMetricText } from './game-number';

@Pipe({ name: 'gameNumber', standalone: true })
export class GameNumberPipe implements PipeTransform {
  transform(value: number | string | null | undefined): string {
    if (value == null) return '—';
    return typeof value === 'number' ? formatGameNumber(value) : formatMetricText(value);
  }
}
