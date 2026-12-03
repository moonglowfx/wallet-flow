import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowUpRight,
  Crown,
  PieChart,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatCurrency, formatTxAmount } from '../../data/finance.js';
import { getCategoryMeta, withAlpha, OTHER_BUCKET, OTHER_BUCKET_COLOR } from '../../data/categories.js';
import { titleKey } from '../../data/autoCategorize.js';
import { formatMonthName, formatMonthShort, shiftMonth } from './monthUtils.js';

const EASE_OUT = [0.22, 1, 0.36, 1];
const MAX_SLICES = 8; // 7 categorías con nombre + «Otras categorías»: nunca un 9.º color inventado
const TREND_MONTHS = 6;

const isTransfer = (tx) => /^tx-trf-/.test(tx?.id || '') || /^Transferencias/.test(tx?.category || '');

function groupByCategory(list) {
  const map = new Map();
  for (const tx of list) {
    const category = tx.category || 'Otros';
    let row = map.get(category);
    if (!row) {
      row = { category, amount: 0, count: 0, txs: [] };
      map.set(category, row);
    }
    row.amount += Number(tx.amount) || 0;
    row.count += 1;
    row.txs.push(tx);
  }
  return map;
}

/** Variación porcentual con su lectura: para gastos subir es peor; para ingresos, mejor. */
function describeDelta(current, previous, kind) {
  if (!previous) return current > 0 ? { label: 'Nuevo', tone: 'new' } : null;
  const pct = ((current - previous) / previous) * 100;
  if (Math.abs(pct) < 0.5) return { label: 'Igual', tone: 'flat', pct: 0 };
  const up = pct > 0;
  const good = kind === 'expense' ? !up : up;
  return { label: `${up ? '+' : '−'}${Math.abs(pct).toFixed(0)}%`, tone: good ? 'good' : 'bad', up, pct };
}

const DeltaBadge = ({ delta, size = 'sm' }) => {
  if (!delta) return null;
  const tones = {
    good: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
    bad: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
    new: 'bg-purple-500/15 border-purple-400/35 text-purple-200',
    flat: 'bg-white/5 border-white/10 text-zinc-300',
  };
  const Icon = delta.tone === 'new' ? Sparkles : delta.up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border font-bold font-mono shrink-0 ${tones[delta.tone]} ${
        size === 'lg' ? 'px-2.5 py-1 text-xs' : 'px-1.5 py-0.5 text-[10px]'
      }`}
    >
      {delta.tone !== 'flat' && <Icon className={size === 'lg' ? 'w-3.5 h-3.5' : 'w-3 h-3'} aria-hidden="true" />}
      {delta.label}
    </span>
  );
};

/** Anillo pequeño: porcentaje de la categoría sobre el total del mes, con su icono en el centro. */
const MiniRing = ({ fraction, color, Icon, size = 64, stroke = 6, delay = 0 }) => {
  const r = (size - stroke) / 2;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.max(0.02, Math.min(1, fraction)) }}
          transition={{ duration: 1, delay, ease: EASE_OUT }}
          style={{ filter: `drop-shadow(0 0 6px ${withAlpha(color, 0.55)})` }}
        />
      </svg>
      <span
        className="absolute inset-[22%] rounded-full flex items-center justify-center"
        style={{ background: withAlpha(color, 0.16), color }}
      >
        <Icon className="w-1/2 h-1/2" aria-hidden="true" />
      </span>
    </div>
  );
};

/** Rueda principal: un segmento por categoría con hueco de superficie entre segmentos. */
const MainWheel = ({ slices, total, activeKey, onHover, onSelect, center }) => {
  const size = 260;
  const stroke = 28;
  const r = (size - stroke - 12) / 2;
  const circumference = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 3 : 0;
  let cumulative = 0;

  return (
    <div className="relative mx-auto w-full max-w-[280px] aspect-square">
      {/* Halo que toma el color del segmento activo */}
      <motion.div
        className="absolute inset-[12%] rounded-full blur-3xl"
        animate={{
          background: withAlpha(slices.find((s) => s.key === activeKey)?.color || '#A855F7', 0.28),
        }}
        transition={{ duration: 0.5 }}
        aria-hidden="true"
      />
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="relative w-full h-full -rotate-90 overflow-visible"
        role="img"
        aria-label={`Distribución por categoría: ${slices
          .map((s) => `${s.label} ${Math.round((s.amount / total) * 100)}%`)
          .join(', ')}`}
      >
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={stroke} />
        {slices.map((slice, index) => {
          const length = (slice.amount / total) * circumference;
          const dash = Math.max(0.6, length - gap);
          const offset = cumulative;
          cumulative += length;
          const isActive = activeKey === slice.key;
          const dimmed = activeKey && !isActive;
          return (
            <motion.circle
              key={slice.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={slice.color}
              strokeDashoffset={-offset}
              pointerEvents="stroke"
              initial={{ strokeDasharray: `0 ${circumference}`, strokeWidth: stroke }}
              animate={{
                strokeDasharray: `${dash} ${circumference}`,
                strokeWidth: isActive ? stroke + 8 : stroke,
                opacity: dimmed ? 0.32 : 1,
              }}
              transition={{
                strokeDasharray: { duration: 0.9, delay: 0.08 + index * 0.07, ease: EASE_OUT },
                strokeWidth: { type: 'spring', stiffness: 380, damping: 26 },
                opacity: { duration: 0.2 },
              }}
              style={{
                cursor: 'pointer',
                filter: isActive ? `drop-shadow(0 0 10px ${withAlpha(slice.color, 0.7)})` : 'none',
              }}
              onMouseEnter={() => onHover(slice.key)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(slice)}
            />
          );
        })}
      </svg>
      <div className="absolute inset-[22%] rounded-full flex items-center justify-center text-center pointer-events-none">
        {center}
      </div>
    </div>
  );
};

/** Barras de los últimos meses para la categoría abierta. El mes activo va resaltado y rotulado. */
const TrendBars = ({ points, color, currency, exchangeRate }) => {
  const max = Math.max(...points.map((p) => p.amount), 0.0001);
  const [hover, setHover] = useState(null);
  return (
    <div className="relative">
      <div className="flex items-end justify-between gap-2 h-36 pt-6">
        {points.map((p, index) => {
          const isCurrent = index === points.length - 1;
          const showLabel = isCurrent || hover === index;
          const height = p.amount > 0 ? Math.max(6, (p.amount / max) * 100) : 2;
          return (
            <button
              key={p.key}
              type="button"
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(index)}
              onBlur={() => setHover(null)}
              className="relative flex-1 h-full flex flex-col justify-end items-center group cursor-default"
              aria-label={`${formatMonthName(p.key)}: ${formatCurrency(p.amount, currency, exchangeRate)}`}
            >
              {showLabel && (
                <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold font-mono text-white bg-black/70 border border-white/10 rounded-md px-1.5 py-0.5 z-10">
                  {formatCurrency(p.amount, currency, exchangeRate, false)}
                </span>
              )}
              <motion.span
                className="w-full max-w-[34px] rounded-t-[4px] rounded-b-[2px]"
                style={{
                  background: isCurrent
                    ? `linear-gradient(180deg, ${color}, ${withAlpha(color, 0.55)})`
                    : withAlpha(color, hover === index ? 0.55 : 0.3),
                  boxShadow: isCurrent ? `0 0 16px ${withAlpha(color, 0.45)}` : 'none',
                }}
                initial={{ height: '2%' }}
                animate={{ height: `${height}%` }}
                transition={{ duration: 0.7, delay: 0.05 * index, ease: EASE_OUT }}
              />
            </button>
          );
        })}
      </div>
      <div className="flex justify-between gap-2 mt-1.5 border-t border-white/10 pt-1.5">
        {points.map((p, index) => (
          <span
            key={p.key}
            className={`flex-1 text-center text-[10px] font-semibold ${
              index === points.length - 1 ? 'text-white' : 'text-zinc-400'
            }`}
          >
            {formatMonthShort(p.key)}
          </span>
        ))}
      </div>
    </div>
  );
};

/** Hoja de detalle de una categoría: tendencia, conceptos principales y movimientos del mes. */
const CategorySheet = ({ row, kind, total, monthKey, trend, currency, exchangeRate, accounts, onClose, onEdit }) => {
  const closeRef = useRef(null);
  const sheetRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const meta = getCategoryMeta(row.category);
  const Icon = meta.icon;
  const share = total > 0 ? row.amount / total : 0;

  // Solo al montar/desmontar: el padre pasa onClose en línea y re-ejecutar el efecto robaría el foco en cada render.
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onCloseRef.current();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      // Devuelve el foco a la tarjeta que abrió el detalle, salvo que otro diálogo (p. ej. editar) ya lo tenga.
      const active = document.activeElement;
      const focusIsFree = !active || active === document.body || sheetRef.current?.contains(active);
      if (focusIsFree && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const concepts = useMemo(() => {
    const map = new Map();
    for (const tx of row.txs) {
      const key = titleKey(tx.title) || tx.title;
      const entry = map.get(key) || { key, title: tx.title, amount: 0, count: 0 };
      entry.amount += Number(tx.amount) || 0;
      entry.count += 1;
      map.set(key, entry);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount).slice(0, 5);
  }, [row]);

  const txs = useMemo(
    () => [...row.txs].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.amount - a.amount),
    [row]
  );
  const average = row.count ? row.amount / row.count : 0;
  const fmt = (v) => formatCurrency(v, currency, exchangeRate);

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[9000] flex items-end sm:items-center justify-center sm:p-4"
      initial={{ backgroundColor: 'rgba(0,0,0,0)' }}
      animate={{ backgroundColor: 'rgba(0,0,0,0.72)' }}
      exit={{ backgroundColor: 'rgba(0,0,0,0)' }}
      transition={{ duration: 0.2 }}
      ref={sheetRef}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-sheet-title"
    >
      <motion.div
        className="relative w-full sm:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#13111D] border-t sm:border border-white/12 overflow-hidden shadow-[0_30px_80px_rgba(0,0,0,0.75)]"
        initial={{ y: 60, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 80, opacity: 0, transition: { duration: 0.16 } }}
        transition={{ type: 'spring', stiffness: 340, damping: 32 }}
      >
        <div
          className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full blur-3xl"
          style={{ background: withAlpha(meta.color, 0.25) }}
          aria-hidden="true"
        />
        <div className="sm:hidden mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-white/20" aria-hidden="true" />

        <div className="relative px-5 pt-4 sm:pt-5 pb-4 flex items-start gap-4 border-b border-white/10">
          <MiniRing fraction={share} color={meta.color} Icon={Icon} size={72} stroke={7} />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-zinc-400 font-semibold">{formatMonthName(monthKey)}</p>
            <h3 id="cat-sheet-title" className="text-lg font-black text-white leading-tight truncate">
              {row.category}
            </h3>
            <div className="mt-1 flex items-center gap-2 flex-wrap">
              <span className="text-xl font-black font-mono text-white">{fmt(row.amount)}</span>
              <DeltaBadge delta={describeDelta(row.amount, row.prevAmount, kind)} size="lg" />
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative flex-1 min-h-0 overflow-y-auto custom-scrollbar overscroll-contain p-5 space-y-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: `Del total de ${kind === 'expense' ? 'gastos' : 'ingresos'}`, value: `${(share * 100).toFixed(1)}%` },
              { label: 'Movimientos', value: row.count },
              { label: 'Promedio', value: formatCurrency(average, currency, exchangeRate, false) },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl bg-white/[0.04] border border-white/10 px-2 py-2.5">
                <p className="text-base font-black text-white font-mono truncate">{item.value}</p>
                <p className="text-[10px] text-zinc-400 font-semibold leading-tight mt-0.5">{item.label}</p>
              </div>
            ))}
          </div>

          <section>
            <h4 className="text-xs font-bold text-zinc-200 mb-1">Últimos {TREND_MONTHS} meses</h4>
            <TrendBars points={trend} color={meta.color} currency={currency} exchangeRate={exchangeRate} />
          </section>

          {concepts.length > 0 && (
            <section>
              <h4 className="text-xs font-bold text-zinc-200 mb-2">En qué se fue</h4>
              <ul className="space-y-2">
                {concepts.map((c, index) => (
                  <li key={c.key} className="text-xs">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-white truncate">
                        {c.title}
                        {c.count > 1 && <span className="text-zinc-400 font-normal"> · {c.count} veces</span>}
                      </span>
                      <span className="font-mono font-bold text-zinc-200 shrink-0">
                        {formatCurrency(c.amount, currency, exchangeRate, false)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: meta.color }}
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(3, (c.amount / row.amount) * 100)}%` }}
                        transition={{ duration: 0.7, delay: 0.1 + index * 0.06, ease: EASE_OUT }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h4 className="text-xs font-bold text-zinc-200 mb-2">Movimientos ({txs.length})</h4>
            <ul className="rounded-2xl border border-white/10 divide-y divide-white/5 overflow-hidden">
              {txs.map((tx) => {
                const acc = accounts.find((a) => a.id === tx.accountId);
                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => onEdit(tx)}
                      className="w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-white truncate">{tx.title}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          {tx.date} · {acc?.name || 'Sin cuenta'}
                        </span>
                      </span>
                      <span
                        className={`text-sm font-black font-mono shrink-0 ${
                          kind === 'expense' ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {kind === 'expense' ? '−' : '+'}
                        {formatTxAmount(tx, false)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
};

export const CategoryWheels = ({
  transactions = [],
  accounts = [],
  monthKey,
  currency,
  exchangeRate,
  onEditTransaction,
  onOpenNewTransaction,
}) => {
  const [kind, setKind] = useState('expense');
  const [hoverKey, setHoverKey] = useState(null);
  const [pinnedKey, setPinnedKey] = useState(null);
  const [openCategory, setOpenCategory] = useState(null);
  const activeKey = hoverKey || pinnedKey;

  // Al cambiar de mes, de cuenta o de tipo se suelta la selección
  useEffect(() => {
    setPinnedKey(null);
    setHoverKey(null);
  }, [monthKey, kind, transactions]);

  const prevKey = shiftMonth(monthKey, -1);
  const countable = useMemo(
    () => transactions.filter((tx) => tx.type === kind && !isTransfer(tx) && tx.date),
    [transactions, kind]
  );

  const { rows, total, prevTotal } = useMemo(() => {
    const current = groupByCategory(countable.filter((tx) => tx.date.startsWith(monthKey)));
    const previous = groupByCategory(countable.filter((tx) => tx.date.startsWith(prevKey)));
    const list = [...current.values()]
      .map((row) => ({ ...row, prevAmount: previous.get(row.category)?.amount || 0 }))
      .sort((a, b) => b.amount - a.amount);
    const sum = list.reduce((acc, row) => acc + row.amount, 0);
    const prevSum = [...previous.values()].reduce((acc, row) => acc + row.amount, 0);
    return { rows: list, total: sum, prevTotal: prevSum };
  }, [countable, monthKey, prevKey]);

  const slices = useMemo(() => {
    const named = rows.length > MAX_SLICES ? rows.slice(0, MAX_SLICES - 1) : rows;
    const rest = rows.length > MAX_SLICES ? rows.slice(MAX_SLICES - 1) : [];
    const list = named.map((row) => {
      const meta = getCategoryMeta(row.category);
      return { key: row.category, label: row.category, amount: row.amount, color: meta.color, Icon: meta.icon, row };
    });
    if (rest.length) {
      list.push({
        key: OTHER_BUCKET,
        label: `${OTHER_BUCKET} (${rest.length})`,
        amount: rest.reduce((acc, row) => acc + row.amount, 0),
        color: OTHER_BUCKET_COLOR,
        Icon: PieChart,
        row: null,
      });
    }
    return list;
  }, [rows]);

  const insights = useMemo(() => {
    const list = [];
    if (rows[0] && total > 0) {
      list.push({
        icon: Crown,
        text: `${rows[0].category} se lleva el ${Math.round((rows[0].amount / total) * 100)}%`,
        color: getCategoryMeta(rows[0].category).color,
      });
    }
    const withPrev = rows.filter((r) => r.prevAmount > 0);
    const riser = [...withPrev].sort((a, b) => b.amount - b.prevAmount - (a.amount - a.prevAmount))[0];
    if (riser && riser.amount > riser.prevAmount) {
      list.push({
        icon: TrendingUp,
        text: `${riser.category} ${kind === 'expense' ? 'subió' : 'creció'} ${describeDelta(riser.amount, riser.prevAmount, kind).label} vs ${formatMonthShort(prevKey)}`,
        color: getCategoryMeta(riser.category).color,
      });
    }
    const prevRows = groupByCategory(countable.filter((tx) => tx.date.startsWith(prevKey)));
    const faller = [...prevRows.values()]
      .map((p) => ({ category: p.category, prev: p.amount, now: rows.find((r) => r.category === p.category)?.amount || 0 }))
      .sort((a, b) => a.now - a.prev - (b.now - b.prev))[0];
    if (faller && faller.now < faller.prev) {
      list.push({
        icon: TrendingDown,
        text: `${faller.category} ${kind === 'expense' ? 'bajó' : 'cayó'} ${describeDelta(faller.now, faller.prev, kind).label.replace('+', '')}`,
        color: getCategoryMeta(faller.category).color,
      });
    }
    return list;
  }, [rows, total, kind, prevKey, countable]);

  const openRow = openCategory ? rows.find((r) => r.category === openCategory) : null;
  const trend = useMemo(() => {
    if (!openCategory) return [];
    return Array.from({ length: TREND_MONTHS }, (_, i) => {
      const key = shiftMonth(monthKey, i - (TREND_MONTHS - 1));
      const amount = countable
        .filter((tx) => tx.category === openCategory && tx.date.startsWith(key))
        .reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);
      return { key, amount };
    });
  }, [openCategory, countable, monthKey]);

  const fmt = (v) => formatCurrency(v, currency, exchangeRate);
  const totalDelta = describeDelta(total, prevTotal, kind);
  const activeSlice = slices.find((s) => s.key === activeKey);

  const selectSlice = (slice) => {
    if (!slice.row) {
      setPinnedKey((k) => (k === slice.key ? null : slice.key));
      return;
    }
    setOpenCategory(slice.key);
  };

  const center = (
    <AnimatePresence mode="wait" initial={false}>
      {activeSlice ? (
        <motion.div
          key={activeSlice.key}
          initial={{ scale: 0.9, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.94, opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: 0.18 }}
          className="flex flex-col items-center gap-1 px-1"
        >
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center"
            style={{ background: withAlpha(activeSlice.color, 0.2), color: activeSlice.color }}
          >
            <activeSlice.Icon className="w-4.5 h-4.5 w-[18px] h-[18px]" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold text-zinc-300 leading-tight line-clamp-2">{activeSlice.label}</span>
          <span className="text-base sm:text-lg font-black text-white font-mono leading-none">
            {formatCurrency(activeSlice.amount, currency, exchangeRate, false)}
          </span>
          <span className="text-[11px] font-bold font-mono text-zinc-300">
            {((activeSlice.amount / total) * 100).toFixed(1)}%
          </span>
        </motion.div>
      ) : (
        <motion.div
          key="total"
          initial={{ scale: 0.92, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.94, opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: 0.2 }}
          className="flex flex-col items-center gap-1"
        >
          <span className="text-[11px] font-semibold text-zinc-400">
            {kind === 'expense' ? 'Gastado' : 'Recibido'} en {formatMonthShort(monthKey)}
          </span>
          <span className="text-xl sm:text-2xl font-black text-white font-mono leading-none tracking-tight">
            {formatCurrency(total, currency, exchangeRate, false)}
          </span>
          <span className="text-[10px] text-zinc-400 font-semibold">{currency}</span>
          {totalDelta && <DeltaBadge delta={totalDelta} />}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="space-y-4">
      {/* Gastos / Ingresos */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="relative grid grid-cols-2 p-1 rounded-2xl bg-black/40 border border-white/10 w-full sm:w-auto" role="tablist">
          {[
            { id: 'expense', label: 'Gastos', Icon: TrendingDown },
            { id: 'income', label: 'Ingresos', Icon: TrendingUp },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={kind === id}
              onClick={() => setKind(id)}
              className={`relative min-h-[40px] px-5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                kind === id ? 'text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {kind === id && (
                <motion.span
                  layoutId="wheel-kind-pill"
                  className={`absolute inset-0 rounded-xl border ${
                    id === 'expense'
                      ? 'bg-rose-500/25 border-rose-400/40'
                      : 'bg-emerald-500/25 border-emerald-400/40'
                  }`}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <Icon className="relative w-3.5 h-3.5" aria-hidden="true" />
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        {insights.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar w-full sm:w-auto sm:flex-1 sm:min-w-0 -mx-1 px-1">
            {insights.map((item, index) => (
              <motion.span
                key={item.text}
                initial={{ y: 8, scale: 0.96 }}
                animate={{ y: 0, scale: 1 }}
                transition={{ delay: 0.1 + index * 0.08, type: 'spring', stiffness: 300, damping: 24 }}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] font-semibold text-zinc-200 whitespace-nowrap"
              >
                <item.icon className="w-3.5 h-3.5" style={{ color: item.color }} aria-hidden="true" />
                {item.text}
              </motion.span>
            ))}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="liquid-glass p-10 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center">
            <PieChart className="w-6 h-6 text-purple-300" aria-hidden="true" />
          </div>
          <h3 className="text-base font-bold text-white">
            Sin {kind === 'expense' ? 'gastos' : 'ingresos'} en {formatMonthName(monthKey)}
          </h3>
          <p className="text-xs text-zinc-400 max-w-xs mx-auto">
            Cuando registres movimientos en esta cuenta y este mes, aquí verás en qué se reparten por categoría.
          </p>
          {onOpenNewTransaction && (
            <button
              type="button"
              onClick={onOpenNewTransaction}
              className="liquid-button-primary px-5 min-h-[44px] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Registrar movimiento
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Rueda principal + leyenda (tabla accesible de la rueda) */}
          <motion.div
            key={`${kind}-${monthKey}`}
            initial={{ y: 12, scale: 0.985 }}
            animate={{ y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            className="liquid-glass p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,300px)_1fr] gap-5 lg:gap-8 items-center overflow-hidden"
          >
            <MainWheel
              slices={slices}
              total={total}
              activeKey={activeKey}
              onHover={setHoverKey}
              onSelect={selectSlice}
              center={center}
            />
            <ul className="space-y-1" aria-label="Leyenda por categoría">
              {slices.map((slice, index) => {
                const pct = (slice.amount / total) * 100;
                const active = activeKey === slice.key;
                return (
                  <li key={slice.key}>
                    <motion.button
                      type="button"
                      initial={{ x: -10 }}
                      animate={{ x: 0 }}
                      transition={{ delay: 0.15 + index * 0.05, type: 'spring', stiffness: 300, damping: 26 }}
                      onMouseEnter={() => setHoverKey(slice.key)}
                      onMouseLeave={() => setHoverKey(null)}
                      onFocus={() => setHoverKey(slice.key)}
                      onBlur={() => setHoverKey(null)}
                      onClick={() => selectSlice(slice)}
                      className={`w-full min-h-[48px] px-2.5 py-2 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: withAlpha(slice.color, 0.18), color: slice.color }}
                      >
                        <slice.Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">{slice.label}</span>
                          <span className="text-xs font-black font-mono text-white shrink-0">
                            {formatCurrency(slice.amount, currency, exchangeRate, false)}
                          </span>
                        </span>
                        <span className="mt-1 flex items-center gap-2">
                          <span className="h-1.5 flex-1 rounded-full bg-white/[0.06] overflow-hidden">
                            <motion.span
                              className="block h-full rounded-full"
                              style={{ background: slice.color }}
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max(2, pct)}%` }}
                              transition={{ duration: 0.8, delay: 0.2 + index * 0.05, ease: EASE_OUT }}
                            />
                          </span>
                          <span className="text-[10px] font-bold font-mono text-zinc-400 w-10 text-right shrink-0">
                            {pct.toFixed(1)}%
                          </span>
                        </span>
                      </span>
                    </motion.button>
                  </li>
                );
              })}
            </ul>
          </motion.div>

          {/* Una rueda por categoría */}
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-2.5 px-1">
              <h3 className="text-sm font-bold text-white">Cada categoría</h3>
              <span className="text-[11px] text-zinc-400">Toca una para ver el detalle</span>
            </div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-3 gap-3">
              {rows.map((row, index) => {
                const meta = getCategoryMeta(row.category);
                const share = total > 0 ? row.amount / total : 0;
                return (
                  <motion.button
                    key={`${kind}-${monthKey}-${row.category}`}
                    type="button"
                    onClick={() => setOpenCategory(row.category)}
                    initial={{ y: 16, scale: 0.97 }}
                    animate={{ y: 0, scale: 1 }}
                    transition={{ delay: Math.min(index, 10) * 0.045, type: 'spring', stiffness: 280, damping: 24 }}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.97 }}
                    className="relative liquid-glass p-3.5 flex items-center gap-3.5 text-left cursor-pointer overflow-hidden group"
                    style={{ borderColor: withAlpha(meta.color, 0.25) }}
                  >
                    <span
                      className="pointer-events-none absolute -right-10 -top-10 w-28 h-28 rounded-full blur-2xl opacity-60 group-hover:opacity-100 transition-opacity"
                      style={{ background: withAlpha(meta.color, 0.22) }}
                      aria-hidden="true"
                    />
                    <MiniRing fraction={share} color={meta.color} Icon={meta.icon} delay={0.1 + Math.min(index, 10) * 0.05} />
                    <span className="relative min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">{row.category}</span>
                        <span className="text-[11px] font-black font-mono text-zinc-300 shrink-0">
                          {(share * 100).toFixed(0)}%
                        </span>
                      </span>
                      <span className="block text-base font-black text-white font-mono mt-0.5 truncate">
                        {fmt(row.amount)}
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-400 truncate">
                          {row.count === 1 ? '1 movimiento' : `${row.count} movimientos`}
                        </span>
                        <DeltaBadge delta={describeDelta(row.amount, row.prevAmount, kind)} />
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </>
      )}

      <AnimatePresence>
        {openRow && (
          <CategorySheet
            key={openRow.category}
            row={openRow}
            kind={kind}
            total={total}
            monthKey={monthKey}
            trend={trend}
            currency={currency}
            exchangeRate={exchangeRate}
            accounts={accounts}
            onClose={() => setOpenCategory(null)}
            onEdit={(tx) => {
              setOpenCategory(null);
              onEditTransaction?.(tx);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
