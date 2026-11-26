// Anonymous · sondas de API de Wallet Flow (matriz de acceso + seguridad + validación + consistencia de saldos).
// Uso: node docs/qa/anonymous-2026-11-26/scripts/probe.mjs [http://localhost:5191]
// SOLO contra la base local aislada (wallet_flow_dev.db). Todo dato lleva el prefijo ZZ-QA- / zzqa.
// Nunca imprime PINs ni cookies completas.
import crypto from 'node:crypto';

const BASE = process.argv[2] || 'http://localhost:5191';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error('Rechazado: esta sonda solo corre contra localhost.');
  process.exit(2);
}

const stamp = Date.now().toString(36).slice(-5);
const results = [];
const check = (id, name, ok, detail = '') => {
  results.push({ id, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  → ' + detail : ''}`);
};

class Client {
  constructor() {
    this.cookies = new Map();
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  async call(method, path, body, { raw, headers = {} } = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookies.size ? { cookie: this.header() } : {}),
        ...headers,
      },
      body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    for (const line of res.headers.getSetCookie?.() || []) {
      const [pair] = line.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1).trim();
      if (value === '' || /Max-Age=0/i.test(line)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* no JSON */
    }
    return { status: res.status, data, text, headers: res.headers, setCookie: res.headers.getSetCookie?.() || [] };
  }
}

const PIN = '4821'; // PIN de prueba, solo para esta base local
const mk = async (label) => {
  const c = new Client();
  const username = `zzqa${label}${stamp}`;
  const r = await c.call('POST', '/api/auth/register', { username, pin: PIN });
  return { c, username, id: r.data?.user?.id, isAdmin: r.data?.user?.isAdmin, status: r.status };
};

// ---------------------------------------------------------------- A. sin sesión
const anon = new Client();
const protectedRoutes = [
  ['GET', '/api/state'], ['GET', '/api/accounts'], ['POST', '/api/accounts'], ['PUT', '/api/accounts/x'],
  ['DELETE', '/api/accounts/x'], ['PUT', '/api/accounts/reorder'], ['GET', '/api/transactions'],
  ['POST', '/api/transactions'], ['PUT', '/api/transactions/x'], ['DELETE', '/api/transactions/x'],
  ['POST', '/api/transfers'], ['GET', '/api/subscriptions'], ['POST', '/api/subscriptions'],
  ['GET', '/api/debts'], ['POST', '/api/debts'], ['POST', '/api/import'], ['POST', '/api/clear'],
  ['POST', '/api/reset-demo'], ['GET', '/api/database/info'], ['POST', '/api/database/backup'],
  ['GET', '/api/database/snapshot/latest'], ['POST', '/api/database/restore'], ['GET', '/api/prisma'],
  ['POST', '/api/prisma'], ['GET', '/api/auth/me'], ['POST', '/api/auth/change-pin'], ['PUT', '/api/users/me'],
];
{
  const bad = [];
  for (const [m, p] of protectedRoutes) {
    const r = await anon.call(m, p, m === 'GET' || m === 'DELETE' ? undefined : {});
    if (r.status !== 401) bad.push(`${m} ${p}=${r.status}`);
  }
  check('A1', `anónimo: ${protectedRoutes.length} rutas protegidas devuelven 401`, bad.length === 0, bad.join(', '));
}

// ---------------------------------------------------------------- B. usuarios
// El primer usuario de una base vacía es admin: se registra uno "raíz" para que A y B no lo sean.
const root = await mk('r');
const A = await mk('a');
const B = await mk('b');
check('B1', 'registro crea usuarios (201)', [root, A, B].every((u) => u.status === 201), [root, A, B].map((u) => u.status).join(','));
check('B2', 'A y B no son admin', A.isAdmin === false && B.isAdmin === false, `A=${A.isAdmin} B=${B.isAdmin}`);

const dup = await new Client().call('POST', '/api/auth/register', { username: A.username.toUpperCase(), pin: PIN });
check('B3', 'usuario duplicado (otra caja) → 409', dup.status === 409, String(dup.status));

for (const [name, body] of [
  ['PIN de 3 dígitos', { username: `zzqa-x${stamp}`, pin: '123' }],
  ['usuario con espacios', { username: 'zz qa', pin: PIN }],
  ['usuario con <script>', { username: '<script>alert(1)</script>', pin: PIN }],
]) {
  const r = await new Client().call('POST', '/api/auth/register', body);
  check('B4', `registro rechaza: ${name}`, r.status === 400, String(r.status));
}

// cookies
{
  const r = await new Client().call('POST', '/api/auth/login', { username: A.username, pin: PIN });
  const session = r.setCookie.find((c) => c.startsWith('wf_session='));
  check('B5', 'cookie de sesión HttpOnly + SameSite', /HttpOnly/i.test(session || '') && /SameSite=(Lax|Strict)/i.test(session || ''), (session || '').replace(/wf_session=[^;]+/, 'wf_session=****'));
  check('B6', 'cookie de sesión sin Secure en http local (esperado; en https debe llevarlo)', !/Secure/i.test(session || ''));
  const https = await new Client().call('POST', '/api/auth/login', { username: A.username, pin: PIN }, { headers: { 'x-forwarded-proto': 'https' } });
  const s2 = https.setCookie.find((c) => c.startsWith('wf_session=')) || '';
  check('B7', 'cookie de sesión lleva Secure detrás de https', /Secure/i.test(s2));
  check('B8', 'la respuesta de login no expone pinHash ni contadores', !/pinHash|failedAttempts|lockedUntil|sessionVersion/.test(r.text));
}

// ---------------------------------------------------------------- C. datos de A
const accA = (await A.c.call('POST', '/api/accounts', { name: 'ZZ-QA-Caja A', type: 'cash', currency: 'USD', balance: 1000 })).data;
const accA2 = (await A.c.call('POST', '/api/accounts', { name: 'ZZ-QA-Banco COP', type: 'bank', currency: 'COP', balance: 4000000 })).data;
const txA = (await A.c.call('POST', '/api/transactions', { title: 'ZZ-QA-Compra', amount: 100, originalAmount: 100, currency: 'USD', type: 'expense', category: 'Otros', accountId: accA.id, date: '2026-11-20' })).data;
const subA = (await A.c.call('POST', '/api/subscriptions', { name: 'ZZ-QA-Sub', amount: 10, accountId: accA.id })).data;
const debtA = (await A.c.call('POST', '/api/debts', { title: 'ZZ-QA-Deuda', counterparty: 'Banco', totalAmount: 500, currency: 'USD' })).data;
check('C1', 'A crea cuenta, movimiento, suscripción y deuda', Boolean(accA?.id && txA?.id && subA?.id && debtA?.id), `${accA?.id ? 'acc ' : ''}${txA?.id ? 'tx ' : ''}${subA?.id ? 'sub ' : ''}${debtA?.id ? 'debt' : ''}`);

const balanceOf = async (client, id) => (await client.call('GET', '/api/accounts')).data.find((a) => a.id === id)?.balance;
check('C2', 'saldo de A bajó 100 tras el gasto', (await balanceOf(A.c, accA.id)) === 900, String(await balanceOf(A.c, accA.id)));

// ---------------------------------------------------------------- D. IDOR: B contra recursos de A
{
  const bad = [];
  const tryB = async (m, p, body) => {
    const r = await B.c.call(m, p, body);
    return r;
  };
  let r = await tryB('PUT', `/api/accounts/${accA.id}`, { name: 'HACKED', balance: 1 });
  if (r.status !== 404) bad.push(`PUT account=${r.status}`);
  r = await tryB('DELETE', `/api/accounts/${accA.id}`);
  const stillThere = (await A.c.call('GET', '/api/accounts')).data.some((a) => a.id === accA.id);
  if (!stillThere) bad.push('DELETE account borró la de A');
  r = await tryB('PUT', `/api/transactions/${txA.id}`, { title: 'HACKED', amount: 1, accountId: accA.id });
  if (r.status === 200) bad.push('PUT tx de A ok');
  r = await tryB('DELETE', `/api/transactions/${txA.id}`);
  const txStill = (await A.c.call('GET', '/api/transactions')).data.some((t) => t.id === txA.id);
  if (!txStill) bad.push('DELETE tx borró la de A');
  r = await tryB('POST', '/api/transactions', { title: 'ZZ-QA-ajeno', amount: 5, accountId: accA.id });
  if (r.status === 201) bad.push('B creó movimiento en cuenta de A');
  r = await tryB('POST', '/api/transfers', { fromAccountId: accA.id, toAccountId: accA2.id, amount: 5 });
  if (r.status === 201) bad.push('B transfirió entre cuentas de A');
  const bState = (await B.c.call('GET', '/api/state')).data;
  const leaked = JSON.stringify(bState).includes('ZZ-QA-');
  if (leaked) bad.push('GET /state de B contiene datos de A');
  check('D1', 'IDOR: B no puede leer/editar/borrar/usar recursos de A', bad.length === 0, bad.join('; '));

  // ids de entidades de A en suscripciones y deudas
  const subPut = await B.c.call('PUT', `/api/subscriptions/${subA.id}`, { name: 'HACKED' });
  const debtPut = await B.c.call('PUT', `/api/debts/${debtA.id}`, { title: 'HACKED' });
  const debtPay = await B.c.call('POST', `/api/debts/${debtA.id}/payment`, { payment: { amount: 10 } });
  const debtDel = await B.c.call('DELETE', `/api/debts/${debtA.id}`);
  const subDel = await B.c.call('DELETE', `/api/subscriptions/${subA.id}`);
  const aDebts = (await A.c.call('GET', '/api/debts')).data;
  const aSubs = (await A.c.call('GET', '/api/subscriptions')).data;
  const intact = aDebts.some((d) => d.id === debtA.id && d.title === 'ZZ-QA-Deuda' && !(d.payments || []).length) && aSubs.some((s) => s.id === subA.id && s.name === 'ZZ-QA-Sub');
  check('D2', 'IDOR: suscripciones y deudas de A intactas tras ataque de B', intact, `sub=${subPut.status}/${subDel.status} debt=${debtPut.status}/${debtPay.status}/${debtDel.status}`);

  // robo de id vía creación con el mismo id
  const steal = await B.c.call('POST', '/api/accounts', { id: accA.id, name: 'ZZ-QA-robo', balance: 9999 });
  const aAcc = (await A.c.call('GET', '/api/accounts')).data.find((a) => a.id === accA.id);
  check('D3', 'B no puede pisar la cuenta de A creándola con su mismo id', steal.status === 409 && aAcc?.name === 'ZZ-QA-Caja A', `status=${steal.status}`);
  const stealTx = await B.c.call('POST', '/api/transactions', { id: txA.id, title: 'x', amount: 1, accountId: 'nope' });
  check('D4', 'B no puede usar el id de un movimiento de A', stealTx.status !== 200 && stealTx.status !== 201, String(stealTx.status));
}

// ---------------------------------------------------------------- E. asignación masiva / escalada
{
  const r = await B.c.call('PUT', '/api/users/me', { isAdmin: true, role: 'Admin', displayName: 'ZZ-QA-B', id: A.id, userId: A.id, pinHash: 'x', sessionVersion: 99 });
  const me = (await B.c.call('GET', '/api/auth/me')).data?.user;
  check('E1', 'mass assignment: B no se vuelve admin ni cambia de id', me?.isAdmin === false && me?.id === B.id, `PUT=${r.status} isAdmin=${me?.isAdmin}`);
  const acc = (await B.c.call('POST', '/api/accounts', { name: 'ZZ-QA-B1', userId: A.id, balance: 1 })).data;
  const inA = (await A.c.call('GET', '/api/accounts')).data.some((a) => a.id === acc?.id);
  check('E2', 'mass assignment: userId del cuerpo se ignora al crear cuenta', !inA);
  for (const route of ['/api/database/backup', '/api/database/restore']) {
    const x = await B.c.call('POST', route, {});
    check('E3', `no-admin recibe 403 en ${route}`, x.status === 403, String(x.status));
  }
  const snap = await B.c.call('GET', '/api/database/snapshot/latest');
  check('E4', 'no-admin recibe 403 en snapshot/latest', snap.status === 403, String(snap.status));
  const info = await B.c.call('GET', '/api/database/info');
  check('E5', 'database/info no revela el host de la base a usuarios normales', !('clientUrl' in (info.data || {})), JSON.stringify(info.data).slice(0, 140));
}

// ---------------------------------------------------------------- F. sesión
{
  // token manipulado
  const tok = A.c.cookies.get('wf_session');
  const [payload, sig] = tok.split('.');
  const forged = JSON.parse(Buffer.from(payload, 'base64url').toString());
  forged.uid = B.id;
  const fp = Buffer.from(JSON.stringify(forged)).toString('base64url');
  const t1 = new Client(); t1.cookies.set('wf_session', `${fp}.${sig}`);
  const t2 = new Client(); t2.cookies.set('wf_session', `${payload}.`);
  const t3 = new Client(); t3.cookies.set('wf_session', 'none');
  const exp = { ...JSON.parse(Buffer.from(payload, 'base64url').toString()), exp: 1 };
  const t4 = new Client(); t4.cookies.set('wf_session', `${Buffer.from(JSON.stringify(exp)).toString('base64url')}.${sig}`);
  const codes = [];
  for (const t of [t1, t2, t3, t4]) codes.push((await t.call('GET', '/api/state')).status);
  check('F1', 'tokens manipulados/expirados/vacíos → 401', codes.every((c) => c === 401), codes.join(','));

  // cabecera userId falsa
  const spoof = await A.c.call('GET', '/api/state', undefined, { headers: { 'x-user-id': B.id } });
  check('F2', 'cabecera x-user-id ignorada', JSON.stringify(spoof.data).includes('ZZ-QA-Caja A'));

  // reutilización tras logout
  const saved = new Client();
  const l = await saved.call('POST', '/api/auth/login', { username: A.username, pin: PIN });
  const stolenCookie = saved.cookies.get('wf_session');
  await saved.call('POST', '/api/auth/logout', {});
  const replay = new Client(); replay.cookies.set('wf_session', stolenCookie);
  const rr = await replay.call('GET', '/api/auth/me');
  check('F3', 'cookie copiada antes del logout deja de valer tras cerrar sesión', rr.status === 401, `status=${rr.status} (login=${l.status})`);

  // cambio de PIN invalida otras sesiones
  const d1 = new Client(); await d1.call('POST', '/api/auth/login', { username: B.username, pin: PIN });
  const d2 = new Client(); await d2.call('POST', '/api/auth/login', { username: B.username, pin: PIN });
  const cp = await d1.call('POST', '/api/auth/change-pin', { currentPin: PIN, newPin: '7364' });
  const other = await d2.call('GET', '/api/auth/me');
  const same = await d1.call('GET', '/api/auth/me');
  check('F4', 'cambiar PIN cierra las demás sesiones y mantiene la actual', cp.status === 200 && other.status === 401 && same.status === 200, `cp=${cp.status} otra=${other.status} actual=${same.status}`);
  const wrong = await d1.call('POST', '/api/auth/change-pin', { currentPin: '0000', newPin: '1111' });
  check('F5', 'cambiar PIN con PIN actual incorrecto → 400', wrong.status === 400, String(wrong.status));
}

// ---------------------------------------------------------------- G. fuerza bruta y enumeración
{
  const V = await mk('v');
  const time = async (u, p) => {
    const t = performance.now();
    const r = await new Client().call('POST', '/api/auth/login', { username: u, pin: p });
    return { r, ms: performance.now() - t };
  };
  const ghost = await time(`zzqa-ghost${stamp}`, '1111');
  const real = await time(V.username, '1111');
  check('G1', 'mismo mensaje para usuario inexistente y PIN incorrecto (sin contar aviso de intentos)', ghost.r.data?.error?.startsWith('Usuario o PIN incorrectos.') && real.r.data?.error?.startsWith('Usuario o PIN incorrectos.'), `${ghost.r.data?.error} | ${real.r.data?.error}`);
  check('G2', 'tiempos comparables fantasma vs real (±150 ms)', Math.abs(ghost.ms - real.ms) < 150, `${ghost.ms.toFixed(0)} ms vs ${real.ms.toFixed(0)} ms`);
  let last;
  for (let i = 0; i < 5; i++) last = await new Client().call('POST', '/api/auth/login', { username: V.username, pin: '000' + i });
  const good = await new Client().call('POST', '/api/auth/login', { username: V.username, pin: PIN });
  check('G3', 'tras 5 fallos la cuenta se bloquea (429) incluso con el PIN correcto', good.status === 429 && !!good.headers.get('retry-after'), `5º=${last.status} correcto=${good.status} retry-after=${good.headers.get('retry-after')}`);
  // intentos en paralelo no superan el límite
  const W = await mk('w');
  const par = await Promise.all(Array.from({ length: 8 }, (_, i) => new Client().call('POST', '/api/auth/login', { username: W.username, pin: String(1000 + i) })));
  const reached = par.filter((r) => r.status === 401).length;
  check('G4', 'ráfaga paralela de 8 PIN: como máximo 5 se evalúan', reached <= 5, `evaluados=${reached}`);
}

// ---------------------------------------------------------------- H. CSRF / inyección / errores
{
  const csrf = await A.c.call('POST', '/api/accounts', '{"name":"ZZ-QA-csrf"}', { raw: true, headers: { 'Content-Type': 'text/plain' } });
  const created = (await A.c.call('GET', '/api/accounts')).data.some((a) => a.name === 'ZZ-QA-csrf');
  check('H1', 'POST text/plain (CSRF simple) se rechaza con 415 y no crea datos', csrf.status === 415 && !created, `status=${csrf.status}`);
  const bad = await A.c.call('POST', '/api/accounts', '{not json', { raw: true, headers: { 'Content-Type': 'application/json' } });
  check('H2', 'JSON inválido → 400 sin stack trace', bad.status === 400 && !/at .*\.js|node_modules/.test(bad.text), bad.text.slice(0, 80));
  const nf = await A.c.call('GET', '/api/no-existe');
  check('H3', 'ruta inexistente → 404 JSON limpio', nf.status === 404 && !/at .*\.js/.test(nf.text));
  const sqli = await new Client().call('POST', '/api/auth/login', { username: "' OR 1=1 --", pin: '1234' });
  check('H4', 'inyección SQL en login → 401', sqli.status === 401, String(sqli.status));
  const sqliId = await A.c.call('DELETE', "/api/transactions/x' OR '1'='1");
  const txCount = (await A.c.call('GET', '/api/transactions')).data.length;
  check('H5', 'inyección SQL en :id no borra nada', sqliId.status < 500 && txCount >= 1, `status=${sqliId.status} tx=${txCount}`);
  const big = await A.c.call('POST', '/api/import', { transactions: [{ title: 'x'.repeat(20) }], pad: 'y'.repeat(16 * 1024 * 1024) });
  check('H6', 'cuerpo de 16 MB → 413', big.status === 413, String(big.status));
}

// ---------------------------------------------------------------- I. validación de negocio
{
  const post = (b) => A.c.call('POST', '/api/transactions', { title: 'ZZ-QA-v', currency: 'USD', type: 'expense', category: 'Otros', accountId: accA.id, ...b });
  const cases = [
    ['monto 0', { amount: 0, originalAmount: 0 }, 400],
    ['monto negativo', { amount: -5, originalAmount: -5 }, 400],
    ['monto texto', { amount: 'abc', originalAmount: 'abc' }, 400],
    ['monto NaN/null', { amount: null, originalAmount: null }, 400],
    ['sin cuenta', { amount: 5, accountId: '' }, 400],
    ['cuenta inexistente', { amount: 5, accountId: 'acc-fantasma' }, 400],
  ];
  for (const [name, b, expected] of cases) {
    const r = await post(b);
    check('I1', `movimiento: ${name} → ${expected}`, r.status === expected, String(r.status));
  }
  const before = await balanceOf(A.c, accA.id);
  const huge = await post({ amount: 1e300, originalAmount: 1e300 });
  const after = await balanceOf(A.c, accA.id);
  check('I2', 'monto absurdo (1e300) no corrompe el saldo con Infinity/NaN', Number.isFinite(after) && (huge.status >= 400 || Math.abs(after) < 1e15), `status=${huge.status} saldo=${after} antes=${before}`);
  const badDate = await post({ amount: 1, originalAmount: 1, date: '2026-99-99' });
  check('I3', 'fecha imposible (2026-99-99) se rechaza', badDate.status === 400, `status=${badDate.status}`);
  const xss = await post({ amount: 1, originalAmount: 1, title: '<img src=x onerror=alert(1)>ZZ-QA' });
  check('I4', 'título con HTML se guarda como texto (se escapa al renderizar)', xss.status === 201 && xss.data.title.includes('<img'));

  // idempotencia y doble envío
  const id = 'tx-zzqa-' + stamp;
  const b0 = await balanceOf(A.c, accA2.id);
  const first = await post({ id, amount: 10, originalAmount: 10, accountId: accA2.id });
  const second = await post({ id, amount: 10, originalAmount: 10, accountId: accA2.id });
  const b1 = await balanceOf(A.c, accA2.id);
  check('I5', 'doble envío con el mismo id no duplica el cargo', first.status === 201 && second.status === 200 && b0 - b1 === 10 * 3200, `saldo ${b0} → ${b1}`);

  // editar y borrar revierten saldo
  const bA = await balanceOf(A.c, accA.id);
  const t = (await post({ amount: 40, originalAmount: 40 })).data;
  const edit = await A.c.call('PUT', `/api/transactions/${t.id}`, { ...t, amount: 25, originalAmount: 25 });
  const bE = await balanceOf(A.c, accA.id);
  await A.c.call('DELETE', `/api/transactions/${t.id}`);
  const bD = await balanceOf(A.c, accA.id);
  check('I6', 'editar (40→25) y borrar revierten el saldo exactamente', edit.status === 200 && bA - bE === 25 && bD === bA, `${bA} → ${bE} → ${bD}`);

  // transferencias
  const same = await A.c.call('POST', '/api/transfers', { fromAccountId: accA.id, toAccountId: accA.id, amount: 5 });
  const neg = await A.c.call('POST', '/api/transfers', { fromAccountId: accA.id, toAccountId: accA2.id, amount: -5 });
  const s0 = [await balanceOf(A.c, accA.id), await balanceOf(A.c, accA2.id)];
  const ok = await A.c.call('POST', '/api/transfers', { fromAccountId: accA.id, toAccountId: accA2.id, amount: 20, currency: 'USD' });
  const s1 = [await balanceOf(A.c, accA.id), await balanceOf(A.c, accA2.id)];
  check('I7', 'transferencia: misma cuenta y monto negativo → 400', same.status === 400 && neg.status === 400, `${same.status}/${neg.status}`);
  check('I8', 'transferencia USD→COP mueve 20 USD y 64.000 COP (tasa 3200)', ok.status === 201 && s0[0] - s1[0] === 20 && s1[1] - s0[1] === 64000, `${s0.join('/')} → ${s1.join('/')}`);

  // cuenta con movimientos no se borra
  const accX = (await A.c.call('POST', '/api/accounts', { name: 'ZZ-QA-borrar', balance: 50 })).data;
  await post({ amount: 5, originalAmount: 5, accountId: accX.id });
  const del = await A.c.call('DELETE', `/api/accounts/${accX.id}`);
  const orphans = (await A.c.call('GET', '/api/transactions')).data.filter((t) => t.accountId === accX.id).length;
  console.log(`INFO  I9  borrar cuenta con movimientos → ${del.status}; movimientos huérfanos: ${orphans} (decisión de producto: bloquear con 409, borrar en cascada o permitir)`);

  // suscripción / deuda
  const subNeg = await A.c.call('POST', '/api/subscriptions', { name: 'ZZ-QA-neg', amount: -10, accountId: accA.id, billingDay: 99 });
  check('I10', 'suscripción: monto negativo y día 99 se normalizan (≥0, 1–31)', subNeg.status === 201 && subNeg.data.amount >= 0 && subNeg.data.billingDay >= 1 && subNeg.data.billingDay <= 31, JSON.stringify({ a: subNeg.data?.amount, d: subNeg.data?.billingDay }));
  const pay = await A.c.call('POST', `/api/debts/${debtA.id}/payment`, { payment: { amount: 100, accountId: accA.id } });
  const debtNow = (await A.c.call('GET', '/api/debts')).data.find((d) => d.id === debtA.id);
  check('I11', 'abono a deuda se refleja (paidAmount=100)', pay.status < 300 && debtNow?.paidAmount === 100, `status=${pay.status} paid=${debtNow?.paidAmount}`);
  const over = await A.c.call('POST', `/api/debts/${debtA.id}/payment`, { payment: { amount: 100000, accountId: accA.id } });
  const debtOver = (await A.c.call('GET', '/api/debts')).data.find((d) => d.id === debtA.id);
  check('I12', 'abono mayor a la deuda restante se rechaza o se acota (paid ≤ total)', debtOver?.paidAmount <= debtOver?.totalAmount, `status=${over.status} paid=${debtOver?.paidAmount}/${debtOver?.totalAmount}`);
}

// ---------------------------------------------------------------- J. importación
{
  const C = await mk('c');
  const imp = await C.c.call('POST', '/api/import', {
    mode: 'merge',
    accounts: [{ id: accA.id, name: 'ZZ-QA-import-robo', balance: 5 }],
    transactions: [{ id: txA.id, title: 'ZZ-QA-import-tx', amount: 5, accountId: accA.id }],
  });
  const aAcc = (await A.c.call('GET', '/api/accounts')).data.find((a) => a.id === accA.id);
  const aTx = (await A.c.call('GET', '/api/transactions')).data.find((t) => t.id === txA.id);
  check('J1', 'importar con ids de otro usuario no lo sobrescribe', imp.status === 200 && aAcc?.name === 'ZZ-QA-Caja A' && aTx?.title === 'ZZ-QA-Compra', `status=${imp.status}`);
  const cState = (await C.c.call('GET', '/api/state')).data;
  check('J2', 'la importación de C queda en C con ids nuevos', cState.accounts.length === 1 && cState.accounts[0].id !== accA.id);
  const clr = await C.c.call('POST', '/api/clear', {});
  const aStill = (await A.c.call('GET', '/api/accounts')).data.length;
  check('J3', 'clear de C no toca datos de A', clr.status === 200 && aStill >= 2, `cuentas A=${aStill}`);
  const mal = await C.c.call('POST', '/api/import', { accounts: 'no-array' });
  check('J4', 'importar con tipos incorrectos → 400', mal.status === 400, String(mal.status));
}

// ---------------------------------------------------------------- K. configuración de perfil
{
  const rate = await A.c.call('PUT', '/api/users/me', { exchangeRate: -5 });
  const rate0 = await A.c.call('PUT', '/api/users/me', { exchangeRate: 0 });
  const cur = await A.c.call('PUT', '/api/users/me', { currency: 'EUR' });
  check('K1', 'tasa de cambio negativa/cero → 400; divisa EUR se normaliza', rate.status === 400 && rate0.status === 400 && cur.data?.user?.currency === 'USD', `${rate.status}/${rate0.status}/${cur.data?.user?.currency}`);
  const pr = await A.c.call('POST', '/api/prisma', { alloc: 'no', income: 'abc' });
  check('K2', 'prisma: alloc no objeto → 400', pr.status === 400, String(pr.status));
}

// ---------------------------------------------------------------- L. cabeceras del sitio
{
  const html = await new Client().call('GET', '/');
  const h = (n) => html.headers.get(n);
  check('L1', 'X-Content-Type-Options en la API', (await anon.call('GET', '/api/state')).headers.get('x-content-type-options') === 'nosniff');
  check('L2', 'Cache-Control: no-store en la API', /no-store/.test((await anon.call('GET', '/api/state')).headers.get('cache-control') || ''));
  check('L3', 'sin X-Powered-By', !h('x-powered-by'));
}

// ---------------------------------------------------------------- resumen
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} comprobaciones OK`);
if (failed.length) {
  console.log('FALLAN:');
  for (const f of failed) console.log(`  ${f.id} ${f.name} → ${f.detail}`);
}
process.exit(failed.length ? 1 : 0);
