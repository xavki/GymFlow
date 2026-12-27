import { groupLabel, tr } from '../i18n'
import { useMemo, useState } from 'react'
import { ColumnChart } from '../charts/ColumnChart'
import { LineChart } from '../charts/LineChart'
import {
  exerciseIndex, exerciseSessions, fmtDate, fmtDateShort, fmtKg, fmtNum, fmtVolume, inRange, records,
  type Workout,
} from '../stats'
import type { ExportSet } from '../types'
import { ChartCard, DataTable, EmptyState, StatTile } from '../ui'

const setText = (s: ExportSet) =>
  (s.weightKg > 0 ? `${fmtNum(s.weightKg)}×${s.reps}` : `${s.reps} reps`) + (s.rpe != null ? ` @${fmtNum(s.rpe)}` : '') +
  (s.type === 'FAILURE' ? ' F' : s.type === 'DROP_SET' ? ' D' : '')

/** Progresión por ejercicio (estilo Hevy): 1RM estimado, peso máximo, volumen y récords. */
export function Exercises({ all, range }: { all: Workout[]; range: [Date, Date] }) {
  const inR = useMemo(() => all.filter((w) => inRange(w.date, range)), [all, range])
  const index = useMemo(() => exerciseIndex(inR), [inR])
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const selected = picked && index.some((e) => e.name === picked) ? picked : index[0]?.name ?? null

  const allSessions = useMemo(() => (selected ? exerciseSessions(all, selected) : []), [all, selected])
  const sessions = allSessions.filter((s) => inRange(s.date, range))
  const rec = records(allSessions)
  const hasWeight = allSessions.some((s) => s.topWeight > 0)
  const filtered = index.filter((e) => e.name.toLowerCase().includes(query.toLowerCase()))

  if (!index.length) return <EmptyState icon="chart" title={tr('Sin ejercicios en este rango', 'No exercises in this range')}>{tr('Prueba con un rango más largo.', 'Try a longer range.')}</EmptyState>

  return (
    <div className="split">
      <aside className="card exercise-list">
        <input
          className="search" placeholder={tr('Buscar ejercicio…', 'Search exercise…')} value={query}
          onChange={(e) => setQuery(e.target.value)} aria-label={tr('Buscar ejercicio', 'Search exercise')}
        />
        <ul role="listbox" aria-label={tr('Ejercicios', 'Exercises')}>
          {filtered.map((e) => (
            <li key={e.name}>
              <button
                role="option" aria-selected={e.name === selected}
                className={e.name === selected ? 'ex-item active' : 'ex-item'} onClick={() => setPicked(e.name)}
              >
                <span>{e.name}</span>
                <span className="muted small">{groupLabel(e.group)} · {e.sessions} {tr('sesiones', 'sessions')}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {selected && (
        <div className="split-main">
          <h2 className="section-title">{selected}</h2>
          {hasWeight && (
            <div className="stats">
              <StatTile icon="trophy" tone="amber" label={tr('1RM estimado', 'Estimated 1RM')} value={rec.bestE1rm ? fmtKg(rec.bestE1rm.value) : '—'} hint={rec.bestE1rm && `${fmtNum(rec.bestE1rm.weight)}×${rec.bestE1rm.reps} · ${fmtDateShort(rec.bestE1rm.date)}`} />
              <StatTile icon="dumbbell" tone="blue" label={tr('Peso máximo', 'Max weight')} value={rec.topWeight ? fmtKg(rec.topWeight.value) : '—'} hint={rec.topWeight && `×${rec.topWeight.reps} · ${fmtDateShort(rec.topWeight.date)}`} />
              <StatTile icon="layers" tone="teal" label={tr('Mejor serie (volumen)', 'Best set (volume)')} value={rec.bestSetVolume ? fmtVolume(rec.bestSetVolume.value) : '—'} hint={rec.bestSetVolume && `${fmtNum(rec.bestSetVolume.weight)}×${rec.bestSetVolume.reps}`} />
              <StatTile icon="flame" tone="violet" label={tr('Mejor sesión', 'Best session')} value={rec.bestSessionVolume ? fmtVolume(rec.bestSessionVolume.value) : '—'} hint={rec.bestSessionVolume && fmtDateShort(rec.bestSessionVolume.date)} />
            </div>
          )}
          {!hasWeight && rec.maxReps && (
            <div className="stats">
              <StatTile icon="trophy" tone="amber" label={tr('Máximo de repeticiones', 'Max reps')} value={`${rec.maxReps.value}`} hint={fmtDateShort(rec.maxReps.date)} />
            </div>
          )}
          <p className="footnote">{tr('Los récords son de todo el historial; los gráficos, del rango elegido.', 'Records cover your whole history; charts cover the selected range.')}</p>

          <div className="grid">
            {hasWeight && (
              <ChartCard
                wide icon="chart"
                title={tr('Progresión de fuerza', 'Strength progress')}
                subtitle={tr('1RM estimado (Brzycki, series de hasta 12 reps) y peso máximo por sesión', 'Estimated 1RM (Brzycki, sets of up to 12 reps) and max weight per session')}
                table={{
                  columns: [tr('Fecha', 'Date'), tr('1RM estimado', 'Estimated 1RM'), tr('Peso máximo', 'Max weight')],
                  rows: sessions.map((s) => [fmtDate(s.date), s.bestE1rm ? fmtKg(s.bestE1rm) : '—', fmtKg(s.topWeight)]),
                  numeric: [false, true, true],
                }}
              >
                <LineChart
                  format={(v) => `${Math.round(v)} kg`}
                  series={[
                    { id: 'e1rm', label: tr('1RM estimado', 'Estimated 1RM'), color: 'var(--series-1)', points: sessions.filter((s) => s.bestE1rm > 0).map((s) => ({ x: s.date, y: s.bestE1rm })) },
                    { id: 'top', label: tr('Peso máximo', 'Max weight'), color: 'var(--series-2)', points: sessions.map((s) => ({ x: s.date, y: s.topWeight })) },
                  ]}
                />
              </ChartCard>
            )}

            <ChartCard wide icon="layers" title={hasWeight ? tr('Volumen por sesión', 'Volume per session') : tr('Repeticiones por sesión', 'Reps per session')}>
              <ColumnChart
                data={sessions.map((s) => {
                  const v = hasWeight ? s.volume : s.sets.reduce((a, st) => a + st.reps, 0)
                  return {
                    key: s.workoutId, label: fmtDateShort(s.date), title: fmtDate(s.date), value: v,
                    extra: [s.sets.map(setText).join(', ')],
                  }
                })}
                format={hasWeight ? fmtVolume : (v) => `${v} reps`}
                axisFormat={hasWeight ? (v) => (v >= 1000 ? `${v / 1000} t` : `${v}`) : String}
              />
            </ChartCard>

            <ChartCard wide icon="history" title={tr('Historial', 'History')}>
              <DataTable
                columns={[tr('Fecha', 'Date'), tr('Series', 'Sets'), hasWeight ? tr('1RM est.', 'Est. 1RM') : 'Reps', hasWeight ? tr('Volumen', 'Volume') : '']}
                numeric={[false, false, true, true]}
                rows={[...sessions].reverse().map((s) => [
                  fmtDate(s.date),
                  s.sets.map(setText).join(', '),
                  hasWeight ? (s.bestE1rm ? fmtKg(s.bestE1rm) : '—') : s.sets.reduce((a, st) => a + st.reps, 0),
                  hasWeight ? fmtVolume(s.volume) : '',
                ])}
              />
            </ChartCard>
          </div>
        </div>
      )}
    </div>
  )
}
