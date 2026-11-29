import { describe, it, expect } from 'vitest';
import { STANDARD_SIZE_CHART, chartForProduct, cleanSizeRows, recommendSize, rowsForAvailableSizes, toCm, showInches } from './sizeGuide';

describe('size chart', () => {
  it('uses the product chart when saved, else the standard one', () => {
    expect(chartForProduct(null).isCustom).toBe(false);
    const own = chartForProduct({ rows: [{ size: 'L', chestIn: '42' }, { size: 'M', chestIn: '40' }, { size: '' }] });
    expect(own.isCustom).toBe(true);
    expect(own.rows.map((r) => r.size)).toEqual(['M', 'L']);
  });
  it('shows only the sizes the product sells', () => {
    expect(rowsForAvailableSizes(STANDARD_SIZE_CHART, ['M', 'xl', '2XL']).map((r) => r.size)).toEqual(['M', 'XL', 'XXL']);
  });
  it('works out centimetres from inches', () => {
    expect(toCm('36 - 38')).toBe('91–97');
    expect(showInches('36" - 38"')).toBe('36–38"');
    expect(toCm('', '65 cm')).toBe('65 cm');
  });
  it('drops empty rows when saving', () => {
    expect(cleanSizeRows([{ size: ' ' }, { size: 'S', chestIn: ' 36 ' }])).toEqual([
      { size: 'S', chestIn: '36', lengthIn: '', sleeveIn: '', weightKg: '' },
    ]);
  });
});

describe('size recommender', () => {
  const rows = STANDARD_SIZE_CHART;
  it('picks by weight and gives the same answer every time', () => {
    const a = recommendSize({ heightInches: 66, weightKg: 65, rows });
    const b = recommendSize({ heightInches: 66, weightKg: 65, rows });
    expect(a).toEqual({ size: 'L', exact: true });
    expect(b).toEqual(a);
  });
  it('goes one size up for tall people and for a loose fit', () => {
    expect(recommendSize({ heightInches: 71, weightKg: 65, rows })!.size).toBe('XL');
    expect(recommendSize({ heightInches: 66, weightKg: 65, loose: true, rows })!.size).toBe('XL');
  });
  it('only answers with a size the product sells', () => {
    expect(recommendSize({ heightInches: 66, weightKg: 45, rows, availableSizes: ['M', 'L', 'XL'] })).toEqual({ size: 'M', exact: false });
    expect(recommendSize({ heightInches: 66, weightKg: 90, rows, availableSizes: ['M', 'L', '2XL'] })).toEqual({ size: '2XL', exact: true });
  });
  it('ignores impossible weights', () => {
    expect(recommendSize({ heightInches: 66, weightKg: 5, rows })).toBeNull();
  });
});

describe('koti chart', () => {
  it('is used for koti / coaty products without their own chart', async () => {
    const { chartForProduct, KOTI_SIZE_CHART, recommendSize } = await import('./sizeGuide');
    const c = chartForProduct(null, "Premium Fashionable Men's Sleeveless Koti - Navy Blue");
    expect(c.rows).toBe(KOTI_SIZE_CHART);
    expect(c.rows.map((r) => `${r.size} ${r.chestIn}/${r.lengthIn}`)).toEqual(['M 40/26', 'L 42/27', 'XL 44/28', 'XXL 46/29', '3XL 48/30']);
    expect(chartForProduct(null, 'Wireless Microphone').rows).not.toBe(KOTI_SIZE_CHART);
    expect(chartForProduct({ rows: [{ size: 'L', chestIn: '41' }] }, 'Koti').isCustom).toBe(true);
    expect(recommendSize({ heightInches: 66, weightKg: 75, rows: KOTI_SIZE_CHART })?.size).toBe('XL');
  });
});
