import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { ownPolicyText, POLICIES, PolicyKey } from '../utils/policies';

/** The admin's full text, or the standard sections (same text as the server page). */
function PolicyBody({ k, siteConfig }: { k: PolicyKey; siteConfig: any }) {
  const own = ownPolicyText(k, siteConfig);
  if (own) return <div className="whitespace-pre-wrap leading-relaxed">{own}</div>;
  return (
    <div className="space-y-4">
      {POLICIES[k].sections.map((sec) => (
        <section key={sec.h}>
          <h4 className="font-bold text-secondary mb-1">{sec.h}</h4>
          <p className="leading-relaxed text-gray-700">{sec.p}</p>
        </section>
      ))}
    </div>
  );
}

export interface PolicyModalProps {
  activePolicy: 'about' | 'privacy' | 'refund' | 'terms' | null;
  setActivePolicy: (policy: 'about' | 'privacy' | 'refund' | 'terms' | null) => void;
  siteConfig: any;
}

export default function PolicyModal({ activePolicy, setActivePolicy, siteConfig }: PolicyModalProps) {
  if (!activePolicy) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[600] bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => setActivePolicy(null)}
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="bg-white w-full max-w-2xl max-h-[88vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-primary text-white shrink-0">
          <h3 className="text-lg sm:text-xl font-bold">{POLICIES[activePolicy].title}</h3>
          <button
            onClick={() => setActivePolicy(null)}
            className="p-2 hover:bg-white/20 rounded-full transition-colors"
          >
            <X size={22} />
          </button>
        </div>
        <div className="p-5 sm:p-8 overflow-y-auto text-secondary leading-relaxed space-y-6 overflow-x-hidden no-scrollbar">
          {activePolicy === "about" && (
            <div className="space-y-4">
              <p className="font-bold text-lg text-primary">
                i SHOP BD - বাংলাদেশের অন্যতম জনপ্রিয় গ্যাজেট ও লাইফস্টাইল শপ
              </p>
              <PolicyBody k="about" siteConfig={siteConfig} />
              <div className="pt-4 border-t border-gray-100">
                <p className="font-black text-secondary mb-2 uppercase text-[10px] md:text-xs tracking-widest">যোগাযোগ:</p>
                <p className="text-sm font-bold text-gray-600">
                  হেল্পলাইন ১: {siteConfig?.supportPhone1 || "০১৭০০০০০০০০"}
                </p>
                <p className="text-sm font-bold text-gray-600 mt-1">
                  হেল্পলাইন ২: {siteConfig?.supportPhone2 || "০১৮০০০০০০০০"}
                </p>
              </div>
            </div>
          )}
          {activePolicy === "privacy" && (
            <PolicyBody k="privacy" siteConfig={siteConfig} />
          )}
          {activePolicy === "refund" && (
            <PolicyBody k="refund" siteConfig={siteConfig} />
          )}
          {activePolicy === "terms" && (
            <PolicyBody k="terms" siteConfig={siteConfig} />
          )}
        </div>
        <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-end">
          <button
            onClick={() => setActivePolicy(null)}
            className="bg-secondary text-white px-8 py-2.5 rounded-xl font-bold hover:bg-black transition-all"
          >
            বন্ধ করুন
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
