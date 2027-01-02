import { describe, expect, it } from 'vitest';
import { formatGameNumber, formatMetricText } from './game-number';

describe('game number display', () => {
  it('limits fractions to two decimals without padding or negative zero', () => {
    expect([0, 1.5, 0.1 + 0.2, 1.999, -0.003, -3.456, 1.23456].map(formatGameNumber))
      .toEqual(['0', '1.5', '0.3', '2', '0', '-3.46', '1.23']);
  });

  it('keeps identifiers intact when rounding metrics embedded in generated text', () => {
    expect(formatMetricText('9:3:1 | 1.2345% | -12.6789. | v1.2345 | 1.234.56'))
      .toBe('9:3:1 | 1.23% | -12.68. | v1.2345 | 1.234.56');
  });
});
