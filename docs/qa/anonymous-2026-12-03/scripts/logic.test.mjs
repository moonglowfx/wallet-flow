// Regresión de la lógica nueva de v3.2.0 (autocategoría, memoria de conceptos, meses).
// Uso: node docs/qa/anonymous-2026-12-03/scripts/logic.test.mjs   (sin dependencias)
import assert from 'node:assert/strict';
import { buildTitleMemory, searchTitles, suggestCategory, titleKey, normalizeText } from '../../../../src/data/autoCategorize.js';
import { shiftMonth, formatMonthName } from '../../../../src/components/monthly/monthUtils.js';

let pass = 0;
const t = (name, fn) => {
  try {
    fn();
    pass++;
  } catch (err) {
    console.error('✗', name, '\n ', err.message);
    process.exitCode = 1;
  }
};

const tx = (o) => ({ type: 'expense', category: 'Otros', date: '2026-11-01', amount: 10, accountId: 'a1', ...o });
const history = [
  tx({ id: '1', title: 'Rappi almuerzo', category: 'Alimentación', date: '2026-11-02' }),
  tx({ id: '2', title: 'Rappi cena', category: 'Alimentación', date: '2026-11-05' }),
  tx({ id: '3', title: 'Uber 23', category: 'Viajes & Ocio', date: '2026-11-06' }),
  tx({ id: '4', title: 'uber', category: 'Viajes & Ocio', date: '2026-11-07', amount: 7, originalAmount: 25000, currency: 'COP', accountId: 'a2' }),
  tx({ id: 'tx-trf-out-x', title: 'Transferencia a Ahorros', category: 'Transferencias & Cambio' }),
  tx({ id: 'auto-sub-1', title: 'Netflix (Gasto Fijo)', category: 'Suscripciones', isRecurringAuto: true }),
  tx({ id: '5', title: 'Pago cliente Arcus', type: 'income', category: 'Salario / Clientes' }),
  tx({ id: '6', title: '12345', category: 'Otros' }),
  tx({ id: '7', title: null, category: 'Otros' }),
];
const memory = buildTitleMemory(history);

t('normaliza tildes, mayúsculas y signos', () => assert.equal(normalizeText('  Café  ÉXITO!! '), 'cafe exito'));
t('la clave ignora números sueltos', () => assert.equal(titleKey('Uber 23'), titleKey('uber')));
t('memoria agrupa variantes y guarda el último monto y moneda', () => {
  const uber = memory.find((e) => e.key === 'uber');
  assert.equal(uber.count, 2);
  assert.equal(uber.lastAmount, 25000);
  assert.equal(uber.currency, 'COP');
  assert.equal(uber.accountId, 'a2');
});
t('memoria excluye transferencias, cargos automáticos, títulos vacíos y solo números', () => {
  const keys = memory.map((e) => e.key);
  assert.ok(!keys.some((k) => k.includes('transferencia')));
  assert.ok(!keys.some((k) => k.includes('netflix')));
  assert.ok(!keys.includes(''));
});
t('el historial gana a la palabra clave (Uber → Viajes, no Transporte)', () =>
  assert.equal(suggestCategory('Uber aeropuerto', 'expense', memory).category, 'Viajes & Ocio'));
t('palabra aprendida del historial (rappi)', () => {
  const s = suggestCategory('RAPPI desayuno', 'expense', memory);
  assert.equal(s.category, 'Alimentación');
  assert.equal(s.source, 'history');
});
t('palabra clave cuando no hay historial', () => {
  assert.equal(suggestCategory('Gasolina Terpel', 'expense', []).category, 'Transporte');
  assert.equal(suggestCategory('ARRIENDO diciembre', 'expense', []).category, 'Hogar & Alojamiento');
  assert.equal(suggestCategory('Croquetas para el perro', 'expense', []).category, 'Mascotas');
});
t('las palabras cortas no hacen falsos positivos dentro de otras', () => {
  // «pan» no debe activar Alimentación en «Panamá», ni «bar» en «barco»
  assert.equal(suggestCategory('Viaje a Panamá', 'expense', [])?.category, 'Viajes & Ocio');
  assert.equal(suggestCategory('barco', 'expense', []), null);
});
t('ingresos y gastos no se mezclan', () => {
  assert.equal(suggestCategory('Pago cliente Arcus', 'income', memory).category, 'Salario / Clientes');
  assert.notEqual(suggestCategory('Pago cliente Arcus', 'expense', memory)?.category, 'Salario / Clientes');
});
t('entradas vacías, emoji y texto enorme no rompen', () => {
  assert.equal(suggestCategory('', 'expense', memory), null);
  assert.equal(suggestCategory('   ', 'expense', memory), null);
  assert.doesNotThrow(() => suggestCategory('🍕🍕 pizza', 'expense', memory));
  assert.equal(suggestCategory('🍕🍕 pizza', 'expense', memory).category, 'Alimentación');
  assert.doesNotThrow(() => suggestCategory('x'.repeat(20000), 'expense', memory));
  assert.doesNotThrow(() => buildTitleMemory([null, undefined, 5, 'x', {}]));
});
t('búsqueda: prefijo primero y sin cruzar tipos', () => {
  const r = searchTitles('ra', 'expense', memory);
  assert.ok(r.length >= 2 && r.every((e) => e.type === 'expense' && e.key.startsWith('rappi')));
  assert.equal(searchTitles('pago', 'expense', memory).length, 0);
  assert.equal(searchTitles('pago', 'income', memory).length, 1);
});
t('la última categoría corregida pesa por frecuencia (mayoría)', () => {
  const m = buildTitleMemory([
    tx({ title: 'Mercado', category: 'Otros', date: '2026-10-01' }),
    tx({ title: 'Mercado', category: 'Alimentación', date: '2026-10-02' }),
    tx({ title: 'mercado', category: 'Alimentación', date: '2026-10-03' }),
  ]);
  assert.equal(suggestCategory('Mercado', 'expense', m).category, 'Alimentación');
});
t('shiftMonth cruza años en ambos sentidos', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-03', -14), '2025-01');
});
t('formatMonthName', () => assert.equal(formatMonthName('2026-12'), 'Diciembre 2026'));

console.log(`${pass} pruebas OK${process.exitCode ? ' · HAY FALLOS' : ''}`);
