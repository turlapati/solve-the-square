import { X } from 'lucide-react';
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_VERSION_LABEL,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
} from '../lib/legal';
import { ModalPortal } from './ModalPortal';

interface LegalModalProps {
  initialTab: 'terms' | 'privacy';
  activeTab: 'terms' | 'privacy';
  onTabChange: (tab: 'terms' | 'privacy') => void;
  onClose: () => void;
}

export function LegalModal({ activeTab, onTabChange, onClose }: LegalModalProps) {
  const sections = activeTab === 'terms' ? TERMS_SECTIONS : PRIVACY_SECTIONS;

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
        onClick={onClose}
      >
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div>
              <h2 id="legal-modal-title" className="modal-title">
                {activeTab === 'terms' ? 'Terms & Conditions' : 'Privacy Policy'}
              </h2>
              <p className="modal-subtitle">
                Effective {LEGAL_EFFECTIVE_DATE} · {LEGAL_VERSION_LABEL}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Close legal dialog"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>

          <div className="segmented-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              id="legal-tab-terms"
              aria-selected={activeTab === 'terms'}
              className={`segmented-tab ${activeTab === 'terms' ? 'active' : ''}`}
              onClick={() => onTabChange('terms')}
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              role="tab"
              id="legal-tab-privacy"
              aria-selected={activeTab === 'privacy'}
              className={`segmented-tab ${activeTab === 'privacy' ? 'active' : ''}`}
              onClick={() => onTabChange('privacy')}
            >
              Privacy Policy
            </button>
          </div>

          <div className="legal-doc-list">
            {sections.map((sec) => (
              <section key={sec.heading} className="legal-doc-section">
                <h3>{sec.heading}</h3>
                <p>{sec.body}</p>
              </section>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Understood
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
