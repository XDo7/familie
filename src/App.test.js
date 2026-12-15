import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { act, createElement } from 'react'
import { createServer } from 'vite'
import { generateAnnualSchedule } from './lib/annualSchedule.js'
import { writeScheduleCache } from './lib/scheduleCache.js'

let server
let dom
let App
let createRoot
let authChange
let rowsByTable = {}

before(async () => {
  process.env.TZ = 'Europe/Oslo'
  process.env.VITE_ADMIN_EMAIL = 'xdoseven@gmail.com'
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' })
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.localStorage = dom.window.localStorage
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  dom.window.HTMLElement.prototype.scrollTo = () => {}
  localStorage.setItem('familie-pin', '1234')
  ;({ createRoot } = await import('react-dom/client'))

  const query = {
    select() { return this }, order() { return this }, limit() { return this },
    range() { return this }, update() { return this }, eq() { return this },
    gte() { return this }, lte() { return this }, maybeSingle() { return Promise.resolve({ data: null, error: null }) },
    then(resolve) { return Promise.resolve({ data: [], count: 0, error: null }).then(resolve) },
  }
  const channel = { on() { return this }, subscribe() { return this } }
  globalThis.testSupabase = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'admin', email: 'xdoseven@gmail.com' } } }, error: null }),
      onAuthStateChange(callback) { authChange = callback; return { data: { subscription: { unsubscribe() {} } } } },
    },
    from(table) {
      return Object.assign(Object.create(query), {
        then(resolve) { return Promise.resolve({ data: rowsByTable[table] || [], count: 0, error: null }).then(resolve) },
      })
    },
    channel() { return channel },
    removeChannel() {},
  }
  server = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    plugins: [{
      name: 'test-supabase',
      enforce: 'pre',
      resolveId(source) { if (source.endsWith('/lib/supabase.js')) return '\0test-supabase' },
      load(id) { if (id === '\0test-supabase') return 'export const supabase = globalThis.testSupabase' },
    }],
  })

  ;({ default: App } = await server.ssrLoadModule('/src/App.jsx'))
})

test('birthday marker coexists with vacation, activity and note', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-22T12:00:00Z') })
  rowsByTable = {
    visitation_days: [{ date: '2027-01-22', status: 'mamma_pappa', note: 'Ta med gave' }],
    vacations: [{ id: 'v', start_date: '2027-01-22', end_date: '2027-01-22', parent: 'pappa', created_at: '2027-01-01' }],
    day_overrides: [{ date: '2027-01-22', override_status: 'mamma' }],
    activities: [{ id: 'a', title: 'Svømming', schedule_type: 'single', specific_date: '2027-01-22' }],
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    const tile = document.querySelector('.selected-day')
    assert.ok(tile.classList.contains('pappa_ferie'))
    assert.ok(tile.classList.contains('birthday-tile'))
    assert.equal(tile.querySelector('svg.lucide-cake'), null)
    assert.ok(tile.querySelector('.activity-dot'))
    assert.equal(tile.querySelector('.note-dot'), null)
    assert.match(tile.getAttribute('aria-label'), /Jason har bursdag/)
    const card = document.querySelector('.day-card')
    assert.match(card.textContent, /Pappa ferie/)
    assert.match(card.textContent, /Ferie hos Pappa/)
    assert.match(card.textContent, /Dagsbytte: Mamma \(overstyres av ferie\)/)
    assert.match(card.textContent, /Svømming/)
    assert.match(card.textContent, /Ta med gave/)
    assert.equal(card.querySelector('.birthday-badge').textContent, 'Jason har bursdag')
    assert.ok(card.querySelector('.birthday-badge svg.lucide-cake'))
    const birthday = [...document.querySelectorAll('.upcoming')].find(item => item.querySelector('.birthday-badge'))
    assert.match(birthday.textContent, /22\. januar 2027/)
    assert.match(birthday.textContent, /Jason har bursdag/)
    assert.ok(birthday.querySelector('.birthday-badge svg'))
    await act(async () => { [...document.querySelectorAll('.day-tile')].find(item => item.querySelector('.day-number').textContent === '21').click() })
    assert.equal(document.querySelector('.selected-day').classList.contains('birthday-tile'), false)
    assert.equal(document.querySelector('.day-card .birthday-badge'), null)
  } finally {
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('all birthday tiles and day cards retain saved notes', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-01T12:00:00Z') })
  rowsByTable = {
    visitation_days: [
      { date: '2027-01-22', status: 'mamma', note: 'Jason-notat' },
      { date: '2027-03-06', status: 'pappa', note: 'Pappa-notat' },
      { date: '2027-05-19', status: 'mamma_pappa', note: 'Storebror-notat' },
      { date: '2027-09-13', status: 'mamma_pappa', note: 'Mamma-notat' },
    ],
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    for (const [months, day, label, note] of [
      [0, '22', 'Jason har bursdag', 'Jason-notat'],
      [2, '6', 'Pappa har bursdag', 'Pappa-notat'],
      [2, '19', 'Storebror har bursdag', 'Storebror-notat'],
      [4, '13', 'Mamma har bursdag', 'Mamma-notat'],
    ]) {
      for (let i = 0; i < months; i++) {
        await act(async () => { document.querySelector('[aria-label="Neste måned"]').click() })
      }
      const tile = [...document.querySelectorAll('.day-tile')].find(item => item.querySelector('.day-number').textContent === day)
      assert.ok(tile.classList.contains('birthday-tile'))
      assert.equal(tile.querySelector('svg'), null)
      assert.match(tile.getAttribute('aria-label'), new RegExp(label))
      await act(async () => { tile.click() })
      const card = document.querySelector('.day-card')
      assert.equal(card.querySelector('.birthday-badge').textContent, label)
      assert.equal(card.querySelector('.day-note p:last-child').textContent, note)
      assert.ok([...document.querySelectorAll('.upcoming .birthday-badge')].some(badge => badge.textContent === label))
    }
  } finally {
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('calendar legend starts collapsed and toggles all legend content', async () => {
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    const toggle = document.querySelector('.legend-toggle')
    const body = document.getElementById(toggle.getAttribute('aria-controls'))
    assert.equal(toggle.type, 'button')
    assert.equal(toggle.textContent, 'Tegnforklaring')
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    assert.equal(body.hidden, true)
    assert.ok(toggle.querySelector('.lucide-chevron-down'))
    assert.deepEqual([...body.querySelectorAll('.legend span')].map(item => item.textContent), ['Pappa', 'Mamma', 'Byttedag', 'Ferie (Pappa)', 'Ferie (Mamma)'])
    assert.match(body.querySelector('.rotation-hint').textContent, /Prikken på ferie- og byttedager.*Rød kant viser helligdag\./)

    await act(async () => { toggle.click() })
    assert.equal(toggle.getAttribute('aria-expanded'), 'true')
    assert.equal(body.hidden, false)
    assert.ok(toggle.querySelector('.lucide-chevron-up'))

    await act(async () => { toggle.click() })
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    assert.equal(body.hidden, true)
    assert.ok(toggle.querySelector('.lucide-chevron-down'))
  } finally {
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('selected day details start open and can be collapsed without losing edits', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') })
  rowsByTable = { visitation_days: [{ date: '2026-12-20', status: 'pappa', note: 'Husk jakke' }] }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    const heading = document.querySelector('.day-card-heading button')
    const body = document.getElementById(heading.getAttribute('aria-controls'))
    const summary = document.querySelector('.stay-summary')
    assert.equal(heading.getAttribute('aria-expanded'), 'true')
    assert.equal(body.hidden, false)
    assert.equal(heading.querySelector('.status-badge'), null)
    assert.equal(body.querySelector('.day-badges .status-badge').textContent, 'Pappa')
    assert.ok(body.querySelector('.day-note'))
    assert.doesNotMatch(summary.textContent, /HOS HVEM I DAG/)
    assert.match(summary.textContent, /I dag er du hos Pappa/)
    assert.match(summary.textContent, /Neste bytte:/)
    assert.ok(summary.querySelector('.dot'))
    assert.ok(heading.querySelector('.lucide-chevron-up'))
    const packingHeading = body.querySelector('.packing-heading')
    assert.equal(packingHeading.querySelector('.packing-title').textContent, 'Pakkeliste0 / 0')
    assert.ok(packingHeading.lastElementChild.matches('svg'))
    await act(async () => { body.querySelector('.day-edit-button').click() })
    await act(async () => { heading.click() })
    assert.equal(heading.getAttribute('aria-expanded'), 'false')
    assert.equal(body.hidden, true)
    assert.ok(heading.querySelector('.lucide-chevron-down'))
    assert.equal(summary.hidden, false)
    await act(async () => { heading.click() })
    assert.equal(heading.getAttribute('aria-expanded'), 'true')
    assert.equal(body.hidden, false)
    assert.ok(body.querySelector('.day-edit'))
  } finally {
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('swap labels and directions remain separate with or without indicators', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-22T12:00:00Z') })
  rowsByTable = {
    visitation_days: [
      { date: '2027-01-23', status: 'pappa_mamma', note: 'Notat' },
      { date: '2027-01-24', status: 'mamma_pappa' },
    ],
    activities: [{ id: 'a', title: 'Svømming', schedule_type: 'single', specific_date: '2027-01-23' }],
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    const tile = day => [...document.querySelectorAll('.day-tile')].find(item => item.querySelector('.day-number').textContent === day)
    assert.ok(tile('22').classList.contains('birthday-tile'))
    assert.deepEqual([...tile('22').children].map(item => item.className), ['day-number', 'day-label', 'day-direction'])
    assert.equal(tile('22').querySelector('.day-label').textContent, 'Byttedag')
    assert.equal(tile('22').querySelector('.day-direction').textContent, 'M → P')
    for (const [day, direction] of [['23', 'P → M'], ['24', 'M → P']]) {
      assert.equal(tile(day).querySelector('.day-label').textContent, 'Byttedag')
      assert.equal(tile(day).querySelector('.day-direction').textContent, direction)
      assert.ok(tile(day).querySelector(':scope > .day-label'))
      assert.ok(tile(day).querySelector(':scope > .day-direction'))
    }
    assert.equal(tile('23').querySelector('.note-dot'), null)
    assert.ok(tile('23').querySelector('.activity-dot'))
    assert.equal(tile('24').querySelector('.note-dot'), null)
  } finally {
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('day overrides show the underlying schedule and saved logistics stay visible to viewers and parents', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-22T12:00:00Z') })
  rowsByTable = {
    visitation_days: [{ date: '2027-01-22', status: 'mamma_pappa', note: 'Opprinnelig' }],
    day_overrides: [{ date: '2027-01-22', override_status: 'mamma' }],
    handover_logistics: [{ swap_date: '2027-01-22', pickup_text: 'SFO kl. 15.30', dropoff_text: 'Skole kl. 08.15' }],
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    const tile = document.querySelector('.selected-day')
    assert.ok(tile.classList.contains('mamma'))
    assert.ok(tile.querySelector('.rotation-dot.pappa'))
    assert.match(tile.getAttribute('aria-label'), /grunnplan: Byttedag/)
    assert.match(document.querySelector('.day-card').textContent, /Dagsbytte: Mamma/)
    assert.match(document.querySelector('.handover-logistics').textContent, /Henting: SFO kl. 15.30/)
    assert.match(document.querySelector('.handover-logistics').textContent, /Levering: Skole kl. 08.15/)
    await act(async () => { authChange('SIGNED_OUT', null) })
    assert.ok(document.querySelector('.handover-logistics'))
    assert.doesNotMatch(document.querySelector('.handover-logistics').textContent, /Rediger/)
    await act(async () => { authChange('SIGNED_IN', { user: { id: 'mom', email: 'mamma@visitation.local' } }) })
    assert.match(document.querySelector('.handover-logistics').textContent, /Rediger henting og levering/)
  } finally {
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('a parent can save handover logistics on a rotation swap day', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-21T12:00:00Z') })
  rowsByTable = {}
  const originalFrom = globalThis.testSupabase.from
  let saved
  globalThis.testSupabase.from = table => {
    const query = originalFrom(table)
    if (table === 'handover_logistics') query.upsert = async row => { saved = row; return { error: null } }
    return query
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    await act(async () => { authChange('SIGNED_IN', { user: { id: 'mom', email: 'mamma@visitation.local' } }) })
    await act(async () => { [...document.querySelectorAll('.handover-logistics button')].find(button => button.textContent.includes('Rediger')).click() })
    const [pickup, dropoff] = document.querySelectorAll('.handover-logistics input')
    await act(async () => {
      for (const [input, value] of [[pickup, ' SFO kl. 15.30 '], [dropoff, ' Skole kl. 08.15 ']]) {
        Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value)
        input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
      }
    })

    await act(async () => { document.querySelector('.handover-logistics form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })) })
    assert.equal(saved.swap_date, '2026-12-21')
    assert.equal(saved.pickup_text, 'SFO kl. 15.30')
    assert.equal(saved.dropoff_text, 'Skole kl. 08.15')
    assert.match(document.querySelector('.handover-logistics').textContent, /Henting: SFO kl. 15.30/)
  } finally {
    globalThis.testSupabase.from = originalFrom
    await act(async () => { root.unmount() })
  }
})

test('Pappa removes an override and immediately restores the saved day', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-22T12:00:00Z') })
  rowsByTable = {
    visitation_days: [{ date: '2027-01-22', status: 'pappa', note: 'Opprinnelig' }],
    day_overrides: [{ date: '2027-01-22', override_status: 'mamma' }],
  }
  const originalFrom = globalThis.testSupabase.from
  globalThis.testSupabase.from = table => {
    const query = originalFrom(table)
    if (table === 'day_overrides') query.delete = () => ({
      eq(_key, date) { return { select() { return { maybeSingle: async () => {
        rowsByTable.day_overrides = rowsByTable.day_overrides.filter(row => row.date !== date)
        return { data: { date }, error: null }
      } } } } },
    })
    return query
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    assert.ok(document.querySelector('.selected-day.mamma'))
    await act(async () => { [...document.querySelectorAll('button')].find(button => button.textContent === 'Fjern dagsbytte').click() })
    assert.ok(document.querySelector('.selected-day.pappa'))
    assert.equal(document.querySelector('.selected-day .rotation-dot'), null)
    assert.equal(rowsByTable.visitation_days[0].note, 'Opprinnelig')
    assert.equal(localStorage.getItem('visitation:cache:day_overrides:v1'), '[]')
  } finally {
    globalThis.testSupabase.from = originalFrom
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

after(async () => {
  await server?.close()
  dom?.window.close()
  delete globalThis.testSupabase
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
  delete process.env.VITE_ADMIN_EMAIL
})

test('brand returns every view to local today and clears editing', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-14T23:30:00Z') })
  const root = createRoot(document.getElementById('root'))
  const click = async element => {
    assert.ok(element)
    await act(async () => { element.click() })
  }
  const button = label => document.querySelector(`button[aria-label="${label}"]`)
  const brand = () => button('Gå til dagens dato i kalenderen')
  const assertToday = () => {
    assert.match(document.querySelector('.month-nav h2').textContent, /desember 2026/i)
    assert.equal(document.querySelector('.selected-day .day-number').textContent, '15')
    assert.ok(document.querySelector('.selected-day.today'))
    assert.match(document.querySelector('.day-card h2').textContent, /15\. desember 2026/i)
  }

  try {
    await act(async () => { root.render(createElement(App)) })
    assert.equal(brand().type, 'button')
    const todaySummary = document.querySelector('.stay-summary').textContent
    assert.match(todaySummary, /Ingen aktiv turnus i dag/)
    await click([...document.querySelectorAll('.day-tile')].find(element => element.querySelector('.day-number')?.textContent === '16'))
    assert.equal(document.querySelector('.stay-summary').textContent, todaySummary)
    assert.equal(document.querySelector('.day-card').firstElementChild.className.includes('stay-summary'), true)
    await click(button('Forrige måned'))
    assert.equal(document.querySelector('.selected-day .day-number').textContent, '1')
    await click(brand())
    assertToday()

    await click([...document.querySelectorAll('button')].find(element => element.textContent === 'Rediger dag'))
    assert.ok(document.querySelector('.day-edit'))
    await click(brand())
    assertToday()
    assert.equal(document.querySelector('.day-edit'), null)

    await click(button('Innstillinger'))
    assert.ok(document.querySelector('.settings-page'))
    await click(brand())
    assertToday()
    assert.equal(document.querySelector('.settings-page'), null)

    await click(button('Meldinger'))
    await click([...document.querySelectorAll('button')].find(element => element.textContent === 'Rediger'))
    assert.equal(document.querySelector('.chat-action').getAttribute('aria-pressed'), 'true')
    await click(brand())
    assertToday()
    await click(button('Meldinger'))
    assert.equal(document.querySelector('.chat-action').getAttribute('aria-pressed'), 'false')
    await click(brand())

    await act(async () => { authChange('SIGNED_OUT', null) })
    assert.equal(document.querySelector('.stay-summary').textContent, todaySummary)
    await act(async () => { authChange('SIGNED_IN', { user: { id: 'mom', email: 'mamma@visitation.local' } }) })
    assert.equal(document.querySelector('.stay-summary').textContent, todaySummary)
    await act(async () => { authChange('SIGNED_OUT', null) })
    await click(button('Foreldre-innlogging'))
    assert.ok(document.querySelector('[role="dialog"]'))
    await click(brand())
    assert.equal(document.querySelector('[role="dialog"]'), null)
    assertToday()
  } finally {
    await act(async () => { root.unmount() })
  }
})

test('today summary updates at local midnight without changing the selected day', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2026-12-20T22:59:59Z') })
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    assert.match(document.querySelector('.stay-summary').textContent, /I dag er du hos Pappa/)
    await act(async () => { t.mock.timers.tick(1100) })
    assert.match(document.querySelector('.stay-summary').textContent, /Byttedag i dag \(Pappa → Mamma\)/)
    assert.match(document.querySelector('.day-card h2').textContent, /20\. desember 2026/i)
  } finally {
    await act(async () => { root.unmount() })
  }
})

test('explicit data outside the schedule window retains overlays and date markers', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2028-01-01T12:00:00Z') })
  rowsByTable = {
    visitation_days: [{ date: '2028-01-01', status: 'mamma_pappa', note: 'Notat' }],
    vacations: [{ id: 'v', start_date: '2028-01-01', end_date: '2028-01-01', parent: 'pappa', created_at: '2027-01-01' }],
    day_overrides: [{ date: '2028-01-01', override_status: 'mamma' }],
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    const tile = document.querySelector('.selected-day')
    assert.ok(tile.classList.contains('pappa_ferie'))
    assert.ok(tile.classList.contains('holiday'))
    assert.equal(tile.querySelector('.day-label').textContent, 'Ferie')
    assert.equal(tile.querySelector('.day-direction'), null)
    assert.match(document.querySelector('.day-card .status-badge').textContent, /Pappa ferie/)
    assert.ok(document.querySelector('.vacation-badge'))
    assert.ok(document.querySelector('.day-override'))
    assert.match(document.querySelector('.day-note').textContent, /Notat/)
    assert.match(document.querySelector('.day-card .holiday-badge').textContent, /Helligdag/)
    assert.ok([...document.querySelectorAll('.day-tile')].find(item => item.querySelector('.day-number').textContent === '22').classList.contains('birthday-tile'))
  } finally {
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('admin saves only selected days without changing the rotation', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-15T12:00:00Z') })
  const rotation = [...generateAnnualSchedule(2026), ...generateAnnualSchedule(2027)]
  rowsByTable = { visitation_days: structuredClone(rotation) }
  const originalFrom = globalThis.testSupabase.from
  const writes = []
  globalThis.testSupabase.from = table => {
    const query = originalFrom(table)
    query.upsert = async (row, options) => {
      writes.push({ table, row: structuredClone(row), options })
      assert.equal(table, 'visitation_days')
      assert.equal(Array.isArray(row), false)
      rowsByTable.visitation_days = [...rowsByTable.visitation_days.filter(day => day.date !== row.date), row].sort((a, b) => a.date.localeCompare(b.date))
      return { error: null }
    }
    return query
  }
  const root = createRoot(document.getElementById('root'))
  const save = async (day, choice) => {
    await act(async () => { [...document.querySelectorAll('.day-tile')].find(tile => tile.querySelector('.day-number')?.textContent === day).click() })
    await act(async () => { document.querySelector('.day-edit-button').click() })
    await act(async () => { [...document.querySelectorAll('.day-edit .choice')].find(button => button.textContent === choice).click() })
    await act(async () => { document.querySelector('.day-edit').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })) })
  }
  try {
    await act(async () => { root.render(createElement(App)) })
    for (const day of ['15', '16', '17']) await save(day, 'Mamma')
    assert.deepEqual(writes, ['15', '16', '17'].map(day => ({
      table: 'visitation_days', row: { date: `2026-12-${day}`, status: 'mamma', note: null }, options: { onConflict: 'date' },
    })))
    assert.equal(rowsByTable.visitation_days.some(day => day.date === '2026-12-14'), false)
    assert.deepEqual(rowsByTable.visitation_days.filter(day => day.date >= '2026-12-18'), rotation)
    assert.match(document.querySelector('.stay-summary').textContent, /I dag er du hos Mamma.*Neste bytte: fredag.*om 3 dager/)
    for (const [choice, status] of [['Pappa', 'pappa'], ['Byttedag M → P', 'mamma_pappa'], ['Byttedag P → M', 'pappa_mamma'], ['Fjern', 'none']]) {
      await save('17', choice)
      assert.equal(writes.at(-1).row.status, status)
    }
    await save('18', 'Fjern')
    assert.equal(writes.at(-1).row.status, 'none')
    assert.ok(document.querySelector('.selected-day.none'))
    assert.deepEqual(rowsByTable.visitation_days.filter(day => day.date > '2026-12-18'), rotation.filter(day => day.date > '2026-12-18'))
  } finally {
    globalThis.testSupabase.from = originalFrom
    await act(async () => { root.unmount() })
    rowsByTable = {}
  }
})

test('cached layers render before revalidation and fresh rows replace them', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-15T12:00:00Z') })
  const cached = {
    visitation_days: [{ date: '2026-12-15', status: 'mamma', note: 'Lagret' }],
    day_overrides: [{ date: '2026-12-16', override_status: 'pappa' }],
    vacations: [{ id: 'v', start_date: '2026-12-17', end_date: '2026-12-17', parent: 'mamma', created_at: '2026-01-01' }],
    activities: [{ id: 'a', title: 'Fotball', schedule_type: 'single', specific_date: '2026-12-15' }],
  }
  for (const [table, rows] of Object.entries(cached)) writeScheduleCache(table, rows)
  let release
  const gate = new Promise(resolve => { release = resolve })
  const originalFrom = globalThis.testSupabase.from
  globalThis.testSupabase.from = table => {
    const query = originalFrom(table)
    if (table in cached) query.then = resolve => gate.then(() => ({ data: [], error: null })).then(resolve)
    return query
  }
  const root = createRoot(document.getElementById('root'))
  const tile = day => [...document.querySelectorAll('.day-tile')].find(item => item.querySelector('.day-number').textContent === day)
  try {
    await act(async () => { root.render(createElement(App)) })
    assert.ok(tile('15').classList.contains('mamma'))
    assert.ok(tile('15').querySelector('.activity-dot'))
    assert.ok(tile('16').classList.contains('pappa'))
    assert.ok(tile('17').classList.contains('mamma_ferie'))
    assert.match(document.querySelector('.day-card').textContent, /Lagret/)
    await act(async () => { release(); await gate })
    for (const day of ['15', '16', '17']) assert.ok(tile(day).classList.contains('none'))
    assert.equal(tile('15').querySelector('.activity-dot'), null)
    for (const table of Object.keys(cached)) assert.equal(localStorage.getItem(`visitation:cache:${table}:v1`), '[]')
  } finally {
    release()
    globalThis.testSupabase.from = originalFrom
    await act(async () => { root.unmount() })
  }
})

test('realtime deletions clear cached layers immediately and invalidate older fetches', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2026-12-15T12:00:00Z') })
  const cached = {
    visitation_days: [{ date: '2026-12-15', status: 'mamma' }, { date: '2026-12-20', status: 'mamma' }],
    day_overrides: [{ date: '2026-12-16', override_status: 'pappa' }],
    vacations: [{ id: 'v', start_date: '2026-12-17', end_date: '2026-12-17', parent: 'mamma', created_at: '2026-01-01' }],
    activities: [{ id: 'a', title: 'Fotball', schedule_type: 'single', specific_date: '2026-12-15' }],
  }
  for (const [table, rows] of Object.entries(cached)) writeScheduleCache(table, rows)
  let release
  const gate = new Promise(resolve => { release = resolve })
  const originalFrom = globalThis.testSupabase.from
  const originalChannel = globalThis.testSupabase.channel
  const callbacks = {}
  globalThis.testSupabase.from = table => {
    const query = originalFrom(table)
    if (table in cached) query.then = resolve => gate.then(() => ({ data: cached[table], error: null })).then(resolve)
    return query
  }
  globalThis.testSupabase.channel = name => name === 'visitation-changes' ? {
    on(_event, filter, callback) { callbacks[filter.table] = callback; return this },
    subscribe() { return this },
  } : originalChannel(name)
  const root = createRoot(document.getElementById('root'))
  const tile = day => [...document.querySelectorAll('.day-tile')].find(item => item.querySelector('.day-number').textContent === day)
  try {
    await act(async () => { root.render(createElement(App)) })
    await act(async () => {
      callbacks.visitation_days({ table: 'visitation_days', eventType: 'UPDATE', new: { date: '2026-12-15', status: 'pappa' } })
      callbacks.activities({ table: 'activities', eventType: 'INSERT', new: { id: 'b', title: 'Dans', schedule_type: 'single', specific_date: '2026-12-16' } })
    })
    assert.ok(tile('15').classList.contains('pappa'))
    assert.ok(tile('16').querySelector('.activity-dot'))
    assert.equal(JSON.parse(localStorage.getItem('visitation:cache:visitation_days:v1')).find(row => row.date === '2026-12-15').status, 'pappa')
    await act(async () => {
      for (const [table, key, value] of [
        ['visitation_days', 'date', '2026-12-15'], ['visitation_days', 'date', '2026-12-20'],
        ['day_overrides', 'date', '2026-12-16'], ['vacations', 'id', 'v'], ['activities', 'id', 'a'], ['activities', 'id', 'b'],
      ]) callbacks[table]({ table, eventType: 'DELETE', old: { [key]: value } })
      release()
      await gate
    })
    for (const day of ['15', '16', '17']) assert.ok(tile(day).classList.contains('none'))
    assert.ok(tile('20').classList.contains('pappa'))
    assert.equal(tile('15').querySelector('.activity-dot'), null)
    for (const table of Object.keys(cached)) assert.equal(localStorage.getItem(`visitation:cache:${table}:v1`), '[]')
    await act(async () => { root.unmount() })
    globalThis.testSupabase.from = table => {
      const query = originalFrom(table)
      if (table in cached) query.then = () => {}
      return query
    }
    const reloaded = createRoot(document.getElementById('root'))
    try {
      await act(async () => { reloaded.render(createElement(App)) })
      for (const day of ['15', '16', '17']) assert.ok(tile(day).classList.contains('none'))
      assert.ok(tile('20').classList.contains('pappa'))
      assert.equal(tile('15').querySelector('.activity-dot'), null)
    } finally {
      await act(async () => { reloaded.unmount() })
    }
  } finally {
    release()
    globalThis.testSupabase.from = originalFrom
    globalThis.testSupabase.channel = originalChannel
    await act(async () => { root.unmount() })
  }
})
