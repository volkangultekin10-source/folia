import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

export default function ScrollShowcase({ t }) {
  const chapters = t.showcase.chapters;
  const [activeIndex, setActiveIndex] = useState(0);
  const [subTabIndex, setSubTabIndex] = useState(0);
  const chapterRefs = useRef([]);

  useEffect(() => {
    const refs = chapterRefs.current.filter(Boolean);
    if (refs.length === 0) return undefined;

    const ratios = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idx = Number(entry.target.dataset.index);
          ratios.set(idx, entry.isIntersecting ? entry.intersectionRatio : 0);
        }

        let bestIdx = -1;
        let bestScore = 0;
        for (const [idx, score] of ratios.entries()) {
          if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
          }
        }
        if (bestIdx !== -1) {
          setActiveIndex(bestIdx);
        }
      },
      {
        rootMargin: '-28% 0px -38% 0px',
        threshold: [0, 0.2, 0.45, 0.7, 1]
      }
    );

    refs.forEach((el) => observer.observe(el));

    // Also update accurately on fast scroll near viewport center
    const onScroll = () => {
      const midY = window.innerHeight * 0.44;
      let closestIdx = 0;
      let closestDist = Infinity;
      refs.forEach((el, idx) => {
        const rect = el.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        const dist = Math.abs(center - midY);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = idx;
        }
      });
      setActiveIndex(closestIdx);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [chapters.length]);

  const activeChapter = chapters[activeIndex] || chapters[0];
  const activeSubTabs = activeChapter.subTabs || null;
  const activeImage = activeSubTabs
    ? activeSubTabs[subTabIndex]?.image || activeChapter.image
    : activeChapter.image;

  function jumpToChapter(idx) {
    const el = chapterRefs.current[idx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setActiveIndex(idx);
  }

  return (
    <section id="ozellikler" className="showcase-section">
      <div className="wrap">
        <div className="section-head section-head-light">
          <div className="eyebrow eyebrow-light">{t.showcase.eyebrow}</div>
          <h2 className="h2 h2-light">{t.showcase.title}</h2>
          <p className="section-sub section-sub-light">{t.showcase.subtitle}</p>
        </div>

        <div className="showcase-layout">
          <div className="showcase-chapters">
            {chapters.map((ch, idx) => {
              const isActive = idx === activeIndex;
              return (
                <article
                  key={ch.id}
                  ref={(el) => {
                    chapterRefs.current[idx] = el;
                  }}
                  data-index={idx}
                  className={`chapter-card ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveIndex(idx)}
                >
                  <div className="chapter-top">
                    <span className="chapter-step tabular">{ch.step}</span>
                    <span className="chapter-tag">{ch.tag}</span>
                  </div>
                  <h3 className="chapter-title">{ch.title}</h3>
                  <p className="chapter-body">{ch.body}</p>
                  <ul className="chapter-bullets">
                    {ch.bullets.map((b) => (
                      <li key={b}>
                        <Check size={14} className="bullet-icon" aria-hidden="true" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Mobile inline visual so mobile never uses sticky overlapping */}
                  <div className="chapter-mobile-screen">
                    {ch.subTabs && (
                      <div className="subtab-bar" role="tablist">
                        {ch.subTabs.map((st, sIdx) => (
                          <button
                            key={st.id}
                            type="button"
                            role="tab"
                            aria-selected={subTabIndex === sIdx}
                            className={`subtab-btn ${subTabIndex === sIdx ? 'active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSubTabIndex(sIdx);
                            }}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="app-bezel bezel-compact">
                      <img
                        src={ch.subTabs ? ch.subTabs[subTabIndex]?.image || ch.image : ch.image}
                        alt={ch.alt}
                        width="1180"
                        height="780"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="showcase-sticky-col">
            <div className="sticky-stage">
              <div className="stage-header">
                <div className="stage-indicator">
                  <span className="tabular stage-counter">
                    {activeChapter.step} / 0{chapters.length}
                  </span>
                  <span className="stage-label">{activeChapter.tag}</span>
                </div>

                <div className="stage-dots" role="tablist" aria-label={t.showcase.eyebrow}>
                  {chapters.map((ch, idx) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={`stage-dot-btn ${idx === activeIndex ? 'active' : ''}`}
                      aria-label={`${ch.step} — ${ch.title}`}
                      onClick={() => jumpToChapter(idx)}
                    >
                      <span className="stage-dot-pill" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="stage-progress-track" aria-hidden="true">
                <div
                  className="stage-progress-fill"
                  style={{ width: `${((activeIndex + 1) / chapters.length) * 100}%` }}
                />
              </div>

              {activeSubTabs && (
                <div className="subtab-bar" role="tablist" aria-label={t.showcase.subTabsTitle}>
                  {activeSubTabs.map((st, sIdx) => (
                    <button
                      key={st.id}
                      type="button"
                      role="tab"
                      aria-selected={subTabIndex === sIdx}
                      className={`subtab-btn ${subTabIndex === sIdx ? 'active' : ''}`}
                      onClick={() => setSubTabIndex(sIdx)}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="app-bezel stage-bezel">
                <img
                  key={activeImage}
                  src={activeImage}
                  alt={activeChapter.alt}
                  width="1180"
                  height="780"
                  className="stage-image-anim"
                  decoding="async"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
