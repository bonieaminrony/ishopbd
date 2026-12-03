import { describe, it, expect } from 'vitest';
import { ownPolicyText, policyFromPath, policyPath, POLICIES } from './policies';

describe('policy pages', () => {
  it('maps addresses both ways', () => {
    expect(policyFromPath('/refund-policy')).toBe('refund');
    expect(policyFromPath('/about/')).toBe('about');
    expect(policyFromPath('/p/x')).toBeNull();
    expect(policyPath('terms')).toBe('/terms');
  });
  it('uses the admin text only when it is a real page', () => {
    expect(ownPolicyText('refund', { refundPolicy: 'ছোট লেখা' })).toBeNull();
    const long = 'ক'.repeat(320);
    expect(ownPolicyText('refund', { refundPolicy: long })).toBe(long);
    expect(POLICIES.refund.sections.length).toBeGreaterThan(2);
  });
});
