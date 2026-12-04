// Metadatos visuales de cada categoría: color fijo (sigue a la categoría, nunca a su posición en un ranking)
// e icono. El icono y el nombre acompañan siempre al color: la identidad nunca depende solo del color.
import {
  ArrowRightLeft,
  Bot,
  Briefcase,
  Car,
  CircleEllipsis,
  Coins,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  Home,
  PawPrint,
  Plane,
  Repeat,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wrench,
} from 'lucide-react';

const META = {
  'Alimentación': { color: '#A855F7', icon: Utensils },
  'Suscripciones': { color: '#EC4899', icon: Repeat },
  'Suscripciones & Fijos': { color: '#EC4899', icon: Repeat },
  'Transporte': { color: '#06B6D4', icon: Car },
  'Inversión & Educación': { color: '#10B981', icon: GraduationCap },
  'Viajes & Ocio': { color: '#F59E0B', icon: Plane },
  'Mascotas': { color: '#C084FC', icon: PawPrint },
  'Estilo de Vida': { color: '#F43F5E', icon: Sparkles },
  'Salud & Cuidado': { color: '#2DD4BF', icon: HeartPulse },
  'Entretenimiento & Gaming': { color: '#6366F1', icon: Gamepad2 },
  'Compras & Envíos': { color: '#EAB308', icon: ShoppingBag },
  'Regalos & Familia': { color: '#FB7185', icon: Gift },
  'Ropa & Calzado': { color: '#38BDF8', icon: Shirt },
  'Herramientas de Trabajo': { color: '#94A3B8', icon: Wrench },
  'Hogar & Alojamiento': { color: '#D946EF', icon: Home },
  'IA & Productividad': { color: '#22D3EE', icon: Bot },
  'Transferencias & Cambio': { color: '#A1A1AA', icon: ArrowRightLeft },
  'Transferencias': { color: '#A1A1AA', icon: ArrowRightLeft },
  'Otros': { color: '#8B8B94', icon: CircleEllipsis },
  // Ingresos
  'Salario / Clientes': { color: '#34D399', icon: Briefcase },
  'Trading & Inversiones': { color: '#10B981', icon: TrendingUp },
  'Devoluciones / Reembolsos': { color: '#5EEAD4', icon: RotateCcw },
  'Cobro de Deudas': { color: '#4ADE80', icon: HandCoins },
  'Otros Ingresos': { color: '#A3E635', icon: Coins },
};

// Categorías creadas por el usuario o importadas: color estable derivado del nombre.
const FALLBACK_COLORS = ['#818CF8', '#F472B6', '#FBBF24', '#2DD4BF', '#FB923C', '#A78BFA', '#4ADE80', '#60A5FA'];

function hashName(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function getCategoryMeta(name) {
  const key = name || 'Otros';
  if (META[key]) return META[key];
  return { color: FALLBACK_COLORS[hashName(key) % FALLBACK_COLORS.length], icon: Tag };
}

/** Color con transparencia (para fondos y halos) a partir de un hex de 6 dígitos. */
export function withAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// Nombre corto para mosaicos estrechos (80 px en un teléfono de 375). El nombre completo va siempre en
// aria-label/title y en el resumen de la categoría elegida. Solo se acortan los que no caben en dos líneas.
const SHORT = {
  'Entretenimiento & Gaming': 'Gaming & ocio',
  'Transferencias & Cambio': 'Transferir',
  'Devoluciones / Reembolsos': 'Reembolsos',
  'Suscripciones & Fijos': 'Suscripciones',
};

export function getCategoryShort(name) {
  return SHORT[name] || name || 'Otros';
}

export const OTHER_BUCKET = 'Otras categorías';
export const OTHER_BUCKET_COLOR = '#52525B';
