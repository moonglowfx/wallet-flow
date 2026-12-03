// Autocategoría y memoria de conceptos.
//
// 1. Memoria: cada concepto que el usuario ya escribió (agrupado sin mayúsculas, tildes ni números) recuerda su
//    categoría más usada, su último monto, su cuenta y su moneda. Se deriva de los movimientos guardados en el
//    servidor, así que funciona igual en todos los dispositivos sin tablas nuevas.
// 2. Aprendizaje: si una palabra suele ir con una categoría en tu historial («Rappi» → Alimentación), se usa.
// 3. Palabras clave: reglas para conceptos que todavía no están en tu historial («Uber» → Transporte).
//
// El historial siempre gana a las palabras clave: si el usuario corrige una categoría, la corrección manda.

/** Minúsculas, sin tildes ni signos; deja letras, números y espacios simples. */
export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' y ')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Clave de agrupación de un concepto: sin números sueltos («Uber 23» y «Uber» son el mismo concepto). */
export function titleKey(value) {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token && !/^\d+$/.test(token))
    .join(' ');
}

const tokensOf = (value) => titleKey(value).split(' ').filter((token) => token.length >= 3);

const RULES = {
  expense: {
    'Alimentación': [
      'mercado', 'supermercado', 'exito', 'carulla', 'd1', 'ara', 'olimpica', 'jumbo', 'makro', 'isimo', 'tienda',
      'panaderia', 'pan', 'almuerzo', 'desayuno', 'cena', 'comida', 'restaurante', 'corrientazo', 'hamburguesa',
      'pizza', 'pollo', 'arepa', 'empanada', 'cafe', 'tinto', 'starbucks', 'juan valdez', 'mcdonalds', 'mcdonald',
      'kfc', 'burger', 'subway', 'rappi', 'ifood', 'uber eats', 'didi food', 'domicilio', 'frutas', 'verduras',
      'carne', 'carniceria', 'walmart', 'costco', 'publix', 'whole foods', 'aldi', 'kroger', 'snack', 'mecato',
      'helado', 'postre', 'gaseosa', 'sushi', 'tacos', 'licoreria', 'fruver', 'drinks', 'lunch', 'dinner', 'food',
    ],
    'Transporte': [
      'uber', 'didi', 'cabify', 'indriver', 'indrive', 'taxi', 'bus', 'buseta', 'transmilenio', 'metro', 'sitp',
      'gasolina', 'tanqueo', 'combustible', 'terpel', 'primax', 'texaco', 'peaje', 'parqueadero', 'parking',
      'estacionamiento', 'lavado carro', 'soat', 'tecnomecanica', 'mecanico', 'taller', 'llanta', 'aceite', 'lyft',
      'pasaje', 'moto', 'carro', 'gas station', 'gasolinera',
    ],
    'Suscripciones': [
      'netflix', 'spotify', 'disney', 'hbo', 'prime video', 'amazon prime', 'youtube premium', 'youtube',
      'apple music', 'icloud', 'google one', 'deezer', 'crunchyroll', 'paramount', 'star plus', 'suscripcion',
      'membresia', 'mensualidad', 'apple tv', 'patreon', 'onlyfans',
    ],
    'Herramientas de Trabajo': [
      'chatgpt', 'openai', 'claude', 'anthropic', 'notion', 'canva', 'adobe', 'figma', 'github', 'vercel',
      'hosting', 'dominio', 'godaddy', 'hostinger', 'zoom', 'slack', 'capcut', 'microsoft', 'office', 'gemini',
      'midjourney', 'cursor', 'elevenlabs', 'envato', 'freepik', 'computador', 'laptop', 'impresora', 'papeleria',
      'metricool', 'apify', 'cloudinary', 'turso', 'google workspace',
    ],
    'Salud & Cuidado': [
      'farmacia', 'drogueria', 'medicamento', 'medicina', 'pastillas', 'medico', 'doctor', 'cita medica', 'consulta',
      'eps', 'odontologo', 'dentista', 'laboratorio', 'examen', 'hospital', 'clinica', 'optica', 'gafas', 'gym',
      'gimnasio', 'smartfit', 'bodytech', 'terapia', 'psicologo', 'vitaminas', 'proteina', 'seguro medico', 'cvs',
      'walgreens', 'creatina',
    ],
    'Estilo de Vida': [
      'barberia', 'barbero', 'peluqueria', 'corte de pelo', 'manicure', 'pedicure', 'unas', 'spa', 'perfume',
      'cosmeticos', 'maquillaje', 'skincare', 'tatuaje', 'cigarrillos', 'vape', 'masaje',
    ],
    'Entretenimiento & Gaming': [
      'cine', 'cinemark', 'cinecolombia', 'procinal', 'steam', 'playstation', 'psn', 'xbox', 'nintendo', 'videojuego',
      'juego', 'fortnite', 'roblox', 'concierto', 'boleta', 'boletas', 'tickets', 'teatro', 'bar', 'discoteca',
      'cerveza', 'trago', 'rumba', 'billar', 'bolos', 'gaming', 'twitch', 'karaoke',
    ],
    'Viajes & Ocio': [
      'vuelo', 'avion', 'tiquete', 'tiquetes', 'aerolinea', 'avianca', 'latam', 'wingo', 'jetblue', 'spirit',
      'american airlines', 'hotel', 'airbnb', 'booking', 'hostal', 'viaje', 'vacaciones', 'tour', 'playa', 'finca',
      'expedia', 'despegar', 'maleta', 'equipaje', 'pasaporte', 'visa',
    ],
    'Compras & Envíos': [
      'amazon', 'mercadolibre', 'mercado libre', 'temu', 'shein', 'aliexpress', 'ebay', 'falabella', 'alkosto',
      'ktronix', 'envio', 'servientrega', 'interrapidisimo', 'coordinadora', 'dhl', 'fedex', 'ups', 'compra',
      'pedido', 'ikea', 'homecenter', 'best buy', 'casillero', 'courier',
    ],
    'Ropa & Calzado': [
      'ropa', 'camisa', 'camiseta', 'pantalon', 'jean', 'jeans', 'zapatos', 'tenis', 'zapatillas', 'nike', 'adidas',
      'puma', 'zara', 'bershka', 'pull and bear', 'koaj', 'arturo calle', 'studio f', 'vestido', 'chaqueta',
      'medias', 'gorra', 'hoodie', 'buzo',
    ],
    'Hogar & Alojamiento': [
      'arriendo', 'alquiler', 'renta', 'rent', 'administracion', 'luz', 'energia', 'electricidad', 'epm', 'codensa',
      'enel', 'agua', 'acueducto', 'gas natural', 'vanti', 'internet', 'wifi', 'claro', 'movistar', 'tigo', 'etb',
      'wom', 'celular', 'recarga', 'mueble', 'muebles', 'aseo', 'limpieza', 'detergente', 'lavanderia', 'hipoteca',
      'predial', 'servicios publicos', 'gas',
    ],
    'Mascotas': [
      'veterinaria', 'veterinario', 'vet', 'perro', 'perrito', 'gato', 'gatito', 'mascota', 'concentrado', 'purina',
      'dog chow', 'pet', 'arena para gato', 'croquetas', 'peluqueria canina',
    ],
    'Regalos & Familia': [
      'regalo', 'regalos', 'cumpleanos', 'mama', 'papa', 'hermano', 'hermana', 'familia', 'hijo', 'hija', 'abuela',
      'abuelo', 'novia', 'novio', 'aniversario', 'flores', 'detalle', 'donacion', 'iglesia', 'diezmo', 'ofrenda',
    ],
    'Inversión & Educación': [
      'curso', 'udemy', 'platzi', 'coursera', 'domestika', 'libro', 'libros', 'universidad', 'matricula', 'colegio',
      'semestre', 'clase', 'clases', 'certificacion', 'ingles', 'idioma', 'duolingo', 'inversion', 'acciones', 'etf',
      'bitcoin', 'cripto', 'mentoria',
    ],
  },
  income: {
    'Salario / Clientes': [
      'salario', 'sueldo', 'nomina', 'pago cliente', 'cliente', 'factura', 'honorarios', 'freelance', 'proyecto',
      'consultoria', 'quincena', 'prima', 'bono', 'comision', 'venta', 'ventas', 'anticipo', 'pago de',
    ],
    'Trading & Inversiones': [
      'trading', 'binance', 'dividendo', 'dividendos', 'intereses', 'rendimientos', 'cripto', 'bitcoin', 'forex',
      'ganancia', 'cdt', 'staking',
    ],
    'Devoluciones / Reembolsos': ['devolucion', 'reembolso', 'reintegro', 'cashback', 'refund'],
    'Cobro de Deudas': ['prestamo', 'me pago', 'me pagaron', 'deuda', 'cobro'],
    'Otros Ingresos': ['regalo', 'premio', 'loteria', 'rifa'],
  },
};

// Cada regla se compila una vez: palabras sueltas se comparan por palabra; las cortas solo por palabra exacta.
const COMPILED = Object.fromEntries(
  Object.entries(RULES).map(([type, byCategory]) => [
    type,
    Object.entries(byCategory).flatMap(([category, keywords]) =>
      keywords.map((keyword) => ({ category, keyword: normalizeText(keyword), multi: keyword.includes(' ') }))
    ),
  ])
);

function keywordMatch(normalized, type) {
  if (!normalized) return null;
  const tokens = normalized.split(' ');
  const padded = ` ${normalized} `;
  let best = null;
  for (const rule of COMPILED[type] || []) {
    let hit = false;
    if (rule.multi) hit = padded.includes(` ${rule.keyword} `);
    else if (rule.keyword.length >= 5) hit = tokens.some((t) => t === rule.keyword || t.startsWith(rule.keyword));
    else hit = tokens.includes(rule.keyword);
    if (hit && (!best || rule.keyword.length > best.keyword.length)) best = rule;
  }
  return best ? { category: best.category, keyword: best.keyword } : null;
}

const isTransfer = (tx) =>
  /^tx-trf-/.test(tx?.id || '') || /^Transferencias/.test(tx?.category || '') || tx?.type === 'transfer';

function topEntry(counts) {
  let best = null;
  for (const [key, value] of Object.entries(counts)) if (!best || value > best[1]) best = [key, value];
  return best;
}

/**
 * Memoria de conceptos a partir de los movimientos. Devuelve una lista ordenada por relevancia
 * (frecuencia y recencia) con lo necesario para rellenar un movimiento nuevo de un toque.
 */
export function buildTitleMemory(transactions = []) {
  const byKey = new Map();
  for (const tx of transactions) {
    if (!tx || !tx.title || isTransfer(tx) || tx.isRecurringAuto) continue;
    const type = tx.type === 'income' ? 'income' : 'expense';
    const key = titleKey(tx.title);
    if (!key) continue;
    const mapKey = `${type}|${key}`;
    let entry = byKey.get(mapKey);
    if (!entry) {
      entry = { key, type, title: tx.title.trim(), count: 0, lastDate: '', categoryCounts: {} };
      byKey.set(mapKey, entry);
    }
    entry.count += 1;
    entry.categoryCounts[tx.category || 'Otros'] = (entry.categoryCounts[tx.category || 'Otros'] || 0) + 1;
    const date = tx.date || '';
    if (date >= entry.lastDate) {
      entry.lastDate = date;
      entry.title = tx.title.trim();
      entry.accountId = tx.accountId;
      entry.currency = tx.currency || 'USD';
      const original = Number(tx.originalAmount);
      entry.lastAmount = Number.isFinite(original) && original > 0 ? original : Number(tx.amount) || 0;
      entry.isAntExpense = Boolean(tx.isAntExpense);
    }
  }

  const newest = [...byKey.values()].reduce((max, e) => (e.lastDate > max ? e.lastDate : max), '');
  const newestMs = newest ? Date.parse(newest) : Date.now();
  return [...byKey.values()]
    .map((entry) => {
      const days = entry.lastDate ? Math.max(0, (newestMs - Date.parse(entry.lastDate)) / 86400000) : 365;
      const top = topEntry(entry.categoryCounts);
      return {
        ...entry,
        category: top ? top[0] : 'Otros',
        // Frecuencia con un empujón por recencia: lo que usas seguido y hace poco va primero.
        score: entry.count * 2 + Math.max(0, 30 - days) / 6,
      };
    })
    .sort((a, b) => b.score - a.score);
}

/** Conceptos que coinciden con lo escrito (empieza por > contiene una palabra que empieza por > contiene). */
export function searchTitles(query, type, memory = [], limit = 6) {
  const q = titleKey(query);
  const pool = memory.filter((entry) => entry.type === type);
  if (!q) return pool.slice(0, limit);
  const ranked = [];
  for (const entry of pool) {
    let rank = -1;
    if (entry.key === q) rank = 4;
    else if (entry.key.startsWith(q)) rank = 3;
    else if (entry.key.split(' ').some((w) => w.startsWith(q))) rank = 2;
    else if (entry.key.includes(q)) rank = 1;
    if (rank >= 0) ranked.push({ entry, rank });
  }
  return ranked
    .sort((a, b) => b.rank - a.rank || b.entry.score - a.entry.score)
    .slice(0, limit)
    .map((r) => r.entry);
}

/**
 * Sugiere la categoría para un concepto. Devuelve `{ category, source, reason }` o `null`.
 * `source`: 'history' (lo aprendió de ti) o 'keyword' (regla general).
 */
export function suggestCategory(title, type = 'expense', memory = []) {
  const kind = type === 'income' ? 'income' : 'expense';
  const key = titleKey(title);
  if (!key) return null;
  const pool = memory.filter((entry) => entry.type === kind);

  // 1) Mismo concepto ya registrado
  const exact = pool.find((entry) => entry.key === key);
  if (exact) return { category: exact.category, source: 'history', reason: `Igual que «${exact.title}»` };

  // 2) Palabras que en tu historial casi siempre van con la misma categoría
  const tokens = tokensOf(title);
  if (tokens.length) {
    const votes = {};
    for (const entry of pool) {
      const words = entry.key.split(' ');
      if (!tokens.some((t) => words.includes(t))) continue;
      for (const [category, n] of Object.entries(entry.categoryCounts)) votes[category] = (votes[category] || 0) + n;
    }
    const total = Object.values(votes).reduce((sum, n) => sum + n, 0);
    const top = topEntry(votes);
    if (top && top[1] >= 2 && top[1] / total >= 0.7) {
      return { category: top[0], source: 'history', reason: 'Aprendido de tu historial' };
    }
  }

  // 3) Reglas por palabra clave
  const match = keywordMatch(normalizeText(title), kind);
  if (match) return { category: match.category, source: 'keyword', reason: `Detectado por «${match.keyword}»` };
  return null;
}
