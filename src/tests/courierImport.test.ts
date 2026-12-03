// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { detectColumns, planImport, parseAmount, normalizeParcelStatus } from '../utils/courierImport';
import { parseCsv, parseXlsx } from '../utils/sheetReader';

const orders = [
  { id: 'o1', orderId: 'ISB-1', status: 'delivered', total: 960 },
  { id: 'o2', orderId: 'ISB-2', status: 'cancelled', total: 960, courierConsignmentId: '1424108' },
  { id: 'o3', orderId: 'ISB-3', status: 'delivered', total: 500, courierTrackingId: 'DD1234' },
];

describe('courier Excel/CSV import', () => {
  it('reads a real Steadfast-style .xlsx and fills the orders', async () => {
    const buf = readFileSync(join(__dirname, 'fixtures', 'steadfast-sample.xlsx'));
    const rows = await parseXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    expect(rows[1][2]).toBe('Invoice');
    const { headerRow, mapping } = detectColumns(rows);
    expect(headerRow).toBe(1);
    expect(mapping).toMatchObject({ consignment: 1, invoice: 2, status: 3, codDue: 4, collected: 5, charge: 6, codFee: 7, returnCharge: 8, payout: 9 });
    const plan = planImport(rows, headerRow, mapping, orders, 'Steadfast');
    expect(plan.matches.map((m) => m.orderDocId)).toEqual(['o1', 'o2']);
    expect(plan.unmatched).toEqual([{ row: 5, key: 'zzz' }]);
    expect(plan.matches[0].account).toMatchObject({ parcelStatus: 'delivered', collected: 960, charge: 140, codFee: 9.6, payout: 810.4, source: 'csv' });
    expect(plan.matches[1].account).toMatchObject({ parcelStatus: 'returned', collected: 0, charge: 70, returnCharge: 35 });
  });

  it('reads a Pathao-style CSV, matching by consignment id when the invoice is unknown', () => {
    const csv = [
      '"Consignment ID","Merchant Order ID","Order Status","Collected Amount","Delivery Fee","COD Fee"',
      'DD1234,,Delivered,"৳500",65,5',
      'XX9,,Return,0,65,0',
    ].join('\n');
    const rows = parseCsv(csv);
    const { headerRow, mapping } = detectColumns(rows);
    const plan = planImport(rows, headerRow, mapping, orders, 'Pathao');
    expect(plan.matches).toHaveLength(1);
    expect(plan.matches[0]).toMatchObject({ orderDocId: 'o3', matchedBy: 'consignment' });
    expect(plan.matches[0].account).toMatchObject({ courier: 'Pathao', collected: 500, charge: 65, codFee: 5 });
    expect(plan.unmatched[0].key).toBe('XX9');
  });

  it('understands money and status written in different ways', () => {
    expect(parseAmount('৳ 1,250.50')).toBe(1250.5);
    expect(parseAmount('১২০')).toBe(120);
    expect(parseAmount('')).toBeNull();
    expect(normalizeParcelStatus('Partial Delivered')).toBe('partial');
    expect(normalizeParcelStatus('cancelled_return_received')).toBe('returned');
    expect(normalizeParcelStatus('ডেলিভারি সম্পন্ন')).toBe('delivered');
  });

  it('parses CSV with quotes, semicolons and a BOM', () => {
    expect(parseCsv('﻿a;b\n"x;1";"say ""hi"""\n')).toEqual([['a', 'b'], ['x;1', 'say "hi"']]);
  });
});
