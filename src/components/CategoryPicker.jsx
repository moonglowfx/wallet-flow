import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { Check, ChevronUp, LayoutGrid, Sparkles, Tag, Wand2 } from 'lucide-react';
import { getCategoryMeta, getCategoryShort, withAlpha } from '../data/categories.js';

const useMinWidth = (px) => {
  const query = `(min-width: ${px}px)`;
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, [query]);
  return matches;
};

const tileSpring = { type: 'spring', stiffness: 520, damping: 38, mass: 0.7 };

/**
 * Selector de categoría en mosaicos de icono (sin desplazamiento horizontal).
 * Plegado muestra dos filas: las categorías que más usas y la elegida; «Ver todas» despliega el resto.
 * Es un radiogroup: flechas para moverse, Espacio/Intro para elegir.
 */
export function CategoryPicker({ categories, value, onChange, ranked = [], autoInfo = null }) {
  const groupId = useId();
  const wide = useMinWidth(375);
  const cols = wide ? 4 : 3;
  const collapsedCount = cols * 2 - 1; // dos filas, la última casilla es «Ver todas»
  const [expanded, setExpanded] = useState(false);
  const gridRef = useRef(null);

  // Orden estable: lo más usado primero y después la lista base. La elegida solo ocupa la última casilla
  // si no estaba ya visible, así los mosaicos no saltan de sitio mientras la autocategoría cambia.
  const pinned = useMemo(() => {
    const seen = new Set();
    const order = [];
    for (const c of [...ranked, ...categories]) {
      if (categories.includes(c) && !seen.has(c)) {
        seen.add(c);
        order.push(c);
      }
    }
    return order.slice(0, collapsedCount);
  }, [ranked, categories, collapsedCount]);

  const fitsCollapsed = categories.length <= collapsedCount + 1;
  const visible = useMemo(() => {
    if (expanded || fitsCollapsed) return categories;
    if (!value || pinned.includes(value) || !categories.includes(value)) return pinned;
    return [...pinned.slice(0, collapsedCount - 1), value];
  }, [expanded, fitsCollapsed, categories, pinned, value, collapsedCount]);
  const hiddenCount = categories.length - visible.length;

  const select = (cat) => onChange?.(cat);

  const onKeyDown = (e) => {
    const keys = { ArrowRight: 1, ArrowDown: cols, ArrowLeft: -1, ArrowUp: -cols };
    if (!(e.key in keys) && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const current = Math.max(0, visible.indexOf(value));
    let next = e.key === 'Home' ? 0 : e.key === 'End' ? visible.length - 1 : current + keys[e.key];
    next = Math.min(visible.length - 1, Math.max(0, next));
    select(visible[next]);
    requestAnimationFrame(() => gridRef.current?.querySelector(`[data-cat-index="${next}"]`)?.focus());
  };

  const selectedMeta = getCategoryMeta(value);

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
        <span id={`${groupId}-label`} className="text-zinc-300 font-semibold flex items-center gap-1.5 shrink-0">
          <Tag className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
          <span>Categoría</span>
        </span>
        <AnimatePresence mode="popLayout" initial={false}>
          {autoInfo && (
            <motion.span
              key={`${value}-${autoInfo.reason}`}
              initial={{ opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="min-w-0 inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 rounded-full border text-[10.5px] font-bold"
              style={{
                background: withAlpha(selectedMeta.color, 0.14),
                borderColor: withAlpha(selectedMeta.color, 0.45),
                color: '#EDE9FE',
              }}
              title={autoInfo.reason}
            >
              {autoInfo.source === 'history' ? (
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <Wand2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">Auto · {autoInfo.reason}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <LayoutGroup id={groupId}>
        <motion.div
          ref={gridRef}
          layout
          transition={tileSpring}
          role="radiogroup"
          aria-labelledby={`${groupId}-label`}
          onKeyDown={onKeyDown}
          className={`grid gap-1.5 ${wide ? 'grid-cols-4' : 'grid-cols-3'}`}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {visible.map((cat, index) => {
              const meta = getCategoryMeta(cat);
              const Icon = meta.icon;
              const selected = cat === value;
              return (
                <motion.button
                  key={cat}
                  layout="position"
                  transition={tileSpring}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.12 } }}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={cat}
                  title={cat}
                  tabIndex={selected || (!visible.includes(value) && index === 0) ? 0 : -1}
                  data-cat-index={index}
                  data-selected={selected}
                  onClick={() => select(cat)}
                  className={`relative min-w-0 min-h-[78px] rounded-2xl px-0.5 pt-2.5 pb-2 flex flex-col items-center justify-start gap-1.5 text-center border transition-colors duration-200 cursor-pointer ${
                    selected ? 'border-transparent' : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/15'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId={`${groupId}-selected`}
                      transition={tileSpring}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl border"
                      style={{
                        background: `linear-gradient(160deg, ${withAlpha(meta.color, 0.26)}, ${withAlpha(meta.color, 0.08)})`,
                        borderColor: withAlpha(meta.color, 0.8),
                        boxShadow: `0 8px 24px -8px ${withAlpha(meta.color, 0.55)}, inset 0 1px 0 rgba(255,255,255,0.12)`,
                      }}
                    />
                  )}
                  <span
                    className="relative w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-200"
                    style={{ background: withAlpha(meta.color, selected ? 0.34 : 0.14), color: selected ? '#fff' : meta.color }}
                  >
                    <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                  </span>
                  <span
                    className={`relative w-full text-[10.5px] leading-[1.15] tracking-[-0.015em] font-semibold line-clamp-2 break-normal ${
                      selected ? 'text-white' : 'text-zinc-300'
                    }`}
                  >
                    {getCategoryShort(cat)}
                  </span>
                  {selected && (
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 600, damping: 24 }}
                      className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center shadow"
                      style={{ background: meta.color }}
                      aria-hidden="true"
                    >
                      <Check className="w-2.5 h-2.5 text-[#09080E]" strokeWidth={3.5} />
                    </motion.span>
                  )}
                </motion.button>
              );
            })}

            {!fitsCollapsed && (
              <motion.button
                key="__toggle"
                layout="position"
                transition={tileSpring}
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                aria-label={expanded ? 'Mostrar menos categorías' : `Ver todas las categorías (${hiddenCount} más)`}
                className="relative min-w-0 min-h-[78px] rounded-2xl px-0.5 pt-2.5 pb-2 flex flex-col items-center justify-start gap-1.5 text-center border border-dashed border-purple-400/35 bg-purple-500/[0.06] hover:bg-purple-500/[0.12] transition-colors cursor-pointer"
              >
                <span className="relative w-9 h-9 rounded-xl flex items-center justify-center bg-purple-500/15 text-purple-200">
                  {expanded ? <ChevronUp className="w-[18px] h-[18px]" aria-hidden="true" /> : <LayoutGrid className="w-[18px] h-[18px]" aria-hidden="true" />}
                  {!expanded && hiddenCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[20px] h-[18px] px-1 rounded-full bg-purple-500 text-[10px] font-black text-white flex items-center justify-center tabular-nums">
                      +{hiddenCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-[1.15] font-semibold text-purple-200">{expanded ? 'Menos' : 'Ver todas'}</span>
              </motion.button>
            )}
          </AnimatePresence>
        </motion.div>
      </LayoutGroup>
    </div>
  );
}
