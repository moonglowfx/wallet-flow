import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  X,
  Calendar,
  Building2,
  AlertCircle,
  Trash2,
  ArrowRight,
  History,
  CreditCard,
  Banknote,
  Check,
} from 'lucide-react';
import {
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  formatNativeCurrency,
  formatAccountBalance,
  DEFAULT_USD_COP_RATE,
  todayLocalISO,
} from '../data/finance.js';
import { getCategoryMeta, withAlpha } from '../data/categories.js';
import { buildTitleMemory, searchTitles, suggestCategory, titleKey } from '../data/autoCategorize.js';
import { CategoryPicker } from './CategoryPicker.jsx';

const ACCOUNT_STYLE = {
  credit: { Icon: CreditCard, color: '#FB7185' },
  cash: { Icon: Banknote, color: '#34D399' },
  bank: { Icon: Building2, color: '#A78BFA' },
};
const accountStyle = (acc) => ACCOUNT_STYLE[acc?.type] || ACCOUNT_STYLE.bank;

/** Fecha civil local desplazada `days` días respecto de hoy (YYYY-MM-DD). */
const shiftedLocalISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const MAX_SUGGESTIONS = 5;
const MAX_FREQUENT = 6;

const formatAmountInput = (value, currency) =>
  currency === 'COP' ? String(Math.round(value)) : String(Math.round(value * 100) / 100);

export const TransactionModal = ({
  isOpen,
  onClose,
  accounts = [],
  transactions = [],
  currency = 'USD',
  exchangeRate = DEFAULT_USD_COP_RATE,
  onSaveTransaction,
  onSaveTransfer,
  onDeleteTransaction,
  editingTransaction = null,
  initialType = null,
}) => {
  const [type, setType] = useState('expense'); // 'income', 'expense', or 'transfer'
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [inputCurrency, setInputCurrency] = useState(currency || 'USD');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id || accounts[0]?.id || '');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [date, setDate] = useState(todayLocalISO());
  const [notes, setNotes] = useState('');
  const [isAntExpense, setIsAntExpense] = useState(false);
  const [error, setError] = useState('');

  // Autocategoría: deja de actuar en cuanto el usuario elige una categoría a mano
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [autoInfo, setAutoInfo] = useState(null); // { source, reason } de la última categoría automática
  const [titleFocused, setTitleFocused] = useState(false);
  const [highlight, setHighlight] = useState(-1);

  const amountRef = useRef(null);
  const titleRef = useRef(null);

  // Los datos que llegan por sincronización NO deben reiniciar un formulario a medio escribir:
  // el reinicio depende solo de abrir el modal; cuentas y moneda se leen desde refs.
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;
  const currencyRef = useRef(currency);
  currencyRef.current = currency;
  const accountIdRef = useRef(accountId);
  accountIdRef.current = accountId;

  const memory = useMemo(() => (isOpen ? buildTitleMemory(transactions) : []), [isOpen, transactions]);

  useEffect(() => {
    if (!isOpen) return;
    const accs = accountsRef.current;
    if (editingTransaction) {
      setType(editingTransaction.type || 'expense');
      setTitle(editingTransaction.title || '');
      const txCur = editingTransaction.currency || 'USD';
      setInputCurrency(txCur);
      const origAmt = Number.isFinite(Number(editingTransaction.originalAmount))
        ? Number(editingTransaction.originalAmount)
        : Number(editingTransaction.amount) || 0;
      setAmount(formatAmountInput(origAmt, txCur));
      setAccountId(editingTransaction.accountId || accs[0]?.id || '');
      setCategory(
        editingTransaction.category ||
          (editingTransaction.type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0])
      );
      setDate(editingTransaction.date || todayLocalISO());
      setNotes(editingTransaction.notes || '');
      setIsAntExpense(Boolean(editingTransaction.isAntExpense));
      setCategoryTouched(true); // al editar se respeta la categoría guardada
    } else {
      const defaultType = initialType === 'transfer' ? 'transfer' : 'expense';
      setType(defaultType);
      setTitle('');
      setAmount('');
      const targetAcc = accs.find((a) => a.id === accountIdRef.current) || accs[0];
      if (targetAcc) {
        setAccountId(targetAcc.id);
        setInputCurrency(targetAcc.currency || currencyRef.current || 'USD');
        const otherAcc = accs.find((a) => a.id !== targetAcc.id) || accs[0];
        setToAccountId(otherAcc?.id || '');
      } else {
        setInputCurrency(currencyRef.current || 'USD');
      }
      setCategory(defaultType === 'transfer' ? 'Transferencias & Cambio' : EXPENSE_CATEGORIES[0]);
      setDate(todayLocalISO());
      setNotes('');
      setIsAntExpense(false);
      setCategoryTouched(false);
    }
    setAutoInfo(null);
    setHighlight(-1);
    setError('');
  }, [isOpen, editingTransaction, initialType]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Prevent background scroll when modal is open
  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const baseCategories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  // Una categoría aprendida del historial que no está en la lista base también se puede elegir
  const currentCategories = useMemo(
    () => (category && !baseCategories.includes(category) && type !== 'transfer' ? [category, ...baseCategories] : baseCategories),
    [baseCategories, category, type]
  );

  const memoryType = type === 'income' ? 'income' : 'expense';
  const suggestions = useMemo(() => {
    if (type === 'transfer' || !title.trim()) return [];
    const key = titleKey(title);
    return searchTitles(title, memoryType, memory, MAX_SUGGESTIONS + 1)
      .filter((entry) => entry.key !== key || entry.title !== title.trim())
      .slice(0, MAX_SUGGESTIONS);
  }, [title, memoryType, memory, type]);
  const frequent = useMemo(
    () => (type === 'transfer' ? [] : memory.filter((e) => e.type === memoryType).slice(0, MAX_FREQUENT)),
    [memory, memoryType, type]
  );
  // Categorías que más usas en este tipo de movimiento: ocupan las casillas visibles del selector
  const rankedCategories = useMemo(() => {
    const totals = new Map();
    for (const entry of memory) {
      if (entry.type !== memoryType || !entry.category) continue;
      totals.set(entry.category, (totals.get(entry.category) || 0) + entry.count);
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([cat]) => cat);
  }, [memory, memoryType]);

  if (!isOpen) return null;

  const showSuggestions = titleFocused && suggestions.length > 0;
  const showFrequent = !editingTransaction && !title.trim() && frequent.length > 0;

  const handleTypeChange = (newType) => {
    setType(newType);
    setCategoryTouched(false);
    setAutoInfo(null);
    if (newType === 'transfer') {
      setIsAntExpense(false);
      setCategory('Transferencias & Cambio');
      if (!toAccountId || toAccountId === accountId) {
        const otherAcc = accounts.find((a) => a.id !== accountId) || accounts[0];
        if (otherAcc) setToAccountId(otherAcc.id);
      }
      return;
    }
    if (newType === 'income') setIsAntExpense(false);
    const auto = suggestCategory(title, newType, memory);
    setCategory(auto?.category || (newType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]));
    setAutoInfo(auto);
  };

  const handleTitleChange = (value) => {
    setTitle(value);
    setHighlight(-1);
    if (categoryTouched || type === 'transfer') return;
    const auto = suggestCategory(value, type, memory);
    if (auto) {
      setCategory(auto.category);
      setAutoInfo(auto);
    } else if (autoInfo) {
      setCategory(type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
      setAutoInfo(null);
    }
  };

  /** Rellena el movimiento con lo que recuerda de ese concepto y deja el monto listo para confirmar o cambiar. */
  const applySuggestion = (entry) => {
    setTitle(entry.title);
    setHighlight(-1);
    setTitleFocused(false);
    if (!categoryTouched || !editingTransaction) {
      setCategory(entry.category);
      setAutoInfo({ source: 'history', reason: `Igual que «${entry.title}»` });
      setCategoryTouched(false);
    }
    if (!editingTransaction) {
      const acc = accounts.find((a) => a.id === entry.accountId);
      if (acc) setAccountId(acc.id);
      const cur = entry.currency || acc?.currency || inputCurrency;
      setInputCurrency(cur);
      if (!amount && entry.lastAmount > 0) setAmount(formatAmountInput(entry.lastAmount, cur));
      if (type === 'expense') setIsAntExpense(Boolean(entry.isAntExpense));
    }
    requestAnimationFrame(() => {
      amountRef.current?.focus();
      amountRef.current?.select();
    });
  };

  const handleTitleKeyDown = (e) => {
    if (!showSuggestions) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => Math.min(suggestions.length - 1, h + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(-1, h - 1));
    } else if (e.key === 'Enter' && highlight >= 0) {
      e.preventDefault();
      applySuggestion(suggestions[highlight]);
    }
  };

  const pickCategory = (cat) => {
    setCategory(cat);
    setCategoryTouched(true);
    setAutoInfo(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setError('Por favor ingresa un monto válido mayor a 0');
      return;
    }

    if (!accountId) {
      setError('Es obligatorio vincular el movimiento a una de las cuentas');
      return;
    }

    if (type === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        setError('Debes seleccionar una cuenta de destino diferente a la de origen');
        return;
      }
      onSaveTransfer?.({
        fromAccountId: accountId,
        toAccountId,
        amount: numericAmount,
        currency: inputCurrency,
        date,
        notes: notes.trim(),
      });
      setTitle('');
      setAmount('');
      setNotes('');
      onClose();
      return;
    }

    if (!title.trim()) {
      setError('Ingresa una descripción o concepto para el movimiento');
      return;
    }

    // Convert to USD base if entered in COP
    const amountInUSD =
      inputCurrency === 'COP'
        ? Math.round((numericAmount / exchangeRate) * 100) / 100
        : Math.round(numericAmount * 100) / 100;

    onSaveTransaction({
      ...(editingTransaction ? { id: editingTransaction.id } : {}),
      title: title.trim(),
      amount: amountInUSD,
      originalAmount: numericAmount,
      currency: inputCurrency,
      type,
      category,
      accountId,
      date,
      notes: notes.trim(),
      isAntExpense: type === 'expense' ? isAntExpense : false,
    });

    setTitle('');
    setAmount('');
    setNotes('');
    setIsAntExpense(false);
    onClose();
  };

  const handleDelete = () => {
    if (!editingTransaction || !onDeleteTransaction) return;
    if (window.confirm(`¿Eliminar el movimiento "${editingTransaction.title}"?`)) {
      onDeleteTransaction(editingTransaction.id);
      onClose();
    }
  };

  const accountLabel = (acc) =>
    `${acc.name} (${acc.currency === 'COP' ? 'COP' : 'USD'} ${Number(acc.balance || 0).toLocaleString('es-CO')})`;

  const today = todayLocalISO();
  const yesterday = shiftedLocalISO(-1);
  const tone =
    type === 'income'
      ? { chip: 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300', Icon: TrendingUp }
      : type === 'transfer'
      ? { chip: 'bg-purple-500/20 border-purple-500/30 text-purple-300', Icon: ArrowRightLeft }
      : { chip: 'bg-rose-500/20 border-rose-500/30 text-rose-300', Icon: TrendingDown };
  const ToneIcon = tone.Icon;
  const submitLabel = editingTransaction
    ? 'Guardar cambios'
    : type === 'transfer'
    ? 'Transferir'
    : type === 'income'
    ? 'Guardar ingreso'
    : 'Guardar gasto';

  return (
    typeof document !== 'undefined' &&
    createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-[99999] flex flex-col justify-end sm:justify-center items-stretch sm:items-center pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4 bg-black/80 backdrop-blur-sm overflow-hidden overscroll-none animate-fadeIn"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="tx-sheet w-full min-w-0 sm:max-w-lg max-h-full sm:max-h-[88dvh] flex flex-col rounded-t-[28px] sm:rounded-3xl bg-[#14121E] border-t sm:border border-purple-500/30 shadow-[0_-12px_60px_rgba(0,0,0,0.7),inset_0_1px_0_0_rgba(255,255,255,0.14)] relative overflow-hidden"
        >
          {/* Glow orb */}
          <div className="pointer-events-none absolute -top-24 -right-20 w-56 h-56 rounded-full bg-purple-600/20 blur-3xl" aria-hidden="true" />

          {/* Cabecera: asa de hoja en móvil, título que nunca empuja el botón de cerrar */}
          <div className="relative z-10 shrink-0 border-b border-white/10 bg-gradient-to-r from-purple-900/25 to-indigo-900/25">
            <div className="sm:hidden mx-auto mt-2 h-1.5 w-10 rounded-full bg-white/20" aria-hidden="true" />
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 pt-2.5 sm:pt-5 pb-3 sm:pb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${tone.chip}`}>
                  <ToneIcon className="w-[18px] h-[18px]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 id="tx-modal-title" className="text-base font-bold text-white tracking-tight truncate">
                    {editingTransaction
                      ? 'Editar movimiento'
                      : type === 'transfer'
                      ? 'Transferencia entre cuentas'
                      : 'Registrar movimiento'}
                  </h3>
                  <p className="text-[11.5px] text-zinc-400 truncate">
                    {editingTransaction
                      ? 'Cambia lo que necesites y guarda'
                      : type === 'transfer'
                      ? 'Mueve saldo con conversión automática'
                      : 'Escribe el concepto: la categoría se elige sola'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="w-11 h-11 -mr-1.5 shrink-0 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mx-4 sm:mx-6 mt-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300 relative z-10 shrink-0"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="min-w-0">{error}</span>
            </div>
          )}

          {accounts.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-3 relative z-10">
              <Building2 className="w-8 h-8 text-purple-400 mx-auto" />
              <p className="text-sm font-bold text-white">No tienes cuentas disponibles</p>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                Todo movimiento financiero debe vincularse obligatoriamente a una cuenta (Efectivo, Banco o Tarjeta). Por favor crea una cuenta primero.
              </p>
              <button type="button" onClick={onClose} className="liquid-button-primary px-5 py-2 text-xs font-semibold cursor-pointer">
                Cerrar y Crear Cuenta
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden text-xs relative z-10">
              <div className="tx-scroll flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-5 sm:p-6 space-y-5 custom-scrollbar overscroll-contain">
                {/* Gasto / Ingreso / Transferir */}
                {!editingTransaction && (
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/50 border border-white/10" role="group" aria-label="Tipo de movimiento">
                    {[
                      { id: 'expense', label: 'Gasto', Icon: TrendingDown, on: 'bg-rose-500/25 text-rose-100 border-rose-500/45' },
                      { id: 'income', label: 'Ingreso', Icon: TrendingUp, on: 'bg-emerald-500/25 text-emerald-100 border-emerald-500/45' },
                      { id: 'transfer', label: 'Transferir', Icon: ArrowRightLeft, on: 'bg-purple-600/35 text-purple-100 border-purple-400/50' },
                    ].map(({ id, label, Icon, on }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleTypeChange(id)}
                        aria-pressed={type === id}
                        className={`min-w-0 min-h-[42px] rounded-xl border text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          type === id ? on : 'border-transparent text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Concepto con memoria de nombres (solo ingreso / gasto) */}
                {type !== 'transfer' && (
                  <div className="min-w-0">
                    <label htmlFor="tx-title" className="block text-zinc-300 font-semibold mb-1.5">
                      Concepto
                    </label>
                    <input
                      id="tx-title"
                      ref={titleRef}
                      type="text"
                      required
                      autoFocus={!editingTransaction}
                      autoComplete="off"
                      autoCapitalize="sentences"
                      enterKeyHint="done"
                      role="combobox"
                      aria-expanded={showSuggestions}
                      aria-controls="tx-title-suggestions"
                      aria-autocomplete="list"
                      placeholder="ej. Rappi, Uber, Arriendo, Pago cliente"
                      value={title}
                      onChange={(e) => handleTitleChange(e.target.value)}
                      onFocus={() => setTitleFocused(true)}
                      onBlur={() => setTimeout(() => setTitleFocused(false), 150)}
                      onKeyDown={handleTitleKeyDown}
                      className="liquid-input text-base sm:text-sm min-h-[50px] font-semibold"
                    />

                    {/* Coincidencias con conceptos ya registrados: un toque rellena categoría, cuenta y monto */}
                    {showSuggestions && (
                      <ul
                        id="tx-title-suggestions"
                        role="listbox"
                        className="mt-1.5 rounded-2xl border border-purple-500/30 bg-[#0F0D18] overflow-hidden divide-y divide-white/5 animate-fade-in"
                      >
                        {suggestions.map((entry, index) => {
                          const meta = getCategoryMeta(entry.category);
                          const Icon = meta.icon;
                          return (
                            <li key={`${entry.type}-${entry.key}`} role="option" aria-selected={highlight === index}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => applySuggestion(entry)}
                                className={`w-full min-h-[52px] px-3 py-2 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                                  highlight === index ? 'bg-purple-600/25' : 'hover:bg-white/[0.05]'
                                }`}
                              >
                                <span
                                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                                  style={{ background: withAlpha(meta.color, 0.16), borderColor: withAlpha(meta.color, 0.4), color: meta.color }}
                                >
                                  <Icon className="w-4 h-4" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-bold text-white truncate">{entry.title}</span>
                                  <span className="block text-[11px] text-zinc-400 truncate">
                                    {entry.category} · {entry.count === 1 ? '1 vez' : `${entry.count} veces`}
                                  </span>
                                </span>
                                <span className="text-[11px] font-mono font-bold text-zinc-300 shrink-0">
                                  {formatNativeCurrency(entry.lastAmount, entry.currency, false)}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Frecuentes: se envuelven en filas (nunca desplazan la hoja hacia los lados) */}
                    {showFrequent && (
                      <div className="mt-3">
                        <p className="text-[11px] text-zinc-400 font-semibold mb-2 flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-purple-300" aria-hidden="true" />
                          <span>Tus {type === 'income' ? 'ingresos' : 'gastos'} frecuentes</span>
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {frequent.map((entry, index) => {
                            const meta = getCategoryMeta(entry.category);
                            const Icon = meta.icon;
                            return (
                              <button
                                key={`${entry.type}-${entry.key}`}
                                type="button"
                                onClick={() => applySuggestion(entry)}
                                style={{ animationDelay: `${index * 35}ms` }}
                                className="max-w-full min-w-0 min-h-[40px] pl-1.5 pr-3 rounded-full border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-purple-400/40 flex items-center gap-2 transition-all cursor-pointer active:scale-95 animate-fade-in"
                              >
                                <span
                                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                                  style={{ background: withAlpha(meta.color, 0.18), color: meta.color }}
                                >
                                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                                </span>
                                <span className="text-xs font-semibold text-white truncate">{entry.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Monto: protagonista */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="tx-amount" className="text-zinc-300 font-semibold">
                      {type === 'transfer' ? 'Monto a transferir' : 'Monto'}
                    </label>
                    <div className="flex items-center gap-0.5 bg-white/5 p-0.5 rounded-xl border border-white/10" role="group" aria-label="Moneda">
                      {['USD', 'COP'].map((cur) => (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => setInputCurrency(cur)}
                          aria-pressed={inputCurrency === cur}
                          className={`min-h-[34px] px-3 rounded-lg text-[11.5px] font-bold transition-all cursor-pointer ${
                            inputCurrency === cur ? 'bg-purple-600 text-white shadow-sm' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {cur}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <span
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-black text-purple-300/90 pointer-events-none"
                      aria-hidden="true"
                    >
                      {inputCurrency === 'COP' ? 'COP' : '$'}
                    </span>
                    <input
                      id="tx-amount"
                      ref={amountRef}
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      required
                      autoFocus={type === 'transfer' && !editingTransaction}
                      placeholder={inputCurrency === 'COP' ? '50000' : '0.00'}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))}
                      className={`input-hero w-full min-w-0 h-16 bg-black/55 border border-white/15 focus:border-purple-400/75 focus:ring-2 focus:ring-purple-500/25 rounded-2xl ${
                        inputCurrency === 'COP' ? 'pl-[4.25rem]' : 'pl-10'
                      } pr-4 text-[28px] font-black text-white placeholder-zinc-600 outline-none transition-all font-mono tracking-tight`}
                    />
                  </div>
                </div>

                {/* Cuentas */}
                {type === 'transfer' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div className="min-w-0">
                        <label htmlFor="tx-from" className="block text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
                          <span>Sale de</span>
                        </label>
                        <select
                          id="tx-from"
                          value={accountId}
                          onChange={(e) => {
                            const newOriginId = e.target.value;
                            setAccountId(newOriginId);
                            const originAcc = accounts.find((a) => a.id === newOriginId);
                            if (originAcc?.currency) setInputCurrency(originAcc.currency);
                            if (toAccountId === newOriginId) {
                              const nextDest = accounts.find((a) => a.id !== newOriginId);
                              if (nextDest) setToAccountId(nextDest.id);
                            }
                          }}
                          required
                          className="liquid-input text-xs bg-[#161324] min-w-0"
                        >
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {accountLabel(acc)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="min-w-0">
                        <label htmlFor="tx-to" className="block text-zinc-300 font-semibold mb-1.5 flex items-center gap-1.5">
                          <ArrowRight className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                          <span>Entra a</span>
                        </label>
                        <select
                          id="tx-to"
                          value={toAccountId}
                          onChange={(e) => setToAccountId(e.target.value)}
                          required
                          className="liquid-input text-xs bg-[#161324] min-w-0"
                        >
                          {accounts
                            .filter((a) => a.id !== accountId)
                            .map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {accountLabel(acc)}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    {/* Conversion Preview if currencies differ */}
                    {(() => {
                      const fromAcc = accounts.find((a) => a.id === accountId);
                      const toAcc = accounts.find((a) => a.id === toAccountId);
                      const fromCur = (fromAcc?.currency || 'USD').toUpperCase();
                      const toCur = (toAcc?.currency || 'USD').toUpperCase();
                      const num = parseFloat(amount);

                      if (fromCur !== toCur && Number.isFinite(num) && num > 0) {
                        const estToAmount =
                          inputCurrency === 'USD' && toCur === 'COP'
                            ? Math.round(num * exchangeRate)
                            : inputCurrency === 'COP' && toCur === 'USD'
                            ? Math.round((num / exchangeRate) * 100) / 100
                            : num;

                        return (
                          <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-500/30 flex flex-wrap items-center justify-between gap-1 text-[11px] text-purple-200">
                            <span>Conversión {fromCur} → {toCur}</span>
                            <span className="font-bold font-mono text-emerald-300">
                              {toCur === 'COP'
                                ? `≈ $${estToAmount.toLocaleString('es-CO')} COP`
                                : `≈ $${estToAmount.toFixed(2)} USD`}
                            </span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                ) : (
                  <>
                    {/* Cuenta en tarjetas: nombre y saldo legibles, sin un desplegable de texto largo */}
                    <div className="min-w-0">
                      <span id="tx-account-label" className="block text-zinc-300 font-semibold mb-2">
                        Cuenta
                      </span>
                      <div
                        role="radiogroup"
                        aria-labelledby="tx-account-label"
                        className={`grid gap-2 ${accounts.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}
                      >
                        {accounts.map((acc) => {
                          const { Icon, color } = accountStyle(acc);
                          const selected = acc.id === accountId;
                          return (
                            <button
                              key={acc.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => {
                                setAccountId(acc.id);
                                if (!editingTransaction && acc.currency) setInputCurrency(acc.currency);
                              }}
                              className={`relative min-w-0 min-h-[58px] rounded-2xl border pl-2 pr-2.5 py-2 flex items-center gap-2.5 text-left transition-all duration-200 cursor-pointer active:scale-[0.97] ${
                                selected ? 'text-white' : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]'
                              }`}
                              style={
                                selected
                                  ? {
                                      background: `linear-gradient(160deg, ${withAlpha(color, 0.22)}, ${withAlpha(color, 0.06)})`,
                                      borderColor: withAlpha(color, 0.75),
                                      boxShadow: `0 8px 22px -10px ${withAlpha(color, 0.6)}`,
                                    }
                                  : undefined
                              }
                            >
                              <span
                                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                                style={{ background: withAlpha(color, selected ? 0.32 : 0.14), color: selected ? '#fff' : color }}
                              >
                                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={`block text-[13px] font-bold truncate ${selected ? 'text-white' : 'text-zinc-200'}`}>{acc.name}</span>
                                <span className="block text-[11px] font-mono text-zinc-400 truncate">
                                  {formatAccountBalance(acc.balance, acc.currency)}
                                </span>
                              </span>
                              {selected && (
                                <span
                                  className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center"
                                  style={{ background: color }}
                                  aria-hidden="true"
                                >
                                  <Check className="w-2.5 h-2.5 text-[#09080E]" strokeWidth={3.5} />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <CategoryPicker
                      key={type}
                      categories={currentCategories}
                      value={category}
                      onChange={pickCategory}
                      ranked={rankedCategories}
                      autoInfo={!categoryTouched ? autoInfo : null}
                    />
                  </>
                )}

                {/* Fecha con atajos */}
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="tx-date" className="text-zinc-300 font-semibold flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
                      <span>Fecha</span>
                    </label>
                    <div className="flex items-center gap-1" role="group" aria-label="Atajos de fecha">
                      {[
                        { label: 'Hoy', value: today },
                        { label: 'Ayer', value: yesterday },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setDate(opt.value)}
                          aria-pressed={date === opt.value}
                          className={`min-h-[32px] px-3 rounded-full border text-[11.5px] font-bold transition-all cursor-pointer ${
                            date === opt.value
                              ? 'bg-purple-600/35 border-purple-400/60 text-white'
                              : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    id="tx-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="liquid-input date-input text-base sm:text-sm min-h-[48px]"
                  />
                </div>

                {/* Gasto hormiga como interruptor táctil */}
                {type === 'expense' && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isAntExpense}
                    onClick={() => setIsAntExpense((v) => !v)}
                    className={`w-full min-h-[56px] rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isAntExpense ? 'border-amber-400/45 bg-amber-400/[0.08]' : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold text-white">Gasto hormiga 🐜</span>
                      <span className="block text-[11px] text-zinc-400">Pequeño y repetido: café, snacks, propinas</span>
                    </span>
                    <span
                      className={`relative w-12 h-7 rounded-full shrink-0 transition-colors duration-200 ${
                        isAntExpense ? 'bg-amber-400' : 'bg-white/15'
                      }`}
                      aria-hidden="true"
                    >
                      <span
                        className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                          isAntExpense ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                )}

                {/* Notas opcionales */}
                <div className="min-w-0">
                  <label htmlFor="tx-notes" className="block text-zinc-400 font-semibold mb-1.5">
                    Notas <span className="font-normal text-zinc-500">(opcional)</span>
                  </label>
                  <input
                    id="tx-notes"
                    type="text"
                    enterKeyHint="done"
                    placeholder="Referencia, ticket o comprobante"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="liquid-input text-base sm:text-sm min-h-[48px]"
                  />
                </div>
              </div>

              {/* Pie siempre a la vista: eliminar (icono en móvil), cancelar y guardar */}
              <div className="shrink-0 relative z-10 border-t border-white/10 bg-[#0F0D18]/95 px-4 sm:px-6 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:py-4 flex items-center gap-2.5">
                {editingTransaction && onDeleteTransaction && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    aria-label="Eliminar movimiento"
                    className="liquid-pill shrink-0 min-h-[48px] w-12 sm:w-auto sm:px-4 text-rose-300 hover:text-white hover:bg-rose-500/20 border-rose-500/35 flex items-center justify-center gap-1.5 cursor-pointer font-semibold"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Eliminar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="liquid-pill flex-1 sm:flex-none sm:ml-auto min-h-[48px] px-4 text-zinc-300 hover:text-white cursor-pointer font-semibold flex items-center justify-center"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="liquid-button-primary flex-[1.6] sm:flex-none min-h-[48px] px-6 text-[13.5px] font-bold cursor-pointer flex items-center justify-center shadow-neon-purple active:scale-95 truncate"
                >
                  {submitLabel}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>,
      document.body
    )
  );
};
