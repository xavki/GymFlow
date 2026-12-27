import { locale, tr } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { UnauthorizedError } from '../data'
import {
  CATEGORIES, addDays, createLog, deleteLog, fetchDays, fetchGoals, fetchLogs, fetchMeals, isoDay, isoWeekday, logLabel, newId,
  parseDay, saveGoals, sumMacros, updateLog, type CustomFood, type DaySummary, type Goals, type Meal, type NutritionLog,
} from '../nutrition'
import { fmtInt, fmtNum } from '../stats'
import { Icon, type IconName } from '../icons'
import { Badge, EmptyState, ProgressRing, Skeleton } from '../ui'

const SERVING_STEP = 0.25
const fmtDay = (s: string) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDay(s))
const fmtDayShort = (s: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(parseDay(s))
/** Raciones con hasta 2 decimales: el paso es 0,25 y fmtNum (1 decimal) mostraría 1,25 como «1,3». */
const fmtQty = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n)
const fmtServings = (n: number) => (n === 1 ? tr('1 ración', '1 serving') : tr(`${fmtQty(n)} raciones`, `${fmtQty(n)} servings`))

interface Toast { text: string; undo?: () => void }

/**
 * Pestaña Nutrición: objetivos del día, registro rápido de las comidas del plan,
 * corrección de raciones, historial y objetivos. Todo se lee y guarda en el servidor.
 */
export function Nutrition({ token, onUnauthorized }: { token: string; onUnauthorized: (message: string) => void }) {
  const [today] = useState(() => isoDay(new Date()))
  const [date, setDate] = useState(today)
  const [meals, setMeals] = useState<Meal[] | null>(null)
  const [goals, setGoals] = useState<Goals | null>(null)
  const [goalsAreDefault, setGoalsAreDefault] = useState(false)
  // Registros y objetivos vigentes del día [loaded.date]; mientras se carga otro día, logs = null
  const [loaded, setLoaded] = useState<{ date: string; logs: NutritionLog[]; goals: Goals } | null>(null)
  const logs = loaded?.date === date ? loaded.logs : null
  const dayGoals = loaded?.date === date ? loaded.goals : null
  const setLogs = (f: (l: NutritionLog[] | null) => NutritionLog[]) =>
    setLoaded((cur) => (cur && cur.date === date ? { ...cur, logs: f(cur.logs) } : cur))
  const [days, setDays] = useState<DaySummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Set<string>>(new Set()) // códigos de comida o ids con una petición en curso
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const fail = useCallback((e: unknown) => {
    if (e instanceof UnauthorizedError) return onUnauthorized(e.message)
    setError((e as Error).message)
  }, [onUnauthorized])

  const notify = (t: Toast) => {
    setToast(t)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 6000)
  }
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  const withBusy = async (key: string, fn: () => Promise<void>) => {
    if (busy.has(key)) return // evita el doble clic
    setBusy((s) => new Set(s).add(key))
    try { await fn(); setError(null) } catch (e) { fail(e) } finally {
      setBusy((s) => { const n = new Set(s); n.delete(key); return n })
    }
  }

  const refreshDays = useCallback(() =>
    fetchDays(token, addDays(today, -29), today).then(setDays).catch(fail), [token, today, fail])

  useEffect(() => {
    Promise.all([fetchMeals(token), fetchGoals(token)])
      .then(([m, g]) => { setMeals(m); setGoals(g.goals); setGoalsAreDefault(g.isDefault) })
      .catch(fail)
    refreshDays()
  }, [token, fail, refreshDays])

  useEffect(() => {
    let current = true
    Promise.all([fetchLogs(token, date), fetchGoals(token, date)])
      .then(([l, g]) => { if (current) setLoaded({ date, logs: l, goals: g.goals }) })
      .catch(fail)
    return () => { current = false }
  }, [token, date, fail])

  const consumed = useMemo(() => sumMacros(logs ?? []), [logs])
  const weekday = isoWeekday(date)
  const byMeal = useMemo(() => {
    const m = new Map<string, NutritionLog[]>()
    for (const l of logs ?? []) if (l.mealCode) m.set(l.mealCode, [...(m.get(l.mealCode) ?? []), l])
    return m
  }, [logs])

  // ─── Acciones ──────────────────────────────────────────────────────────────

  const add = (meal: Meal, servings = 1) => withBusy(meal.code, async () => {
    const log = await createLog(token, { id: newId(), mealCode: meal.code, date, servings })
    setLogs((l) => [...(l ?? []).filter((x) => x.id !== log.id), log])
    notify({ text: tr(`${meal.code} registrada: ${fmtInt(log.total.kcal)} kcal`, `${meal.code} logged: ${fmtInt(log.total.kcal)} kcal`), undo: () => remove(log, false) })
    refreshDays()
  })

  /** Comida personalizada: valores por ración escritos por el usuario. */
  const addCustom = (food: CustomFood, servings: number) => withBusy('custom', async () => {
    const log = await createLog(token, { id: newId(), custom: food, date, servings })
    setLogs((l) => [...(l ?? []).filter((x) => x.id !== log.id), log])
    notify({ text: tr(`${log.mealName} registrada: ${fmtInt(log.total.kcal)} kcal`, `${log.mealName} logged: ${fmtInt(log.total.kcal)} kcal`), undo: () => remove(log, false) })
    refreshDays()
  })

  const changeServings = (log: NutritionLog, servings: number) => {
    if (servings <= 0 || servings > 10) return
    return withBusy(log.id, async () => {
      const updated = await updateLog(token, log.id, servings)
      setLogs((l) => (l ?? []).map((x) => (x.id === updated.id ? updated : x)))
      refreshDays()
    })
  }

  /** Borra el registro; el aviso permite volver a crearlo igual (con un id nuevo). */
  const remove = (log: NutritionLog, offerUndo = true) => withBusy(log.id, async () => {
    await deleteLog(token, log.id)
    setLogs((l) => (l ?? []).filter((x) => x.id !== log.id))
    refreshDays()
    if (!offerUndo) { setToast(null); return }
    notify({
      text: tr(`${logLabel(log)} eliminada`, `${logLabel(log)} removed`),
      undo: () => withBusy(log.mealCode ?? 'custom', async () => {
        const what = log.mealCode
          ? { mealCode: log.mealCode }
          : { custom: { name: log.mealName, ...log.perServing } }
        const again = await createLog(token, { id: newId(), ...what, date: log.date, servings: log.servings })
        if (again.date === date) setLogs((l) => [...(l ?? []), again])
        setToast(null)
        refreshDays()
      }),
    })
  })

  const storeGoals = async (g: Goals) => {
    try {
      const saved = await saveGoals(token, g)
      setGoals(saved.goals)
      setGoalsAreDefault(saved.isDefault)
      // Valen desde hoy: el resumen solo cambia si se está viendo hoy (los días anteriores conservan los suyos)
      if (date >= today) setLoaded((cur) => (cur && cur.date === date ? { ...cur, goals: saved.goals } : cur))
      setError(null)
      notify({ text: tr('Objetivos guardados', 'Goals saved') })
      refreshDays()
      return true
    } catch (e) { fail(e); return false }
  }

  // ─── Vista ─────────────────────────────────────────────────────────────────

  const shownGoals = dayGoals ?? goals

  if (!meals || !goals || !shownGoals) {
    return error ? <div className="error" role="alert">{error}</div> : <Skeleton rows={3} label={tr('Cargando nutrición', 'Loading nutrition')} />
  }

  const kcalPct = shownGoals.kcal > 0 ? (consumed.kcal / shownGoals.kcal) * 100 : 0
  const kcalLeft = shownGoals.kcal - consumed.kcal

  return (
    <div className="nutrition">
      {error && <div className="error" role="alert">{error}</div>}

      <div className="day-picker card" role="group" aria-label={tr('Día', 'Day')}>
        <button className="icon-btn soft" onClick={() => setDate(addDays(date, -1))} aria-label={tr('Día anterior', 'Previous day')}><Icon name="chevronLeft" /></button>
        <label className="day-label">
          <span className="day-name">{date === today ? tr('Hoy', 'Today') : fmtDay(date)}</span>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={tr('Elegir fecha', 'Choose date')} />
        </label>
        <button className="icon-btn soft" onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label={tr('Día siguiente', 'Next day')}><Icon name="chevronRight" /></button>
        {date !== today && <button className="btn ghost today-btn" onClick={() => setDate(today)}>{tr('Hoy', 'Today')}</button>}
      </div>

      <section className="card summary-card" aria-labelledby="sum-title">
        <header className="card-head">
          <div className="card-title">
            <span className="card-icon"><Icon name="target" size={18} /></span>
            <div>
              <h2 id="sum-title">{date === today ? tr('Resumen de hoy', "Today's summary") : `${tr('Resumen del', 'Summary for')} ${fmtDayShort(date)}`}</h2>
              <p className="subtitle">
                {logs ? `${logs.length} ${logs.length === 1 ? tr('comida registrada', 'meal logged') : tr('comidas registradas', 'meals logged')}` : tr('Cargando…', 'Loading…')}
                {date !== today && dayGoals && tr(' · objetivos vigentes ese día', ' · goals in effect that day')}
              </p>
            </div>
          </div>
        </header>
        <div className="summary-body">
          <ProgressRing pct={kcalPct} over={kcalLeft < 0}
            label={`${tr('Calorías', 'Calories')}: ${fmtInt(consumed.kcal)} ${tr('de', 'of')} ${fmtInt(shownGoals.kcal)} kcal (${fmtInt(kcalPct)} %)`}>
            <span className="pring-value-text">{fmtInt(consumed.kcal)}</span>
            <span className="pring-goal">{tr('de', 'of')} {fmtInt(shownGoals.kcal)} kcal</span>
            <span className={`pring-left${kcalLeft < 0 ? ' over' : ''}`}>
              {kcalLeft < 0 ? tr(`+${fmtInt(-kcalLeft)} kcal de más`, `${fmtInt(-kcalLeft)} kcal over`) : tr(`Quedan ${fmtInt(kcalLeft)} kcal`, `${fmtInt(kcalLeft)} kcal left`)} · {fmtInt(kcalPct)} %
            </span>
          </ProgressRing>
          <div className="macro-bars">
            <MacroBar label={tr('Proteínas', 'Protein')} tone="protein" unit="g" value={consumed.proteinG} goal={shownGoals.proteinG} />
            <MacroBar label={tr('Carbohidratos', 'Carbs')} tone="carbs" unit="g" value={consumed.carbsG} goal={shownGoals.carbsG} />
            <MacroBar label={tr('Grasas', 'Fat')} tone="fat" unit="g" value={consumed.fatG} goal={shownGoals.fatG} />
          </div>
        </div>
      </section>

      <div className="nutri-layout">
        <div className="nutri-main">
          {CATEGORIES.map((cat) => {
            const list = meals.filter((m) => m.category === cat.key)
            // Las del plan de ese día primero (orden estable: el resto mantiene el del catálogo)
            const sorted = [...list].sort((a, b) => Number(b.planDays.includes(weekday)) - Number(a.planDays.includes(weekday)))
            const doneCount = list.filter((m) => byMeal.has(m.code)).length
            return (
              <section key={cat.key} className="meal-group" aria-labelledby={`cat-${cat.key}`}>
                <header className="meal-group-head">
                  <span className={`cat-icon cat-${cat.key.toLowerCase()}`}><Icon name={CATEGORY_ICON[cat.key]} /></span>
                  <h2 id={`cat-${cat.key}`}>{cat.label}</h2>
                  {doneCount > 0 && <Badge tone="teal" icon="check">{doneCount} {tr(doneCount > 1 ? 'registradas' : 'registrada', 'logged')}</Badge>}
                </header>
                <div className="meal-grid">
                  {sorted.map((meal) => (
                    <MealCard
                      key={meal.code} meal={meal} planned={meal.planDays.includes(weekday)}
                      logged={byMeal.get(meal.code) ?? []} busy={busy.has(meal.code)} loading={!logs}
                      onAdd={() => add(meal)}
                      onUndo={(log) => remove(log)}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>

        <aside className="nutri-side">
          <section className="card" aria-labelledby="day-logs">
            <header className="card-head">
              <div className="card-title">
                <span className="card-icon"><Icon name="check" size={18} /></span>
                <div>
                  <h2 id="day-logs">{tr('Registrado', 'Logged')} {date === today ? tr('hoy', 'today') : `${tr('el', 'on')} ${fmtDayShort(date)}`}</h2>
                  <p className="subtitle">{tr('Ajusta las raciones o elimina lo que no hayas comido', 'Adjust servings or remove what you didn\'t eat')}</p>
                </div>
              </div>
            </header>
            {!logs ? <div className="skeleton skeleton-block small" aria-busy="true" /> : logs.length === 0 ? (
              <EmptyState icon="bowl" title={tr('Nada registrado este día', 'Nothing logged this day')}>{tr('Marca una comida del plan o añade otra.', 'Tick a meal from the plan or add another.')}</EmptyState>
            ) : (
              <ul className="log-list">
                {logs.map((log) => (
                  <li key={log.id} className={busy.has(log.id) ? 'pending' : undefined}>
                    <div className="log-main">
                      <span className={log.mealCode ? 'code-badge' : 'code-badge custom'}>{log.mealCode ?? tr('Otra', 'Other')}</span>
                      <span className="log-name">{log.mealName}</span>
                      {!log.mealCode && <Badge tone="amber">{tr('Personalizada', 'Custom')}</Badge>}
                    </div>
                    <div className="log-actions">
                      <div className="stepper" role="group" aria-label={`${tr('Raciones de', 'Servings of')} ${logLabel(log)}`}>
                        <button onClick={() => changeServings(log, log.servings - SERVING_STEP)} disabled={log.servings <= SERVING_STEP || busy.has(log.id)} aria-label={tr('Menos', 'Less')}><Icon name="minus" size={16} /></button>
                        <span aria-live="polite">{fmtQty(log.servings)}×</span>
                        <button onClick={() => changeServings(log, log.servings + SERVING_STEP)} disabled={log.servings >= 10 || busy.has(log.id)} aria-label={tr('Más', 'More')}><Icon name="plus" size={16} /></button>
                      </div>
                      <span className="log-kcal"><strong>{fmtInt(log.total.kcal)}</strong> kcal</span>
                      <button className="icon-btn danger" onClick={() => remove(log)} disabled={busy.has(log.id)} aria-label={`${tr('Eliminar', 'Remove')} ${logLabel(log)}`} title={tr('Eliminar', 'Remove')}>
                        <Icon name="trash" size={18} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <CustomMealForm busy={busy.has('custom')} disabled={!logs} onAdd={addCustom} />

          <History days={days} selected={date} onSelect={setDate} />

          <GoalsForm key={JSON.stringify(goals)} goals={goals} isDefault={goalsAreDefault} onSave={storeGoals} />
        </aside>
      </div>

      {toast && (
        <div className="toast" role="status">
          <span className="toast-text"><Icon name="check" size={18} /> {toast.text}</span>
          {toast.undo && <button className="link-btn" onClick={toast.undo}>{tr('Deshacer', 'Undo')}</button>}
        </div>
      )}
    </div>
  )
}

const CATEGORY_ICON: Record<string, IconName> = { BREAKFAST: 'sunrise', LUNCH: 'bowl', SNACK: 'cup', DINNER: 'moon' }

function MacroBar({ label, tone, unit, value, goal }: { label: string; tone: string; unit: string; value: number; goal: number }) {
  const pct = goal > 0 ? (value / goal) * 100 : 0
  const over = value - goal
  const fmt = unit === 'kcal' ? fmtInt : fmtNum
  return (
    <div className={`macro tone-${tone}${over > 0 ? ' over' : ''}`}>
      <div className="macro-head">
        <span className="macro-label"><span className="dot" />{label}</span>
        <span className="macro-value"><strong>{fmt(value)}</strong> / {fmt(goal)} {unit}</span>
      </div>
      <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={value}
        aria-valuetext={`${fmt(value)} ${tr('de', 'of')} ${fmt(goal)} ${unit}`}>
        <div className="bar-fill" style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <div className="macro-hint">
        {over > 0 ? tr(`+${fmt(over)} ${unit} por encima del objetivo (${fmtInt(pct)} %)`, `${fmt(over)} ${unit} over goal (${fmtInt(pct)} %)`) : tr(`Quedan ${fmt(-over)} ${unit} · ${fmtInt(pct)} %`, `${fmt(-over)} ${unit} left · ${fmtInt(pct)} %`)}
      </div>
    </div>
  )
}

function MealCard({ meal, planned, logged, busy, loading, onAdd, onUndo }: {
  meal: Meal; planned: boolean; logged: NutritionLog[]; busy: boolean; loading: boolean
  onAdd: () => void; onUndo: (log: NutritionLog) => void
}) {
  const done = logged.length > 0
  const servings = logged.reduce((a, l) => a + l.servings, 0)
  const m = meal.perServing
  const state = done ? 'done' : planned ? 'planned' : 'idle'
  return (
    <article className={`meal-card ${state}`}>
      <header className="meal-head">
        <span className="code-badge">{meal.code}</span>
        {planned && <Badge tone="blue" icon="sparkle" title={tr('Lo propone el menú semanal para este día', 'Suggested by the weekly menu for this day')}>{tr('Plan del día', "Today's plan")}</Badge>}
        {done ? <Badge tone="teal" icon="check">{tr('Registrada', 'Logged')}</Badge> : planned && <Badge tone="amber">{tr('Pendiente', 'Pending')}</Badge>}
      </header>
      <h3>{meal.name}</h3>
      <p className="ingredients">{meal.ingredients}</p>
      <dl className="meal-macros">
        <div className="mm-kcal"><dt>kcal</dt><dd>{fmtInt(m.kcal)}</dd></div>
        <div className="mm-protein"><dt>Prot.</dt><dd>{fmtNum(m.proteinG)} g</dd></div>
        <div className="mm-carbs"><dt>Carb.</dt><dd>{fmtNum(m.carbsG)} g</dd></div>
        <div className="mm-fat"><dt>{tr('Grasa', 'Fat')}</dt><dd>{fmtNum(m.fatG)} g</dd></div>
      </dl>
      {done && <p className="meal-status" aria-live="polite"><Icon name="check" size={16} /> {tr('Registrada', 'Logged')} · {fmtServings(servings)}</p>}
      <div className="meal-actions">
        <button className={done ? 'btn ghost big-btn' : 'btn big-btn'} onClick={onAdd} disabled={busy || loading} aria-busy={busy}>
          {!busy && <Icon name={done ? 'plus' : 'check'} size={18} />}
          {busy ? tr('Guardando…', 'Saving…') : done ? tr('Registrar otra vez', 'Log again') : tr('Marcar como realizada', 'Mark as eaten')}
        </button>
        {done && (
          <button className="btn ghost" onClick={() => onUndo(logged[logged.length - 1])} disabled={busy}>{tr('Deshacer', 'Undo')}</button>
        )}
      </div>
    </article>
  )
}

function History({ days, selected, onSelect }: { days: DaySummary[]; selected: string; onSelect: (d: string) => void }) {
  return (
    <section className="card" aria-labelledby="hist-title">
      <header className="card-head">
        <div className="card-title">
          <span className="card-icon"><Icon name="history" size={18} /></span>
          <div>
            <h2 id="hist-title">{tr('Historial', 'History')}</h2>
            <p className="subtitle">{tr('Últimos 30 días con registros · pulsa un día para verlo o corregirlo', 'Last 30 days with entries · tap a day to view or fix it')}</p>
          </div>
        </div>
      </header>
      {days.length === 0 ? <EmptyState icon="calendar" title={tr('Aún no hay días registrados', 'No days logged yet')} /> : (
        <ul className="history-list">
          {days.map((d) => {
            const pct = d.goals.kcal > 0 ? (d.consumed.kcal / d.goals.kcal) * 100 : 0
            const over = d.consumed.kcal > d.goals.kcal
            return (
              <li key={d.date}>
                <button className={`history-item${d.date === selected ? ' selected' : ''}`} onClick={() => onSelect(d.date)}
                  aria-current={d.date === selected ? 'date' : undefined}>
                  <span className="hi-top">
                    <span className="hi-day">{fmtDayShort(d.date)}</span>
                    <span className={`hi-kcal${over ? ' over-text' : ''}`}><strong>{fmtInt(d.consumed.kcal)}</strong> / {fmtInt(d.goals.kcal)} kcal</span>
                  </span>
                  <span className={`mini-bar${over ? ' over' : ''}`}><span style={{ width: `${Math.min(pct, 100)}%` }} /></span>
                  <span className="hi-macros">
                    <span><span className="dot protein" />P {fmtNum(d.consumed.proteinG)} g</span>
                    <span><span className="dot carbs" />C {fmtNum(d.consumed.carbsG)} g</span>
                    <span><span className="dot fat" />G {fmtNum(d.consumed.fatG)} g</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function GoalsForm({ goals, isDefault, onSave }: { goals: Goals; isDefault: boolean; onSave: (g: Goals) => Promise<boolean> }) {
  const [form, setForm] = useState(() => toForm(goals))
  const [saving, setSaving] = useState(false) // el padre cambia la key al guardar: el formulario se reinicia

  const parsed: Goals = { kcal: Number(form.kcal), proteinG: Number(form.proteinG), fatG: Number(form.fatG), carbsG: Number(form.carbsG) }
  const valid = Number.isInteger(parsed.kcal) && parsed.kcal >= 500 && parsed.kcal <= 10000
    && [parsed.proteinG, parsed.fatG].every((v) => Number.isFinite(v) && v >= 0 && v <= 1000) // mismos límites que el servidor
    && Number.isFinite(parsed.carbsG) && parsed.carbsG >= 0 && parsed.carbsG <= 1500
    && Object.values(form).every((v) => v.trim() !== '')
  const fromMacros = Math.round(parsed.proteinG * 4 + parsed.fatG * 9 + parsed.carbsG * 4)

  const fields: { key: keyof Goals; label: string; unit: string; step: string }[] = [
    { key: 'kcal', label: tr('Calorías', 'Calories'), unit: 'kcal', step: '1' },
    { key: 'proteinG', label: tr('Proteínas', 'Protein'), unit: 'g', step: '0.1' },
    { key: 'fatG', label: tr('Grasas', 'Fat'), unit: 'g', step: '0.1' },
    { key: 'carbsG', label: tr('Carbohidratos', 'Carbs'), unit: 'g', step: '0.1' },
  ]

  return (
    <details className="card goals-card">
      <summary><span className="card-icon"><Icon name="target" size={18} /></span><h2>{tr('Objetivos diarios', 'Daily goals')}</h2><span className="subtitle">{isDefault ? tr('Valores iniciales del plan', 'Initial plan values') : tr('Personalizados', 'Custom')}</span><Icon name="chevronDown" size={18} className="summary-chev" /></summary>
      <form className="goals-form" onSubmit={async (e) => {
        e.preventDefault()
        if (!valid) return
        setSaving(true)
        await onSave(parsed)
        setSaving(false)
      }}>
        {fields.map((f) => (
          <label key={f.key} className="goal-field">
            <span>{f.label}</span>
            <span className="input-unit">
              <input type="number" inputMode="decimal" min={f.key === 'kcal' ? 500 : 0} step={f.step} value={form[f.key]}
                onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} required />
              <span>{f.unit}</span>
            </span>
          </label>
        ))}
        <p className="footnote">
          {tr(`Con los macros indicados salen ~${fmtInt(fromMacros)} kcal (4/9/4 kcal por gramo). Se guarda exactamente lo que escribas. Los cambios valen desde hoy: los días anteriores se siguen comparando con los objetivos que tenían.`,
            `These macros add up to ~${fmtInt(fromMacros)} kcal (4/9/4 kcal per gram). What you type is saved as is. Changes apply from today: earlier days are still compared with the goals they had.`)}
        </p>
        <div className="goals-actions">
          <button className="btn" type="submit" disabled={!valid || saving}>{saving ? tr('Guardando…', 'Saving…') : tr('Guardar objetivos', 'Save goals')}</button>
          <button className="btn ghost" type="button" onClick={() => setForm(toForm(goals))}>{tr('Descartar cambios', 'Discard changes')}</button>
        </div>
      </form>
    </details>
  )
}

const EMPTY_CUSTOM = { name: '', servings: '1', kcal: '', proteinG: '', fatG: '', carbsG: '' }

/** Registro de algo que no está en el plan. Los valores los escribe el usuario (por ración); no se rellena nada. */
function CustomMealForm({ busy, disabled, onAdd }: { busy: boolean; disabled: boolean; onAdd: (f: CustomFood, servings: number) => Promise<void> }) {
  const [form, setForm] = useState(EMPTY_CUSTOM)
  const num = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')))
  const servings = num(form.servings)
  const food: CustomFood = { name: form.name.trim(), kcal: num(form.kcal), proteinG: num(form.proteinG), fatG: num(form.fatG), carbsG: num(form.carbsG) }
  const inRange = (v: number, max: number) => Number.isFinite(v) && v >= 0 && v <= max
  const valid = food.name.length >= 1 && food.name.length <= 100 && Number.isFinite(servings) && servings > 0 && servings <= 10
    && inRange(food.kcal, 5000) && inRange(food.proteinG, 500) && inRange(food.fatG, 500) && inRange(food.carbsG, 500)
  const set = (k: keyof typeof EMPTY_CUSTOM) => (e: { target: { value: string } }) => setForm((s) => ({ ...s, [k]: e.target.value }))

  const fields: { key: 'kcal' | 'proteinG' | 'fatG' | 'carbsG'; label: string; unit: string; max: number }[] = [
    { key: 'kcal', label: tr('Calorías', 'Calories'), unit: 'kcal', max: 5000 },
    { key: 'proteinG', label: tr('Proteínas', 'Protein'), unit: 'g', max: 500 },
    { key: 'fatG', label: tr('Grasas', 'Fat'), unit: 'g', max: 500 },
    { key: 'carbsG', label: tr('Carbohidratos', 'Carbs'), unit: 'g', max: 500 },
  ]

  return (
    <details className="card goals-card">
      <summary><span className="card-icon tone-amber"><Icon name="plus" size={18} /></span><h2>{tr('Otra comida', 'Other food')}</h2><span className="subtitle">{tr('Algo fuera del plan, con sus valores', 'Something outside the plan, with its values')}</span><Icon name="chevronDown" size={18} className="summary-chev" /></summary>
      <form className="goals-form" onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || busy) return
        await onAdd(food, servings)
        setForm(EMPTY_CUSTOM)
      }}>
        <label className="goal-field wide">
          <span>{tr('Nombre', 'Name')}</span>
          <span className="input-unit">
            <input type="text" value={form.name} onChange={set('name')} maxLength={100} required placeholder={tr('p. ej. Bocadillo de tortilla', 'e.g. Omelette sandwich')} autoComplete="off" />
          </span>
        </label>
        <label className="goal-field">
          <span>{tr('Raciones', 'Servings')}</span>
          <span className="input-unit">
            <input type="number" inputMode="decimal" min={0.05} max={10} step="any" value={form.servings} onChange={set('servings')} required />
            <span>×</span>
          </span>
        </label>
        {fields.map((f) => (
          <label key={f.key} className="goal-field">
            <span>{f.label} <small className="muted">{tr('por ración', 'per serving')}</small></span>
            <span className="input-unit">
              <input type="number" inputMode="decimal" min={0} max={f.max} step="any" value={form[f.key]} onChange={set(f.key)} required />
              <span>{f.unit}</span>
            </span>
          </label>
        ))}
        <p className="footnote">{tr('Escribe los valores de la etiqueta o de tu fuente; el panel no los calcula ni los rellena.', 'Type the values from the label or your source; the dashboard does not calculate or fill them in.')}</p>
        <div className="goals-actions">
          <button className="btn" type="submit" disabled={!valid || busy || disabled}>{busy ? tr('Guardando…', 'Saving…') : tr('Registrar comida', 'Log food')}</button>
          <button className="btn ghost" type="button" onClick={() => setForm(EMPTY_CUSTOM)}>{tr('Vaciar', 'Clear')}</button>
        </div>
      </form>
    </details>
  )
}

const toForm = (g: Goals) => ({ kcal: String(g.kcal), proteinG: String(g.proteinG), fatG: String(g.fatG), carbsG: String(g.carbsG) })
