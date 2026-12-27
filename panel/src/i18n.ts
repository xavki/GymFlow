// ─── Idioma ───────────────────────────────────────────────────────────────────
// Español o inglés: ?lang=en|es manda; si no, lo elegido en este navegador; si no, el
// idioma del navegador (inglés → inglés; cualquier otro → español). Igual que la app.

export type Lang = 'es' | 'en'

const KEY = 'gymflow-panel:lang'

function detect(): Lang {
  if (typeof window === 'undefined') return 'es' // pruebas en Node
  const param = new URLSearchParams(window.location.search).get('lang')
  if (param === 'es' || param === 'en') return param
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'es' || saved === 'en') return saved
  } catch { /* sin almacenamiento */ }
  return navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'es'
}

export const lang: Lang = detect()
export const locale = lang === 'en' ? 'en-GB' : 'es'

/** Texto en el idioma del panel. */
export const tr = (es: string, en: string) => (lang === 'en' ? en : es)

/** Un decimal fijo, con coma en español y punto en inglés. */
export const fixed1 = (v: number) => (lang === 'en' ? v.toFixed(1) : v.toFixed(1).replace('.', ','))

/** Cambia de idioma recargando la página (los textos se resuelven al cargar). */
export function switchLang(demo = false) {
  const next: Lang = lang === 'en' ? 'es' : 'en'
  try { localStorage.setItem(KEY, next) } catch { /* sin almacenamiento: queda en la URL */ }
  const url = new URL(window.location.href)
  url.searchParams.set('lang', next)
  if (demo) url.searchParams.set('demo', '') // los datos de ejemplo siguen tras recargar
  window.location.replace(url)
}

const GROUPS: Record<string, string> = {
  Pecho: 'Chest', Espalda: 'Back', Hombros: 'Shoulders', Bíceps: 'Biceps', Tríceps: 'Triceps',
  Antebrazo: 'Forearm', Antebrazos: 'Forearms', Dorsales: 'Lats', Trapecios: 'Traps',
  'Espalda Baja': 'Lower back', 'Espalda Media': 'Middle back', 'Espalda Alta': 'Upper back',
  Piernas: 'Legs', Cuádriceps: 'Quads', Isquiotibiales: 'Hamstrings', Glúteos: 'Glutes', Gemelos: 'Calves',
  Abductores: 'Abductors', Aductores: 'Adductors', Abdominales: 'Abs', Cuello: 'Neck', Fuerza: 'Strength',
  'Cuerpo Completo': 'Full body', Estiramientos: 'Stretching', 'Sin grupo': 'No group',
}

/** Nombre visible de un grupo muscular; el dato guardado no cambia. */
export const groupLabel = (group: string) => (lang === 'en' ? GROUPS[group] ?? group : group)
