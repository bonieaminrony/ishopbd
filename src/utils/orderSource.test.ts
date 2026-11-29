import { describe, it, expect } from 'vitest';
import { getOrderSource } from './orderSource';

const key = (o: any) => getOrderSource(o)?.key ?? null;

describe('getOrderSource', () => {
  it('reads utm tags first', () => {
    expect(key({ attribution: { utm_source: 'facebook', ttclid: 'x' } })).toBe('facebook');
    expect(key({ attribution: { utm_source: 'tiktok' } })).toBe('tiktok');
    expect(key({ attribution: { utm_source: 'youtube' } })).toBe('youtube');
    expect(key({ attribution: { utm_source: 'ig' } })).toBe('instagram');
  });
  it('uses ad click ids', () => {
    expect(key({ attribution: { fbclid: 'abc' } })).toBe('facebook');
    expect(key({ attribution: { ttclid: 'abc' } })).toBe('tiktok');
    expect(key({ attribution: { gclid: 'abc' } })).toBe('google');
  });
  it('uses the in-app browser and the referring site', () => {
    expect(key({ attribution: { inAppBrowser: 'facebook' } })).toBe('facebook');
    expect(key({ attribution: { referrer: 'https://m.youtube.com/watch?v=1' } })).toBe('youtube');
    expect(key({ attribution: { referrer: 'https://www.google.com/' } })).toBe('google');
    expect(key({ attribution: { referrer: 'https://ishopbd.com/p/x' } })).toBeNull();
  });
  it('marks phone and shop orders', () => {
    expect(key({ orderType: 'phone_order' })).toBe('phone');
    expect(key({ isOffline: true, source: 'POS (Outlet)' })).toBe('pos');
  });
  it('shows nothing when the source is unknown', () => {
    expect(key({})).toBeNull();
    expect(key({ attribution: {} })).toBeNull();
  });
});

describe('orderReference chosen in Create Order', () => {
  it('wins over the phone-order default', () => {
    expect(getOrderSource({ orderType: 'phone_order', createdByAdmin: 'a', orderReference: 'whatsapp' })?.key).toBe('whatsapp');
    expect(getOrderSource({ orderType: 'phone_order', createdByAdmin: 'a', orderReference: 'messenger' })?.short).toBe('MS');
    expect(getOrderSource({ orderType: 'phone_order', createdByAdmin: 'a' })?.key).toBe('phone');
  });
});
