import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { createServer } from 'vite'

let server
let dom
let App
let authChange
let rowsByTable = {}

before(async () => {
  process.env.TZ = 'Europe/Oslo'
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' })
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.localStorage = dom.window.localStorage
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  dom.window.HTMLElement.prototype.scrollTo = () => {}
  localStorage.setItem('familie-pin', '1234')

  const query = {
    select() { return this }, order() { return this }, limit() { return this },
    range() { return this }, update() { return this }, eq() { return this },
    gte() { return this }, lte() { return this }, maybeSingle() { return Promise.resolve({ data: null, error: null }) },
    then(resolve) { return Promise.resolve({ data: [], count: 0, error: null }).then(resolve) },
  }
  const channel = { on() { return this }, subscribe() { return this } }
  globalThis.testSupabase = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'admin', email: 'pappa@visitation.local' } } }, error: null }),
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
    activities: [{ id: 'a', title: 'Svømming', schedule_type: 'single', specific_date: '2027-01-22' }],
  }
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(App)) })
    const tile = document.querySelector('.selected-day')
    assert.ok(tile.classList.contains('pappa_ferie'))
    assert.ok(tile.querySelector(':scope > svg.birthday-icon'))
    assert.ok(tile.querySelector('.activity-dot'))
    assert.equal(tile.querySelector('.note-dot'), null)
    assert.match(tile.getAttribute('aria-label'), /Bursdag/)
    const card = document.querySelector('.day-card')
    assert.match(card.textContent, /Byttedag/)
    assert.match(card.textContent, /Ferie hos Pappa/)
    assert.match(card.textContent, /Svømming/)
    assert.match(card.textContent, /Ta med gave/)
    assert.match(card.querySelector('.birthday-badge').textContent, /Bursdag/)
    const birthday = [...document.querySelectorAll('.upcoming')].find(item => item.querySelector('.birthday-badge'))
    assert.match(birthday.textContent, /22\. januar 2027/)
    assert.ok(birthday.querySelector('.birthday-badge svg'))
    await act(async () => { [...document.querySelectorAll('.day-tile')].find(item => item.querySelector('.day-number').textContent === '21').click() })
    assert.equal(document.querySelector('.day-card .birthday-badge'), null)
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

after(async () => {
  await server?.close()
  dom?.window.close()
  delete globalThis.testSupabase
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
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
    assert.match(todaySummary, /I dag er du hos Mamma/)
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
