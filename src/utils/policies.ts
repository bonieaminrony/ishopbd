// The shop's policy pages (about, privacy, refund, terms) have their own addresses so search
// engines can find them. Text: what the admin wrote in Settings when it is a full page,
// otherwise the fuller standard text in public/api/policies.json (the server page uses the same; api/ is what deploy uploads).
import policies from '../../public/api/policies.json';

export type PolicyKey = 'about' | 'privacy' | 'refund' | 'terms';
export interface PolicySection { h: string; p: string }

export const POLICIES = policies as Record<PolicyKey, { path: string; title: string; seoTitle: string; description: string; sections: PolicySection[] }>;

/** Below this many characters the admin's text is a stub, and the standard text is shown. */
export const OWN_TEXT_MIN = 300;

const ADMIN_FIELD: Record<PolicyKey, string> = {
  about: 'aboutUs',
  privacy: 'privacyPolicy',
  refund: 'refundPolicy',
  terms: 'termsAndConditions',
};

export function policyPath(key: PolicyKey): string {
  return POLICIES[key].path;
}

export function policyFromPath(pathname: string): PolicyKey | null {
  const clean = (pathname || '').replace(/\/+$/, '') || '/';
  return (Object.keys(POLICIES) as PolicyKey[]).find((k) => POLICIES[k].path === clean) || null;
}

/** The admin's own text when it is a full page, else null (show the standard sections). */
export function ownPolicyText(key: PolicyKey, siteConfig: any): string | null {
  const text = String(siteConfig?.[ADMIN_FIELD[key]] || '').trim();
  return text.length >= OWN_TEXT_MIN ? text : null;
}
