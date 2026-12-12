import React, {useEffect, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Pause, Play} from 'lucide-react';
import {CATEGORIES} from '../data/catalog';
import {CategoryId} from '../types/store';
import {ProductVisual} from './ProductVisual';

interface CategoryStripProps {
  selectedCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
}

export const CategoryStrip: React.FC<CategoryStripProps> = ({
  selectedCategory,
  onSelectCategory,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const [autoRunning, setAutoRunning] = useState(true);

  const loopedCategories = [...CATEGORIES, ...CATEGORIES];

  useEffect(() => {
    if (!autoRunning) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const el = trackRef.current;
      const dt = Math.min(48, now - lastTime);
      lastTime = now;

      if (el && !pausedRef.current) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0) {
          el.scrollLeft += (dt / 1000) * 38;
          if (el.scrollLeft >= halfWidth) {
            el.scrollLeft -= halfWidth;
          }
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoRunning]);

  const nudgeScroll = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const halfWidth = el.scrollWidth / 2;
    if (direction === -1 && el.scrollLeft < 24 && halfWidth > 0) {
      el.scrollLeft += halfWidth;
    }
    el.scrollBy({left: direction * 240, behavior: 'smooth'});
  };

  return (
    <section className="max-w-[1280px] mx-auto px-3 sm:px-6 pb-7 sm:pb-8">
      <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
            Product Categories
          </h2>
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
            {CATEGORIES.length}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className="text-xs sm:text-sm font-semibold text-[#D90479] hover:underline whitespace-nowrap shrink-0 cursor-pointer mr-1"
            >
              View All
            </button>
          )}
          <button
            type="button"
            onClick={() => setAutoRunning((prev) => !prev)}
            aria-label={autoRunning ? 'Pause automatic category scroll' : 'Resume automatic category scroll'}
            title={autoRunning ? 'Pause auto-scroll' : 'Play auto-scroll'}
            className="w-8 h-8 rounded-lg border border-slate-200 hover:border-[#D90479] bg-white text-slate-600 hover:text-[#D90479] flex items-center justify-center transition-colors cursor-pointer"
          >
            {autoRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => nudgeScroll(-1)}
            aria-label="Scroll categories left"
            className="w-8 h-8 rounded-lg border border-slate-200 hover:border-[#D90479] bg-white text-slate-600 hover:text-[#D90479] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => nudgeScroll(1)}
            aria-label="Scroll categories right"
            className="w-8 h-8 rounded-lg border border-slate-200 hover:border-[#D90479] bg-white text-slate-600 hover:text-[#D90479] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className="relative"
        onMouseEnter={() => {
          pausedRef.current = true;
        }}
        onMouseLeave={() => {
          pausedRef.current = false;
        }}
        onTouchStart={() => {
          pausedRef.current = true;
        }}
        onTouchEnd={() => {
          setTimeout(() => {
            pausedRef.current = false;
          }, 1200);
        }}
        onFocus={() => {
          pausedRef.current = true;
        }}
        onBlur={() => {
          pausedRef.current = false;
        }}
      >
        <div
          ref={trackRef}
          className="flex flex-nowrap items-start gap-3 sm:gap-5 overflow-x-auto no-scrollbar py-1 select-none"
        >
          {loopedCategories.map((category, idx) => {
            const isActive = selectedCategory === category.id;
            const isDuplicate = idx >= CATEGORIES.length;
            return (
              <button
                key={`${category.id}-${idx}`}
                type="button"
                aria-hidden={isDuplicate ? true : undefined}
                tabIndex={isDuplicate ? -1 : undefined}
                onClick={() => onSelectCategory(isActive ? 'all' : category.id)}
                className="group flex flex-col items-center gap-2 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D90479] rounded-xl p-1 sm:p-1.5 shrink-0 w-24 sm:w-28 md:w-32"
              >
                <div
                  className={`w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 rounded-full flex items-center justify-center overflow-hidden bg-white border transition-all duration-150 ${
                    isActive
                      ? 'border-[#D90479] ring-2 ring-[#D90479]/25 shadow-xs'
                      : 'border-slate-200 group-hover:border-[#D90479]/50 group-hover:shadow-xs'
                  }`}
                >
                  <ProductVisual
                    imageSrc={category.imageSrc}
                    visualVariant={category.visualVariant}
                    alt={category.label}
                    compact
                    className={category.imageSrc ? 'p-1.5 object-contain bg-white' : ''}
                  />
                </div>
                <span
                  className={`text-[11px] sm:text-sm font-medium transition-colors truncate w-full ${
                    isActive
                      ? 'text-[#D90479] font-semibold'
                      : 'text-slate-800 group-hover:text-[#D90479]'
                  }`}
                >
                  {category.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Subtle side edge fade hints */}
        <div className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-slate-50/70 to-transparent" />
        <div className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-slate-50/70 to-transparent" />
      </div>
    </section>
  );
};
