import { fixed1, tr } from '../i18n'
import { LineChart } from '../charts/LineChart'
import { fmtDate, fmtKg, fmtNum, inRange } from '../stats'
import type { ExportBodyMeasurement } from '../types'
import { ChartCard, DataTable, EmptyState, StatTile } from '../ui'

const cm = (v: number) => (v > 0 ? `${fmtNum(v)} cm` : '—')

export function Body({ measurements, range }: { measurements: ExportBodyMeasurement[]; range: [Date, Date] }) {
  const all = measurements
    .map((m) => ({ ...m, date: new Date(m.measuredAt) }))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
  const list = all.filter((m) => inRange(m.date, range))
  const weights = list.filter((m) => m.weightKg > 0)
  const fat = list.filter((m) => m.bodyFatPct > 0)

  if (!all.length) return <EmptyState icon="scale" title={tr('Aún no hay medidas corporales', 'No body measurements yet')}>{tr('Regístralas en la app (Perfil → Medidas).', 'Log them in the app (Profile → Body measurements).')}</EmptyState>

  const first = weights[0], last = weights.at(-1)
  const delta = first && last ? last.weightKg - first.weightKg : 0

  return (
    <>
      <div className="stats">
        <StatTile icon="scale" tone="blue" label={tr('Peso actual', 'Current weight')} value={last ? fmtKg(last.weightKg) : '—'} hint={last && fmtDate(last.date)} />
        <StatTile icon="chart" tone="teal" label={tr('Cambio en el rango', 'Change in range')} value={first && last ? `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${fmtKg(Math.abs(delta))}` : '—'} />
        <StatTile icon="target" tone="amber" label={tr('Grasa corporal', 'Body fat')} value={fat.length ? `${fmtNum(fat.at(-1)!.bodyFatPct)} %` : '—'} />
        <StatTile icon="calendar" tone="violet" label={tr('Registros', 'Entries')} value={`${list.length}`} hint={tr('En el rango', 'In range')} />
      </div>
      <div className="grid">
        <ChartCard
          wide icon="scale" title={tr('Peso corporal', 'Body weight')}
          subtitle={tr('Se guarda con cada entreno: servirá para comparar fuerza relativa (niveles)', 'Saved with every workout: it will be used to compare relative strength (levels)')}
          table={{ columns: [tr('Fecha', 'Date'), tr('Peso', 'Weight')], rows: weights.map((m) => [fmtDate(m.date), fmtKg(m.weightKg)]), numeric: [false, true] }}
        >
          <LineChart series={[{ id: 'bw', label: tr('Peso corporal', 'Body weight'), color: 'var(--series-1)', points: weights.map((m) => ({ x: m.date, y: m.weightKg })) }]} format={(v) => `${fixed1(v)} kg`} area />
        </ChartCard>
        {fat.length > 1 && (
          <ChartCard wide icon="target" title={tr('Grasa corporal', 'Body fat')} table={{ columns: [tr('Fecha', 'Date'), '%'], rows: fat.map((m) => [fmtDate(m.date), fmtNum(m.bodyFatPct)]), numeric: [false, true] }}>
            <LineChart series={[{ id: 'bf', label: tr('Grasa corporal', 'Body fat'), color: 'var(--series-1)', points: fat.map((m) => ({ x: m.date, y: m.bodyFatPct })) }]} format={(v) => `${fixed1(v)} %`} />
          </ChartCard>
        )}
        <ChartCard wide icon="history" title={tr('Medidas', 'Measurements')}>
          <DataTable
            columns={[tr('Fecha', 'Date'), tr('Peso', 'Weight'), tr('Grasa', 'Fat'), tr('Pecho', 'Chest'), tr('Cintura', 'Waist'), tr('Cadera', 'Hips'), tr('Bíceps', 'Biceps'), tr('Muslo', 'Thigh')]}
            numeric={[false, true, true, true, true, true, true, true]}
            rows={[...list].reverse().map((m) => [
              fmtDate(m.date), m.weightKg ? fmtKg(m.weightKg) : '—', m.bodyFatPct ? `${fmtNum(m.bodyFatPct)} %` : '—',
              cm(m.chestCm), cm(m.waistCm), cm(m.hipsCm), cm(m.bicepCm), cm(m.thighCm),
            ])}
          />
        </ChartCard>
      </div>
    </>
  )
}
