import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { act, createElement } from 'react'
import { createServer } from 'vite'

let server, dom, PackingChecklist, createRoot, rows, callbacks, deferredSave

before(async () => {
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  ;({ createRoot } = await import('react-dom/client'))
  globalThis.testPackingSupabase = {
    from(table) {
      let action = 'select', payload, filter
      const query = {
        select() { return this }, order() { return this },
        eq(key, value) { filter = [key, value]; return this },
        upsert(value) { action = 'upsert'; payload = value; return this },
        insert(value) { action = 'insert'; payload = value; return this },
        update(value) { action = 'update'; payload = value; return this },
        delete() { action = 'delete'; return this },
        then(resolve, reject) {
          if (action === 'upsert' && deferredSave) return deferredSave.then(resolve, reject)
          if (action === 'upsert') {
            rows[table] = rows[table].filter(row => row.item_id !== payload.item_id || row.swap_date !== payload.swap_date)
            rows[table].push(payload)
          }
          if (action === 'insert') rows[table].push({ id: 'new', active: true, ...payload })
          const affected = rows[table].filter(row => filter && row[filter[0]] === filter[1])
          if (action === 'delete') rows[table] = rows[table].filter(row => row[filter[0]] !== filter[1])
          if (action === 'update') affected.forEach(row => Object.assign(row, payload))
          const data = action === 'select' ? rows[table].filter(row => !filter || row[filter[0]] === filter[1]).map(row => ({ ...row })) : affected.map(row => ({ ...row }))
          return Promise.resolve({ data, error: null }).then(resolve, reject)
        },
      }
      return query
    },
    channel() {
      return {
        on(_event, filter, callback) { callbacks[filter.table] = callback; return this },
        subscribe() { return this },
      }
    },
    removeChannel() {},
  }
  server = await createServer({
    server: { middlewareMode: true }, appType: 'custom',
    plugins: [{
      name: 'packing-test-supabase', enforce: 'pre',
      resolveId(source) { if (source.endsWith('/lib/supabase.js')) return '\0packing-test-supabase' },
      load(id) { if (id === '\0packing-test-supabase') return 'export const supabase = globalThis.testPackingSupabase' },
    }],
  })
  ;({ default: PackingChecklist } = await server.ssrLoadModule('/src/components/PackingChecklist.jsx'))
})

after(async () => {
  await server?.close()
  dom?.window.close()
  delete globalThis.testPackingSupabase
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
})

test('anonymous checklist toggles optimistically, rolls back failures, and refreshes on realtime', async () => {
  rows = {
    packing_items: [{ id: 'a', label: 'Lader', active: true, locked: true, swap_date: null, sort_order: 0 }],
    packing_checks: [],
  }
  callbacks = {}
  const root = createRoot(document.getElementById('root'))
  const render = (date, open = true) => createElement(PackingChecklist, { key: date, targetDate: date, selectedIsSwap: open, isAdmin: false })
  try {
    await act(async () => { root.render(render('2026-12-21')) })
    assert.ok(document.querySelector('.packing-form'))
    assert.equal(document.querySelector('.packing-delete'), null)
    assert.ok(document.querySelector('.packing-lock'))
    let resolveSave
    deferredSave = new Promise(resolve => { resolveSave = resolve })
    await act(async () => { document.querySelector('.packing-item input').click() })
    assert.equal(document.querySelector('.packing-item input').checked, true)
    assert.match(document.querySelector('.packing-progress').textContent, /1 \/ 1/)
    await act(async () => { resolveSave({ error: { message: 'nettverksfeil' } }); await deferredSave })
    deferredSave = null
    assert.equal(document.querySelector('.packing-item input').checked, false)
    assert.match(document.querySelector('[role=alert]').textContent, /nettverksfeil/)
    await act(async () => { document.querySelector('.packing-item input').click() })
    assert.equal(rows.packing_checks[0].swap_date, '2026-12-21')
    await act(async () => { root.render(render('2027-01-01')) })
    assert.equal(document.querySelector('.packing-item input').checked, false)
    assert.match(document.querySelector('.packing-progress').textContent, /0 \/ 1/)
    rows.packing_checks.push({ swap_date: '2027-01-01', item_id: 'a', checked: true })
    await act(async () => { callbacks.packing_checks(); await new Promise(resolve => setTimeout(resolve, 300)) })
    assert.equal(document.querySelector('.packing-item input').checked, true)
    await act(async () => { root.render(render('2026-12-21', false)) })
    assert.equal(document.querySelector('.packing-heading').getAttribute('aria-expanded'), 'false')
    assert.match(document.querySelector('.packing-progress').textContent, /1 \/ 1/)
  } finally {
    deferredSave = null
    await act(async () => { root.unmount() })
  }
})

test('a non-admin can add and delete one-off items', async () => {
  rows = { packing_items: [], packing_checks: [] }
  callbacks = {}
  const root = createRoot(document.getElementById('root'))
  dom.window.confirm = () => true
  try {
    await act(async () => { root.render(createElement(PackingChecklist, { targetDate: '2026-12-21', selectedIsSwap: true, isAdmin: false })) })
    assert.match(document.querySelector('.packing-content').textContent, /Ingen ting i pakkelisten ennå/)
    assert.match(document.querySelector('.packing-progress').textContent, /0 \/ 0/)
    const input = document.querySelector('.packing-form input')
    await act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, 'Fotballsko')
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
    await act(async () => { document.querySelector('.packing-form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })) })
    assert.equal(rows.packing_items[0].label, 'Fotballsko')
    assert.equal(rows.packing_items[0].locked, false)
    assert.equal(rows.packing_items[0].swap_date, '2026-12-21')
    assert.match(document.querySelector('.packing-item').textContent, /Fotballsko/)
    await act(async () => { document.querySelector('.packing-delete').click() })
    assert.equal(rows.packing_items.length, 0)
    assert.equal(document.querySelector('.packing-item'), null)
  } finally {
    await act(async () => { root.unmount() })
  }
})

test('admin can lock, unlock for the current handover, and delete a locked item', async () => {
  rows = {
    packing_items: [{ id: 'a', label: 'Sekk', active: true, locked: false, swap_date: '2026-12-18', sort_order: 0 }],
    packing_checks: [],
  }
  callbacks = {}
  const root = createRoot(document.getElementById('root'))
  const render = (date, isAdmin) => createElement(PackingChecklist, { key: date, targetDate: date, selectedIsSwap: true, isAdmin })
  dom.window.confirm = () => true
  try {
    await act(async () => { root.render(render('2026-12-18', true)) })
    await act(async () => { document.querySelector('[aria-label="Lås Sekk"]').click() })
    assert.equal(rows.packing_items[0].locked, true)
    assert.equal(rows.packing_items[0].swap_date, null)
    await act(async () => { root.render(render('2026-12-21', false)) })
    assert.ok(document.querySelector('.packing-lock'))
    assert.equal(document.querySelector('.packing-delete'), null)
    await act(async () => { root.render(render('2026-12-21', true)) })
    await act(async () => { document.querySelector('[aria-label="Lås opp Sekk"]').click() })
    assert.equal(rows.packing_items[0].locked, false)
    assert.equal(rows.packing_items[0].swap_date, '2026-12-21')
    await act(async () => { root.render(render('2026-12-18', true)) })
    assert.equal(document.querySelector('.packing-item'), null)
    await act(async () => { root.render(render('2026-12-21', true)) })
    await act(async () => { document.querySelector('[aria-label="Lås Sekk"]').click() })
    await act(async () => { document.querySelector('.packing-delete').click() })
    assert.equal(rows.packing_items.length, 0)
  } finally {
    await act(async () => { root.unmount() })
  }
})

test('adding is disabled when there is no target handover', async () => {
  rows = { packing_items: [], packing_checks: [] }
  callbacks = {}
  const root = createRoot(document.getElementById('root'))
  try {
    await act(async () => { root.render(createElement(PackingChecklist, { targetDate: null, selectedIsSwap: true, isAdmin: false })) })
    assert.equal(document.querySelector('.packing-form button').disabled, true)
  } finally {
    await act(async () => { root.unmount() })
  }
})
