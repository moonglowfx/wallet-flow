import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  X,
  Calendar,
  Building2,
  Tag,
  AlertCircle,
  Trash2,
  ArrowRight,
  Sparkles,
  History,
  Wand2,
} from 'lucide-react';
import {
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  formatNativeCurrency,
  DEFAULT_USD_COP_RATE,
  todayLocalISO,
} from '../data/finance.js';
import { getCategoryMeta, withAlpha } from '../data/categories.js';
import { buildTitleMemory, searchTitles, suggestCategory, titleKey } from '../data/autoCategorize.js';

const MAX_SUGGESTIONS = 5;
const MAX_FREQUENT = 8;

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
  const chipRowRef = useRef(null);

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

  // La categoría elegida (a mano o automática) se desliza a la vista dentro de la fila de chips
  useEffect(() => {
    if (!isOpen || !chipRowRef.current) return;
    const chip = chipRowRef.current.querySelector('[data-selected="true"]');
    chip?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [category, isOpen, type]);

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
        className="fixed inset-0 z-[99999] flex flex-col justify-end sm:justify-center items-center p-0 sm:p-4 bg-black/85 backdrop-blur-md overflow-hidden animate-fadeIn"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg h-[92dvh] sm:h-auto sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#14121E] sm:bg-[#14121E]/95 backdrop-blur-2xl border-t sm:border border-purple-500/35 shadow-[0_25px_60px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.2)] relative overflow-hidden"
        >
          {/* Glow orb */}
          <div className="pointer-events-none absolute -top-20 -right-20 w-52 h-52 rounded-full bg-purple-600/25 blur-3xl" />

          {/* Header with Dynamic Island & Notch Safe Area */}
          <div className="pt-[max(1.25rem,calc(env(safe-area-inset-top,0px)+0.75rem))] pb-3.5 sm:py-5 px-4 sm:px-6 border-b border-white/10 flex items-center justify-between shrink-0 relative z-10 bg-gradient-to-r from-purple-900/30 to-indigo-900/30">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                  type === 'income'
                    ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                    : type === 'transfer'
                    ? 'bg-purple-500/20 border-purple-500/30 text-purple-300'
                    : 'bg-rose-500/20 border-rose-500/30 text-rose-300'
                }`}
              >
                {type === 'income' ? (
                  <TrendingUp className="w-5 h-5" />
                ) : type === 'transfer' ? (
                  <ArrowRightLeft className="w-5 h-5" />
                ) : (
                  <TrendingDown className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 id="tx-modal-title" className="text-base font-bold text-white tracking-tight">
                  {editingTransaction
                    ? 'Editar Movimiento'
                    : type === 'transfer'
                    ? 'Transferencia entre Cuentas'
                    : 'Registrar Movimiento'}
                </h3>
                <p className="text-xs text-zinc-400">
                  {editingTransaction
                    ? 'Actualiza importe, concepto, cuenta, fecha o categoría'
                    : type === 'transfer'
                    ? 'Mueve saldo entre tus cuentas con conversión automática'
                    : 'Escribe el concepto: la categoría se elige sola'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300 relative z-10">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {accounts.length === 0 ? (
            <div className="py-8 text-center space-y-3 relative z-10">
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
            <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden text-xs relative z-10">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar overscroll-contain">
                {/* Segmented Type Toggle (Gasto / Ingreso / Transferencia) */}
                {!editingTransaction && (
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/50 border border-white/10">
                    {[
                      { id: 'expense', label: 'Gasto', Icon: TrendingDown, on: 'bg-rose-500/30 text-rose-200 border border-rose-500/40 shadow-sm' },
                      { id: 'income', label: 'Ingreso', Icon: TrendingUp, on: 'bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 shadow-sm' },
                      { id: 'transfer', label: 'Transferir', Icon: ArrowRightLeft, on: 'bg-purple-600/40 text-purple-200 border border-purple-400/50 shadow-liquid-purple' },
                    ].map(({ id, label, Icon, on }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleTypeChange(id)}
                        aria-pressed={type === id}
                        className={`min-h-[40px] rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          type === id ? on : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="truncate">{label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Concepto con memoria de nombres (solo ingreso / gasto) */}
                {type !== 'transfer' && (
                  <div>
                    <label htmlFor="tx-title" className="block text-zinc-300 font-semibold mb-1.5">
                      Concepto / Descripción *
                    </label>
                    <div className="relative">
                      <input
                        id="tx-title"
                        ref={titleRef}
                        type="text"
                        required
                        autoFocus={!editingTransaction}
                        autoComplete="off"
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
                        className="liquid-input text-base sm:text-sm min-h-[48px] font-semibold"
                      />
                    </div>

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
                                className={`w-full min-h-[48px] px-3 py-2 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                                  highlight === index ? 'bg-purple-600/25' : 'hover:bg-white/[0.05]'
                                }`}
                              >
                                <span
                                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border"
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

                    {/* Frecuentes: los conceptos que más repites, a un toque */}
                    {showFrequent && (
                      <div className="mt-2.5">
                        <p className="text-[11px] text-zinc-400 font-semibold mb-1.5 flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-purple-300" aria-hidden="true" />
                          <span>Tus {type === 'income' ? 'ingresos' : 'gastos'} frecuentes</span>
                        </p>
                        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                          {frequent.map((entry, index) => {
                            const meta = getCategoryMeta(entry.category);
                            const Icon = meta.icon;
                            return (
                              <button
                                key={`${entry.type}-${entry.key}`}
                                type="button"
                                onClick={() => applySuggestion(entry)}
                                style={{ animationDelay: `${index * 35}ms` }}
                                className="shrink-0 min-h-[40px] pl-2 pr-3 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-purple-400/40 flex items-center gap-2 transition-all cursor-pointer active:scale-95 animate-fade-in"
                              >
                                <span
                                  className="w-6 h-6 rounded-lg flex items-center justify-center"
                                  style={{ background: withAlpha(meta.color, 0.18), color: meta.color }}
                                >
                                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                                </span>
                                <span className="text-xs font-semibold text-white whitespace-nowrap max-w-[150px] truncate">
                                  {entry.title}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Monto */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="tx-amount" className="text-zinc-300 font-semibold">
                      {type === 'transfer' ? 'Monto a Transferir *' : 'Monto *'}
                    </label>
                    <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg border border-white/10" role="group" aria-label="Moneda">
                      {['USD', 'COP'].map((cur) => (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => setInputCurrency(cur)}
                          aria-pressed={inputCurrency === cur}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                            inputCurrency === cur ? 'bg-purple-600 text-white shadow-sm' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {cur} $
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-purple-400">
                      {inputCurrency === 'COP' ? 'COP $' : '$'}
                    </span>
                    <input
                      id="tx-amount"
                      ref={amountRef}
                      type="tel"
                      inputMode="decimal"
                      required
                      autoFocus={type === 'transfer' && !editingTransaction}
                      placeholder={inputCurrency === 'COP' ? '50000' : '25.00'}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                      className={`w-full bg-black/60 backdrop-blur-md border border-white/15 focus:border-purple-500/70 focus:ring-2 focus:ring-purple-500/20 rounded-2xl ${
                        inputCurrency === 'COP' ? 'pl-16' : 'pl-9'
                      } pr-4 py-3 text-xl font-black text-white placeholder-zinc-600 outline-none transition-all font-mono`}
                    />
                  </div>
                </div>

                {/* Cuentas */}
                {type === 'transfer' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div>
                        <label className="block text-zinc-300 font-medium mb-1 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-purple-400" />
                          <span>Cuenta de Origen (Sale) *</span>
                        </label>
                        <select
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
                          className="liquid-input text-xs bg-[#161324]"
                        >
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {accountLabel(acc)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-zinc-300 font-medium mb-1 flex items-center gap-1.5">
                          <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Cuenta Destino (Entra) *</span>
                        </label>
                        <select
                          value={toAccountId}
                          onChange={(e) => setToAccountId(e.target.value)}
                          required
                          className="liquid-input text-xs bg-[#161324]"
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
                          <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-500/30 flex items-center justify-between text-[11px] text-purple-200">
                            <span>Conversión multi-divisa ({fromCur} ➔ {toCur}):</span>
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
                    <div>
                      <label htmlFor="tx-account" className="block text-zinc-300 font-medium mb-1 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-purple-400" />
                        <span>Cuenta Vinculada *</span>
                      </label>
                      <select
                        id="tx-account"
                        value={accountId}
                        onChange={(e) => {
                          const newAccId = e.target.value;
                          setAccountId(newAccId);
                          if (!editingTransaction) {
                            const selAcc = accounts.find((a) => a.id === newAccId);
                            if (selAcc?.currency) setInputCurrency(selAcc.currency);
                          }
                        }}
                        required
                        className="liquid-input text-xs bg-[#161324] min-h-[44px]"
                      >
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {accountLabel(acc)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Categoría en chips con color e icono; la automática lleva su motivo */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-zinc-300 font-medium flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
                          <span>Categoría *</span>
                        </span>
                        {autoInfo && !categoryTouched && (
                          <span
                            key={`${category}-${autoInfo.reason}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/35 text-[10px] font-bold text-purple-200 animate-fade-in max-w-[60%]"
                            title={autoInfo.reason}
                          >
                            {autoInfo.source === 'history' ? (
                              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <Wand2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">Auto · {autoInfo.reason}</span>
                          </span>
                        )}
                      </div>
                      <div
                        ref={chipRowRef}
                        role="radiogroup"
                        aria-label="Categoría"
                        className="grid grid-rows-2 grid-flow-col auto-cols-max gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1"
                      >
                        {currentCategories.map((cat) => {
                          const meta = getCategoryMeta(cat);
                          const Icon = meta.icon;
                          const selected = cat === category;
                          return (
                            <button
                              key={cat}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              data-selected={selected}
                              onClick={() => pickCategory(cat)}
                              className={`min-h-[40px] pl-1.5 pr-3 rounded-xl border flex items-center gap-2 text-left transition-all duration-200 cursor-pointer active:scale-95 ${
                                selected ? 'text-white scale-[1.02]' : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                              }`}
                              style={
                                selected
                                  ? {
                                      background: withAlpha(meta.color, 0.2),
                                      borderColor: withAlpha(meta.color, 0.7),
                                      boxShadow: `0 0 18px ${withAlpha(meta.color, 0.3)}`,
                                    }
                                  : undefined
                              }
                            >
                              <span
                                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                                style={{ background: withAlpha(meta.color, selected ? 0.35 : 0.14), color: meta.color }}
                              >
                                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                              </span>
                              <span className="text-xs font-semibold whitespace-nowrap">{cat}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {/* Date & Ant Expense Checkbox */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label htmlFor="tx-date" className="block text-zinc-300 font-medium mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-purple-400" />
                      <span>Fecha *</span>
                    </label>
                    <input
                      id="tx-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="liquid-input text-base sm:text-xs min-h-[46px]"
                    />
                  </div>

                  {type === 'expense' && (
                    <div className="pt-1 sm:pt-5 flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="antCheck"
                        checked={isAntExpense}
                        onChange={(e) => setIsAntExpense(e.target.checked)}
                        className="rounded border-purple-500 text-purple-600 focus:ring-purple-500 cursor-pointer w-4 h-4"
                      />
                      <label htmlFor="antCheck" className="text-zinc-200 cursor-pointer font-medium">
                        Marcar como Gasto Hormiga 🐜
                      </label>
                    </div>
                  )}
                </div>

                {/* Optional notes */}
                <div>
                  <label htmlFor="tx-notes" className="block text-zinc-400 font-medium mb-1">
                    Notas adicionales (opcional)
                  </label>
                  <input
                    id="tx-notes"
                    type="text"
                    placeholder="Detalles sobre el ticket, referencia o comprobante"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="liquid-input text-base sm:text-xs min-h-[46px]"
                  />
                </div>
              </div>

              {/* Actions Footer - Always Sticky & 100% Touchable on Mobile */}
              <div className="p-3.5 sm:p-5 border-t border-white/10 shrink-0 bg-[#0F0D18]/95 backdrop-blur-xl relative z-10 pb-[max(1rem,env(safe-area-inset-bottom,0px))] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                {editingTransaction && onDeleteTransaction ? (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="liquid-pill py-2.5 px-3.5 text-rose-300 hover:text-white hover:bg-rose-500/20 border-rose-500/35 flex items-center justify-center gap-1.5 cursor-pointer font-semibold min-h-[44px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                ) : (
                  <div className="hidden sm:block" />
                )}

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="liquid-pill py-2.5 px-4 text-zinc-400 hover:text-white cursor-pointer font-semibold text-center flex items-center justify-center min-h-[44px]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="liquid-button-primary py-2.5 px-6 font-bold cursor-pointer text-center flex items-center justify-center min-h-[44px] shadow-neon-purple active:scale-95"
                  >
                    {type === 'transfer' && !editingTransaction ? 'Transferir' : 'Guardar'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>,
      document.body
    )
  );
};
