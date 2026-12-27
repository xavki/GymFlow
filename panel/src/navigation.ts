import { tr } from './i18n.ts'
import type { IconName } from './icons'

// ─── Navegación ───────────────────────────────────────────────────────────────
// Separado de App.tsx para poder probarlo sin navegador (tests/navigation.test.mjs).

/** Vistas; son también los valores de ?tab= (los enlaces antiguos siguen valiendo). */
export type Tab = 'overview' | 'workouts' | 'routines' | 'exercises' | 'body' | 'nutrition'
export const TAB_KEYS: Tab[] = ['overview', 'workouts', 'routines', 'exercises', 'body', 'nutrition']

/** De dónde salen los datos que se ven. */
export type Source = 'file' | 'demo' | 'server'

/** Las cinco secciones de la navegación. Estadísticas agrupa Ejercicios y Cuerpo. */
export interface Section { key: string; label: string; short: string; icon: IconName; tabs: Tab[] }
export const SECTIONS: Section[] = [
  { key: 'overview', label: tr('Resumen', 'Summary'), short: tr('Resumen', 'Summary'), icon: 'home', tabs: ['overview'] },
  { key: 'workouts', label: tr('Entrenamientos', 'Workouts'), short: tr('Entrenos', 'Workouts'), icon: 'dumbbell', tabs: ['workouts'] },
  { key: 'routines', label: tr('Rutinas', 'Routines'), short: tr('Rutinas', 'Routines'), icon: 'clipboard', tabs: ['routines'] },
  { key: 'stats', label: tr('Estadísticas', 'Statistics'), short: tr('Estadísticas', 'Statistics'), icon: 'chart', tabs: ['exercises', 'body'] },
  { key: 'nutrition', label: tr('Nutrición', 'Nutrition'), short: tr('Nutrición', 'Nutrition'), icon: 'apple', tabs: ['nutrition'] }, // solo vinculado al servidor
]
export const STATS_TABS: { key: Tab; label: string }[] = [{ key: 'exercises', label: tr('Ejercicios', 'Exercises') }, { key: 'body', label: tr('Cuerpo', 'Body') }]
export const SUBTITLE: Record<Tab, string> = {
  overview: tr('Tu actividad de un vistazo', 'Your activity at a glance'),
  workouts: tr('Cada sesión con sus ejercicios y series', 'Every session with its exercises and sets'),
  routines: tr('Tus plantillas de entrenamiento', 'Your workout templates'),
  exercises: tr('Progresión y récords por ejercicio', 'Progress and records per exercise'),
  body: tr('Peso corporal y medidas', 'Body weight and measurements'),
  nutrition: tr('Comidas del plan, macros y objetivos', 'Plan meals, macros and goals'),
}

/** ?tab=… → vista; cualquier otro valor (o ninguno) abre el Resumen. */
export const tabFromParam = (param: string | null): Tab => TAB_KEYS.find((t) => t === param) ?? 'overview'

/** Sección de la navegación a la que pertenece una vista. */
export const sectionOf = (tab: Tab): Section => SECTIONS.find((s) => s.tabs.includes(tab)) ?? SECTIONS[0]

/** Nutrición solo aparece con el panel vinculado al servidor (lee y escribe en la API). */
export const visibleSections = (source: Source): Section[] =>
  source === 'server' ? SECTIONS : SECTIONS.filter((s) => s.key !== 'nutrition')

/** Las vistas que dependen del rango de fechas (Rutinas y Nutrición no). */
export const usesRange = (tab: Tab) => tab !== 'nutrition' && tab !== 'routines'
