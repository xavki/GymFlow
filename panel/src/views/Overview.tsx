import { fixed1, groupLabel, locale, tr } from '../i18n'
import type { Tab } from '../navigation'
import { BarList } from '../charts/BarList'
import { CalendarHeatmap } from '../charts/CalendarHeatmap'
import { ColumnChart } from '../charts/ColumnChart'
import { Icon, type IconName } from '../icons'
import {
  dayKey, fmtDate, fmtDuration, fmtInt, fmtVolume, longestStreak, muscleGroupSets, perDay, volumeBuckets,
  type Workout,
} from '../stats'
import { ChartCard, EmptyState, StatTile } from '../ui'

const fmtRange = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
const fmtDayNum = new Intl.DateTimeFormat(locale, { day: 'numeric' })
const fmtMonth = new Intl.DateTimeFormat(locale, { month: 'short' })

export function Overview({ workouts, range, routines, nutrition, onNavigate }: {
  workouts: Workout[]
  range: [Date, Date]
  routines: number
  nutrition: boolean
  onNavigate: (tab: Tab) => void
}) {
  const volume = workouts.reduce((a, w) => a + w.volume, 0)
  const sets = workouts.reduce((a, w) => a + w.workSets, 0)
  const time = workouts.reduce((a, w) => a + w.durationSeconds, 0)
  const days = perDay(workouts)
  const weeks = Math.max(1, (range[1].getTime() - range[0].getTime()) / (7 * 86_400_000))
  const { unit, buckets } = volumeBuckets(workouts, range)
  const groups = muscleGroupSets(workouts)
  const last = workouts.at(-1)

  const links: { tab: Tab; icon: IconName; title: string; text: string; tone: string }[] = [
    { tab: 'workouts', icon: 'dumbbell', title: tr('Entrenamientos', 'Workouts'), text: tr(`${fmtInt(workouts.length)} en el rango`, `${fmtInt(workouts.length)} in range`), tone: 'blue' },
    { tab: 'routines', icon: 'clipboard', title: tr('Rutinas', 'Routines'), text: routines === 1 ? tr('1 rutina', '1 routine') : tr(`${fmtInt(routines)} rutinas`, `${fmtInt(routines)} routines`), tone: 'violet' },
    { tab: 'exercises', icon: 'chart', title: tr('Estadísticas', 'Statistics'), text: tr('Progresión y récords', 'Progress and records'), tone: 'teal' },
    ...(nutrition ? [{ tab: 'nutrition' as Tab, icon: 'apple' as IconName, title: tr('Nutrición', 'Nutrition'), text: tr('Comidas y macros del día', 'Daily meals and macros'), tone: 'amber' }] : []),
  ]

  return (
    <>
      <section className="hero-card">
        <div className="hero-main">
          <div className="hero-label">{tr('Volumen total', 'Total volume')} · {fmtRange.format(range[0])} – {fmtRange.format(range[1])}</div>
          <div className="hero-value">{fmtVolume(volume)}</div>
          <div className="hero-sub">
            {last
              ? <>{tr('Último entreno: ', 'Last workout: ')}<strong>{last.name || tr('Entreno', 'Workout')}</strong> · {fmtDate(last.date)}</>
              : tr('Sin entrenamientos en este rango', 'No workouts in this range')}
          </div>
        </div>
        <div className="hero-side" aria-hidden>
          <Icon name="flame" size={56} />
        </div>
      </section>

      <div className="stats">
        <StatTile icon="dumbbell" tone="blue" label={tr('Entrenamientos', 'Workouts')} value={fmtInt(workouts.length)} hint={`${fixed1(workouts.length / weeks)} ${tr('por semana', 'per week')}`} />
        <StatTile icon="layers" tone="teal" label={tr('Series efectivas', 'Working sets')} value={fmtInt(sets)} hint={tr('Sin calentamientos', 'Warm-ups excluded')} />
        <StatTile icon="clock" tone="violet" label={tr('Tiempo entrenando', 'Time training')} value={fmtDuration(time)} hint={workouts.length ? `${fmtDuration(time / workouts.length)} ${tr('de media', 'on average')}` : undefined} />
        <StatTile icon="flame" tone="amber" label={tr('Racha más larga', 'Longest streak')} value={`${longestStreak(workouts)} ${tr('días', 'days')}`} hint={tr('Días seguidos', 'Consecutive days')} />
      </div>

      <nav className="quick-links" aria-label={tr('Accesos rápidos', 'Quick links')}>
        {links.map((l) => (
          <button key={l.tab} className="quick-link" onClick={() => onNavigate(l.tab)}>
            <span className={`ql-icon tone-${l.tone}`}><Icon name={l.icon} /></span>
            <span className="ql-text"><strong>{l.title}</strong><span className="muted small">{l.text}</span></span>
            <Icon name="chevronRight" size={18} className="ql-chev" />
          </button>
        ))}
      </nav>

      <div className="grid">
        <ChartCard
          wide icon="chart"
          title={unit === 'week' ? tr('Volumen por semana', 'Volume per week') : tr('Volumen por mes', 'Volume per month')}
          subtitle={tr('Peso × repeticiones de las series efectivas', 'Weight × reps of working sets')}
          table={{
            columns: [unit === 'week' ? tr('Semana del', 'Week of') : tr('Mes', 'Month'), tr('Volumen', 'Volume'), tr('Entrenos', 'Workouts'), tr('Series', 'Sets')],
            rows: buckets.map((b) => [unit === 'week' ? fmtDate(b.start) : b.label, fmtVolume(b.volume), b.workouts, b.sets]),
            numeric: [false, true, true, true],
          }}
        >
          <ColumnChart
            data={buckets.map((b) => ({
              key: b.start.toISOString(),
              label: b.label,
              title: unit === 'week' ? `${tr('Semana del', 'Week of')} ${fmtDate(b.start)}` : b.label,
              value: b.volume,
              extra: [tr(`${b.workouts} entrenos · ${b.sets} series`, `${b.workouts} workouts · ${b.sets} sets`)],
            }))}
            format={fmtVolume}
            axisFormat={(v) => (v >= 1000 ? `${v / 1000} t` : `${v}`)}
          />
        </ChartCard>

        <ChartCard
          wide icon="calendar"
          title={tr('Calendario', 'Calendar')}
          subtitle={tr('Cada casilla es un día; cuanto más intenso el color, más volumen', 'Each square is a day; the stronger the colour, the more volume')}
          table={{
            columns: [tr('Día', 'Day'), tr('Entreno', 'Workout'), tr('Volumen', 'Volume'), tr('Series', 'Sets')],
            rows: [...days.entries()].reverse().map(([k, d]) => [k, d.names.join(' · '), fmtVolume(d.volume), d.sets]),
            numeric: [false, false, true, true],
          }}
        >
          <CalendarHeatmap range={range} days={days} />
        </ChartCard>

        <ChartCard
          icon="target"
          title={tr('Series por grupo muscular', 'Sets per muscle group')}
          subtitle={tr('Series efectivas en el rango', 'Working sets in range')}
          table={{ columns: [tr('Grupo', 'Group'), tr('Series', 'Sets')], rows: groups.map((g) => [groupLabel(g.label), g.value]), numeric: [false, true] }}
        >
          <BarList data={groups.map((g) => ({ ...g, label: groupLabel(g.label) }))} format={fmtInt} />
        </ChartCard>

        <ChartCard icon="history" title={tr('Actividad reciente', 'Recent activity')} subtitle={tr('Últimos entrenamientos del rango', 'Latest workouts in range')}>
          {workouts.length ? (
            <ul className="recent">
              {[...workouts].reverse().slice(0, 6).map((w) => (
                <li key={w.id}>
                  <button className="recent-item" onClick={() => onNavigate('workouts')}>
                    <span className="date-chip"><strong>{fmtDayNum.format(w.date)}</strong><span>{fmtMonth.format(w.date)}</span></span>
                    <span className="recent-text">
                      <strong>{w.name || tr('Entreno', 'Workout')}</strong>
                      <span className="muted small">{fmtVolume(w.volume)} · {w.workSets} {tr('series', 'sets')} · {fmtDuration(w.durationSeconds)}</span>
                    </span>
                    <Icon name="chevronRight" size={18} className="ql-chev" />
                  </button>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon="dumbbell" title={tr('Sin entrenamientos en este rango', 'No workouts in this range')}>{tr('Prueba con un rango más largo.', 'Try a longer range.')}</EmptyState>}
        </ChartCard>
      </div>
      <p className="footnote">{tr('Calendario', 'Calendar')}: {days.size} {tr('días entrenados de', 'days trained out of')} {Math.round((range[1].getTime() - range[0].getTime()) / 86_400_000) + 1}. {tr('Último', 'Latest')}: {workouts.length ? dayKey(workouts.at(-1)!.date) : '—'}.</p>
    </>
  )
}
