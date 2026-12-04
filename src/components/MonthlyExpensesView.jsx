import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion';
import {
  Search,
  TrendingDown,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Clock,
  ChevronLeft,
  ChevronRight,
  Flame,
  Coins,
  Edit2,
  Trash2,
  BarChart3,
  CreditCard,
  Banknote,
  Layers,
  ListOrdered,
  PieChart,
} from 'lucide-react';
import { formatCurrency, formatAccountBalance, DEFAULT_USD_COP_RATE, formatTxAmount, todayLocalISO } from '../data/finance.js';
import { getCategoryMeta, withAlpha } from '../data/categories.js';
import { AnimatedCounter } from './AnimatedCounter.jsx';
import { CategoryWheels } from './monthly/CategoryWheels.jsx';
import { formatMonthName, formatMonthShort } from './monthly/monthUtils.js';

const ACCOUNT_KEY = 'wf_monthly_account';
const SUBTAB_KEY = 'wf_monthly_tab';
const isAnt = (tx) => tx.isAntExpense || (tx.type === 'expense' && Number(tx.amount) <= 15);
const isTransfer = (tx) => /^tx-trf-/.test(tx?.id || '') || /^Transferencias/.test(tx?.category || '');

const readPref = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};
const writePref = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* almacenamiento no disponible */
  }
};

const ACCOUNT_STYLE = {
  credit: { Icon: CreditCard, color: '#FB7185', label: 'Tarjeta' },
  cash: { Icon: Banknote, color: '#34D399', label: 'Efectivo' },
  bank: { Icon: Building2, color: '#A78BFA', label: 'Banco' },
};
const accountStyle = (acc) => ACCOUNT_STYLE[acc?.type] || ACCOUNT_STYLE.bank;

/** Selector de cuenta en lo alto de la vista: todo lo de abajo (meses, totales, ruedas y lista) responde a él. */
const AccountRail = ({ accounts, selectedId, onSelect, spentByAccount, monthKey, currency, exchangeRate }) => {
  const railRef = useRef(null);
  const railMountedRef = useRef(false);
  useEffect(() => {
    // Centra la cuenta elegida moviendo SOLO el carril (scrollIntoView también movía la página y, al montar
    // durante la animación de entrada, se cancelaba y la cuenta quedaba fuera de vista en móvil).
    const rail = railRef.current;
    const el = rail?.querySelector('[data-active="true"]');
    if (!rail || !el) return;
    const behavior = railMountedRef.current ? 'smooth' : 'auto';
    railMountedRef.current = true;
    const left = el.offsetLeft - rail.offsetLeft - (rail.clientWidth - el.offsetWidth) / 2;
    rail.scrollTo({ left: Math.max(0, left), behavior });
  }, [selectedId]);

  const allSpent = Object.values(spentByAccount).reduce((sum, v) => sum + v, 0);
  const items = [
    {
      id: 'all',
      name: 'Todas las cuentas',
      sub: `${accounts.length} ${accounts.length === 1 ? 'cuenta' : 'cuentas'}`,
      Icon: Layers,
      color: '#C084FC',
      spent: allSpent,
    },
    ...accounts.map((acc) => {
      const style = accountStyle(acc);
      return {
        id: acc.id,
        name: acc.name,
        sub: formatAccountBalance(acc.balance, acc.currency, null, exchangeRate),
        Icon: style.Icon,
        color: style.color,
        spent: spentByAccount[acc.id] || 0,
      };
    }),
  ];

  return (
    <section aria-label="Elegir cuenta">
      <div className="flex items-center justify-between px-1 mb-2">
        <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-[0.12em]">Cuenta</h2>
        <span className="text-[11px] text-zinc-400">Gastado en {formatMonthShort(monthKey)}</span>
      </div>
      <LayoutGroup id="account-rail">
        <div ref={railRef} className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 snap-x" role="radiogroup">
          {items.map((item, index) => {
            const active = selectedId === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-active={active}
                onClick={() => onSelect(item.id)}
                initial={{ y: 10 }}
                animate={{ y: 0 }}
                transition={{ delay: Math.min(index, 8) * 0.04, type: 'spring', stiffness: 320, damping: 26 }}
                whileTap={{ scale: 0.97 }}
                className={`relative snap-start shrink-0 w-[168px] sm:w-[190px] min-h-[96px] rounded-2xl p-3 text-left cursor-pointer overflow-hidden border transition-colors ${
                  active ? 'border-transparent' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="account-rail-active"
                    className="absolute inset-0 rounded-2xl"
                    style={{
                      background: `linear-gradient(140deg, ${withAlpha(item.color, 0.32)}, rgba(124,58,237,0.22) 55%, rgba(192,38,211,0.18))`,
                      boxShadow: `inset 0 0 0 1.5px ${withAlpha(item.color, 0.75)}, 0 12px 30px ${withAlpha(item.color, 0.22)}`,
                    }}
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="relative flex items-center gap-2">
                  <span
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: withAlpha(item.color, active ? 0.3 : 0.16), color: item.color }}
                  >
                    <item.Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-white truncate">{item.name}</span>
                    <span className="block text-[10px] text-zinc-400 truncate font-mono">{item.sub}</span>
                  </span>
                </span>
                <span className="relative block mt-2.5 text-[15px] font-black font-mono text-white truncate">
                  −{formatCurrency(item.spent, currency, exchangeRate, false)}
                </span>
              </motion.button>
            );
          })}
        </div>
      </LayoutGroup>
    </section>
  );
};

export const MonthlyExpensesView = ({
  transactions = [],
  accounts = [],
  selectedYear = '2026',
  setSelectedYear,
  availableYears = ['2026', 'all'],
  currency = 'USD',
  exchangeRate = DEFAULT_USD_COP_RATE,
  onOpenNewTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all', 'expense', 'income', 'ant'
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAccountId, setSelectedAccountId] = useState(() => readPref(ACCOUNT_KEY, 'all'));
  const [subTab, setSubTab] = useState(() => (readPref(SUBTAB_KEY, 'movements') === 'categories' ? 'categories' : 'movements'));

  // Una cuenta guardada que ya no existe vuelve a «Todas»
  useEffect(() => {
    if (selectedAccountId !== 'all' && accounts.length && !accounts.some((a) => a.id === selectedAccountId)) {
      setSelectedAccountId('all');
    }
  }, [accounts, selectedAccountId]);

  const selectAccount = (id) => {
    setSelectedAccountId(id);
    setSelectedCategory('all');
    writePref(ACCOUNT_KEY, id);
  };
  const selectSubTab = (tab) => {
    setSubTab(tab);
    writePref(SUBTAB_KEY, tab);
  };

  // Movimientos de la cuenta elegida (todos los años: las comparaciones cruzan de diciembre a enero)
  const accountTransactions = useMemo(
    () => (selectedAccountId === 'all' ? transactions : transactions.filter((t) => t.accountId === selectedAccountId)),
    [transactions, selectedAccountId]
  );

  const scopedTransactions = useMemo(() => {
    if (selectedYear && selectedYear !== 'all') {
      return accountTransactions.filter((t) => t.date && t.date.startsWith(String(selectedYear)));
    }
    return accountTransactions;
  }, [accountTransactions, selectedYear]);

  // Movimientos agrupados por mes (YYYY-MM), del más reciente al más antiguo
  const monthGroups = useMemo(() => {
    const groups = {};
    scopedTransactions.forEach((t) => {
      if (!t.date) return;
      const monthKey = t.date.slice(0, 7);
      if (!groups[monthKey]) {
        groups[monthKey] = { monthKey, transactions: [], totalIncome: 0, totalExpense: 0, antTotal: 0 };
      }
      groups[monthKey].transactions.push(t);
      const amt = Number(t.amount) || 0;
      if (t.type === 'income') groups[monthKey].totalIncome += amt;
      else if (t.type === 'expense') {
        groups[monthKey].totalExpense += amt;
        if (isAnt(t)) groups[monthKey].antTotal += amt;
      }
    });
    Object.keys(groups).forEach((key) => {
      groups[key].transactions.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
      groups[key].netBalance = groups[key].totalIncome - groups[key].totalExpense;
    });
    return Object.keys(groups)
      .sort((a, b) => b.localeCompare(a))
      .map((k) => groups[k]);
  }, [scopedTransactions]);

  const [activeMonthKey, setActiveMonthKey] = useState(() => monthGroups[0]?.monthKey || todayLocalISO().slice(0, 7));

  // El mes activo se conserva al cambiar de cuenta si esa cuenta también tiene movimientos ese mes
  useEffect(() => {
    if (monthGroups.length > 0 && !monthGroups.some((g) => g.monthKey === activeMonthKey)) {
      setActiveMonthKey(monthGroups[0].monthKey);
    }
  }, [monthGroups, activeMonthKey]);

  const activeIndex = useMemo(() => monthGroups.findIndex((g) => g.monthKey === activeMonthKey), [monthGroups, activeMonthKey]);
  const activeGroup = monthGroups[activeIndex] || monthGroups[0] || null;
  const monthKey = activeGroup?.monthKey || activeMonthKey;

  const goToMonth = (key) => {
    setActiveMonthKey(key);
    setSelectedCategory('all');
  };
  const handlePrevMonth = () => activeIndex < monthGroups.length - 1 && goToMonth(monthGroups[activeIndex + 1].monthKey);
  const handleNextMonth = () => activeIndex > 0 && goToMonth(monthGroups[activeIndex - 1].monthKey);

  // Lo gastado este mes por cada cuenta (para las tarjetas del selector)
  const spentByAccount = useMemo(() => {
    const map = {};
    for (const t of transactions) {
      if (t.type !== 'expense' || isTransfer(t) || !t.date?.startsWith(monthKey)) continue;
      map[t.accountId] = (map[t.accountId] || 0) + (Number(t.amount) || 0);
    }
    return map;
  }, [transactions, monthKey]);

  const displayedTransactions = useMemo(() => {
    if (!activeGroup) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeGroup.transactions.filter((tx) => {
      if (filterType === 'expense' && tx.type !== 'expense') return false;
      if (filterType === 'income' && tx.type !== 'income') return false;
      if (filterType === 'ant' && !isAnt(tx)) return false;
      if (selectedCategory !== 'all' && tx.category !== selectedCategory) return false;
      if (q) {
        const hit =
          tx.title?.toLowerCase().includes(q) || tx.notes?.toLowerCase().includes(q) || tx.category?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [activeGroup, filterType, selectedCategory, searchQuery]);

  const availableCategories = useMemo(
    () => (activeGroup ? Array.from(new Set(activeGroup.transactions.map((t) => t.category))) : []),
    [activeGroup]
  );

  const topExpenseCategories = useMemo(() => {
    if (!activeGroup || activeGroup.totalExpense <= 0) return [];
    const map = {};
    activeGroup.transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + (Number(t.amount) || 0);
      });
    return Object.entries(map)
      .map(([cat, amt]) => ({ category: cat, amount: amt, percent: Math.round((amt / activeGroup.totalExpense) * 100) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4);
  }, [activeGroup]);

  const counts = useMemo(() => {
    if (!activeGroup) return { all: 0, expenses: 0, incomes: 0, ant: 0 };
    const list = activeGroup.transactions;
    return {
      all: list.length,
      expenses: list.filter((t) => t.type === 'expense').length,
      incomes: list.filter((t) => t.type === 'income').length,
      ant: list.filter(isAnt).length,
    };
  }, [activeGroup]);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const scopeLabel = selectedAccount ? selectedAccount.name : 'todas las cuentas';

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5 pb-6">
        {accounts.length > 0 && (
          <AccountRail
            accounts={accounts}
            selectedId={selectedAccountId}
            onSelect={selectAccount}
            spentByAccount={spentByAccount}
            monthKey={monthKey}
            currency={currency}
            exchangeRate={exchangeRate}
          />
        )}

        {/* Mes + subsecciones */}
        <div className="liquid-glass p-3.5 sm:p-5 space-y-3.5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full xl:w-auto">
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={activeIndex >= monthGroups.length - 1}
                className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 disabled:pointer-events-none text-zinc-300 hover:text-white border border-white/10 transition-colors cursor-pointer shrink-0"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="relative flex-1 xl:flex-initial xl:w-[220px] min-w-[140px]">
                <select
                  value={activeGroup?.monthKey || ''}
                  onChange={(e) => goToMonth(e.target.value)}
                  aria-label="Mes"
                  className="liquid-input font-bold text-sm sm:text-base min-h-[44px] py-2 pl-3 pr-7 cursor-pointer bg-[#14121E] border-purple-500/40 text-white w-full truncate"
                >
                  {monthGroups.length === 0 && <option value="">Sin movimientos</option>}
                  {monthGroups.map((g) => (
                    <option key={g.monthKey} value={g.monthKey}>
                      {formatMonthName(g.monthKey)} ({g.transactions.length} movs)
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                disabled={activeIndex <= 0}
                className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 disabled:pointer-events-none text-zinc-300 hover:text-white border border-white/10 transition-colors cursor-pointer shrink-0"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear && setSelectedYear(e.target.value)}
                className="liquid-input font-bold text-xs sm:text-sm min-h-[44px] py-2 pl-2.5 pr-6 cursor-pointer bg-[#14121E] border-purple-500/40 text-purple-200 w-auto shrink-0 hidden sm:block"
                aria-label="Año"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr === 'all' ? 'Todos' : yr}
                  </option>
                ))}
              </select>
            </div>

            {/* Subsecciones de Por mes */}
            <LayoutGroup id="monthly-subtabs">
              <div className="relative grid grid-cols-2 p-1 rounded-2xl bg-black/40 border border-white/10 w-full xl:w-[340px] shrink-0" role="tablist" aria-label="Vista del mes">
                {[
                  { id: 'movements', label: 'Movimientos', Icon: ListOrdered },
                  { id: 'categories', label: 'Por categorías', Icon: PieChart },
                ].map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={subTab === id}
                    onClick={() => selectSubTab(id)}
                    className={`relative min-h-[42px] px-3 rounded-xl text-xs sm:text-[13px] font-bold whitespace-nowrap flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      subTab === id ? 'text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {subTab === id && (
                      <motion.span
                        layoutId="monthly-subtab-pill"
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 shadow-liquid-purple border border-white/20"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                    <Icon className="relative w-4 h-4" aria-hidden="true" />
                    <span className="relative">{label}</span>
                  </button>
                ))}
              </div>
            </LayoutGroup>
          </div>

          {monthGroups.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {monthGroups.map((g) => {
                const isSelected = g.monthKey === activeGroup?.monthKey;
                return (
                  <button
                    key={g.monthKey}
                    type="button"
                    onClick={() => goToMonth(g.monthKey)}
                    aria-pressed={isSelected}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white border border-purple-300/40 shadow-liquid-purple'
                        : 'bg-white/[0.03] text-zinc-400 hover:text-white border border-white/10'
                    }`}
                  >
                    <span>{formatMonthName(g.monthKey)}</span>
                    <span className="text-[10px] opacity-80 font-mono">({g.transactions.length})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {subTab === 'categories' ? (
            <motion.div
              key="categories"
              initial={{ x: 24 }}
              animate={{ x: 0 }}
              exit={{ x: -24, opacity: 0, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            >
              <CategoryWheels
                transactions={accountTransactions}
                accounts={accounts}
                monthKey={monthKey}
                currency={currency}
                exchangeRate={exchangeRate}
                onEditTransaction={onEditTransaction}
                onOpenNewTransaction={onOpenNewTransaction}
              />
            </motion.div>
          ) : (
            <motion.div
              key="movements"
              initial={{ x: -24 }}
              animate={{ x: 0 }}
              exit={{ x: 24, opacity: 0, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="space-y-4"
            >
              {activeGroup && (
                <div className="liquid-glass p-3.5 sm:p-5 space-y-3 text-xs">
                  <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3">
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1 hover-lift transition-all min-w-0">
                      <span className="text-zinc-400 text-[11px] flex items-center gap-1 truncate">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">Ingresos</span>
                      </span>
                      <p className="text-base sm:text-lg 2xl:text-xl font-black text-emerald-400 truncate font-mono">
                        +<AnimatedCounter value={activeGroup.totalIncome} formatter={(v) => formatCurrency(v, currency, exchangeRate)} />
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 space-y-1 hover-lift transition-all min-w-0">
                      <span className="text-zinc-400 text-[11px] flex items-center gap-1 truncate">
                        <TrendingDown className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">Gastos</span>
                      </span>
                      <p className="text-base sm:text-lg 2xl:text-xl font-black text-rose-400 truncate font-mono">
                        -<AnimatedCounter value={activeGroup.totalExpense} formatter={(v) => formatCurrency(v, currency, exchangeRate)} />
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/25 space-y-1 hover-lift transition-all min-w-0">
                      <span className="text-zinc-400 text-[11px] flex items-center gap-1 truncate">
                        <Coins className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span className="truncate">Balance neto</span>
                      </span>
                      <p className={`text-base sm:text-xl font-black truncate font-mono ${activeGroup.netBalance >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                        {activeGroup.netBalance >= 0 ? '+' : ''}
                        <AnimatedCounter value={activeGroup.netBalance} formatter={(v) => formatCurrency(v, currency, exchangeRate)} />
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/25 space-y-1 min-w-0">
                      <span className="text-zinc-400 text-[11px] flex items-center gap-1 truncate">
                        <Flame className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                        <span className="truncate">Hormiga ({counts.ant})</span>
                      </span>
                      <p className="text-base sm:text-lg 2xl:text-xl font-black text-fuchsia-300 truncate font-mono">
                        {formatCurrency(activeGroup.antTotal || 0, currency, exchangeRate)}
                      </p>
                    </div>
                  </div>

                  {topExpenseCategories.length > 0 && (
                    <div className="pt-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] mb-2">
                        <span className="font-semibold text-purple-200 flex items-center gap-1.5 min-w-0">
                          <BarChart3 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <span className="truncate">Principales categorías · {scopeLabel}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => selectSubTab('categories')}
                          className="touch-hit shrink-0 text-purple-300 hover:text-white font-bold underline-offset-2 hover:underline cursor-pointer"
                        >
                          Ver ruedas
                        </button>
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                        {topExpenseCategories.map((item) => {
                          const meta = getCategoryMeta(item.category);
                          const active = selectedCategory === item.category;
                          return (
                            <button
                              key={item.category}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedCategory(active ? 'all' : item.category)}
                              className="p-2.5 rounded-xl border text-left transition-all cursor-pointer min-w-0"
                              style={{
                                background: active ? withAlpha(meta.color, 0.2) : 'rgba(0,0,0,0.3)',
                                borderColor: active ? withAlpha(meta.color, 0.6) : 'rgba(255,255,255,0.06)',
                              }}
                            >
                              <div className="flex items-center justify-between text-[11px] mb-1.5 gap-1">
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <meta.icon className="w-3.5 h-3.5 shrink-0" style={{ color: meta.color }} aria-hidden="true" />
                                  <span className="font-semibold text-white truncate">{item.category}</span>
                                </span>
                                <span className="text-zinc-300 font-mono font-bold shrink-0">{item.percent}%</span>
                              </div>
                              <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden mb-1.5">
                                <div className="h-full rounded-full" style={{ width: `${Math.max(3, item.percent)}%`, background: meta.color }} />
                              </div>
                              <p className="text-xs font-bold text-zinc-200 truncate font-mono">
                                {formatCurrency(item.amount, currency, exchangeRate)}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {accountTransactions.length === 0 ? (
                <div className="liquid-glass p-12 text-center space-y-4 max-w-lg mx-auto">
                  <Clock className="w-12 h-12 text-purple-400 mx-auto" />
                  <h3 className="text-lg font-bold text-white">
                    {selectedAccount ? `${selectedAccount.name} no tiene movimientos` : 'No hay movimientos registrados'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Registra tus primeros ingresos o egresos para consultarlos agrupados mes por mes.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenNewTransaction}
                    className="liquid-button-primary px-5 min-h-[44px] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shadow-neon-purple"
                  >
                    <span>+ Registrar Movimiento</span>
                  </button>
                </div>
              ) : activeGroup ? (
                <div className="space-y-4">
                  {/* Búsqueda, tipo y categoría */}
                  <div className="p-3.5 rounded-2xl liquid-glass space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                        <input
                          type="search"
                          placeholder={`Buscar en ${formatMonthName(activeGroup.monthKey)}...`}
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          aria-label="Buscar movimientos"
                          className="liquid-input pl-9 text-sm sm:text-xs min-h-[44px]"
                        />
                      </div>
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        aria-label="Categoría"
                        className="liquid-input text-xs min-h-[44px] px-3 cursor-pointer w-full sm:w-56 truncate"
                      >
                        <option value="all">Todas las categorías ({availableCategories.length})</option>
                        {availableCategories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 sm:flex items-center gap-1.5">
                      {[
                        { id: 'all', label: `Todos (${counts.all})`, on: 'bg-purple-600/40 text-purple-200 border-purple-400/50' },
                        { id: 'expense', label: `Gastos (${counts.expenses})`, Icon: TrendingDown, ic: 'text-rose-400', on: 'bg-rose-600/35 text-rose-200 border-rose-400/50' },
                        { id: 'income', label: `Ingresos (${counts.incomes})`, Icon: TrendingUp, ic: 'text-emerald-400', on: 'bg-emerald-600/35 text-emerald-200 border-emerald-400/50' },
                        { id: 'ant', label: `Hormiga (${counts.ant})`, Icon: Flame, ic: 'text-fuchsia-400', on: 'bg-fuchsia-600/35 text-fuchsia-200 border-fuchsia-400/50' },
                      ].map(({ id, label, Icon, ic, on }) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={filterType === id}
                          onClick={() => setFilterType(id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 truncate border ${
                            filterType === id ? on : 'bg-white/[0.03] text-zinc-400 hover:text-white border-white/5'
                          }`}
                        >
                          {Icon && <Icon className={`w-3.5 h-3.5 shrink-0 ${ic}`} aria-hidden="true" />}
                          <span className="truncate">{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lista cronológica del mes */}
                  <div className="liquid-glass rounded-2xl overflow-hidden border border-white/10">
                    <div className="p-3.5 sm:p-4 bg-white/[0.02] border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <h3 className="font-bold text-white flex items-center gap-2 min-w-0">
                        <Clock className="w-4 h-4 text-purple-400 shrink-0" />
                        <span className="truncate">
                          {formatMonthName(activeGroup.monthKey)} · {scopeLabel}
                        </span>
                      </h3>
                      <span className="text-zinc-400 font-mono text-[11px] sm:text-xs">
                        {displayedTransactions.length} de {activeGroup.transactions.length} registrados
                      </span>
                    </div>

                    {displayedTransactions.length === 0 ? (
                      <div className="p-8 text-center text-zinc-400 space-y-2">
                        <p className="text-sm font-semibold text-white">No hay movimientos que coincidan con el filtro</p>
                        <p className="text-xs text-zinc-400">Prueba cambiando la búsqueda o los filtros de tipo y categoría.</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-white/5">
                        {displayedTransactions.map((tx) => {
                          const acc = accounts.find((a) => a.id === tx.accountId);
                          const isIncome = tx.type === 'income';
                          const ant = !isIncome && isAnt(tx);
                          const meta = getCategoryMeta(tx.category);
                          const accStyle = accountStyle(acc);
                          return (
                            <div
                              key={tx.id}
                              onClick={() => onEditTransaction && onEditTransaction(tx)}
                              className="p-3.5 sm:p-4 hover:bg-white/[0.04] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs cursor-pointer group"
                            >
                              <div className="flex items-start sm:items-center gap-3 min-w-0">
                                <div
                                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border relative"
                                  style={{ background: withAlpha(meta.color, 0.14), borderColor: withAlpha(meta.color, 0.35), color: meta.color }}
                                  title={tx.category}
                                >
                                  <meta.icon className="w-4 h-4" aria-hidden="true" />
                                  <span
                                    className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center border border-[#14121E] ${
                                      isIncome ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
                                    }`}
                                    aria-hidden="true"
                                  >
                                    {isIncome ? <ArrowDownLeft className="w-2.5 h-2.5" /> : <ArrowUpRight className="w-2.5 h-2.5" />}
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-white text-sm truncate group-hover:text-purple-200 transition-colors">{tx.title}</span>
                                    {ant && (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1 shrink-0">
                                        <Flame className="w-3 h-3" />
                                        <span>Hormiga</span>
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-zinc-400 text-[11px] truncate mt-0.5 font-mono">
                                    {tx.date} · <span className="font-sans">{tx.category}</span>
                                  </p>
                                  {tx.notes && tx.notes !== tx.title && (
                                    <p className="text-zinc-500 text-[11px] truncate mt-0.5">{tx.notes}</p>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-white/5">
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-950/40 border border-purple-500/30 text-[11px] font-semibold shrink-0">
                                  <accStyle.Icon className="w-3.5 h-3.5 shrink-0" style={{ color: accStyle.color }} aria-hidden="true" />
                                  <span className="truncate max-w-[120px] sm:max-w-[170px] text-white">{acc ? acc.name : 'Cuenta Principal'}</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onEditTransaction && onEditTransaction(tx);
                                    }}
                                    className="p-2 rounded-lg bg-purple-500/15 hover:bg-purple-500/30 text-purple-300 hover:text-white border border-purple-500/30 hover:border-purple-400 transition-all cursor-pointer active:scale-95"
                                    aria-label={`Editar ${tx.title}`}
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (window.confirm(`¿Eliminar movimiento "${tx.title}"?`)) onDeleteTransaction && onDeleteTransaction(tx.id);
                                    }}
                                    className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 hover:text-rose-200 border border-rose-500/30 hover:border-rose-400 transition-all cursor-pointer active:scale-95"
                                    aria-label={`Eliminar ${tx.title}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="text-right min-w-[85px] shrink-0">
                                  <span className={`text-sm sm:text-base font-black font-mono tracking-tight ${isIncome ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {isIncome ? '+' : '-'}
                                    {formatTxAmount(tx)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
