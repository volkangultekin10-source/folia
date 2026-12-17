import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function FaqSection({ t }) {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <section className="faq-section">
      <div className="wrap faq-wrap">
        <div className="section-head">
          <div className="eyebrow">{t.faq.eyebrow}</div>
          <h2 className="h2">{t.faq.title}</h2>
        </div>

        <div className="faq-list">
          {t.faq.items.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div className={`faq-item ${isOpen ? 'is-open' : ''}`} key={item.q}>
                <button
                  type="button"
                  className="faq-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                >
                  <span>{item.q}</span>
                  <ChevronDown size={18} className="faq-chevron" aria-hidden="true" />
                </button>
                {isOpen && <p className="faq-answer">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
