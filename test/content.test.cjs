'use strict'

const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const assert = require('node:assert/strict')
const { JSDOM } = require('jsdom')

const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8')

const LEGACY_HTML = `<!doctype html><html><body><main><nav><div role="tablist">
  <div role="presentation"><div role="tab" aria-selected="true"><span>For You</span></div></div>
  <div role="presentation"><div role="tab" aria-selected="false"><span>Following</span></div></div>
</div></nav></main></body></html>`

const XWEB_HTML = `<!doctype html><html><body><main><div>
  <header data-page-header><div role="tablist">
    <button type="button" role="tab" data-pinned-timeline="for-you" aria-selected="true"><span>For You</span></button>
    <button type="button" role="tab" data-pinned-timeline="following" aria-selected="false"><span>Following</span></button>
  </div></header>
</div></main></body></html>`

const GENERIC_HTML = `<!doctype html><html><body><main><div class="random-a1b2"><section class="unknown">
  <div role="tablist">
    <button type="button" role="tab" aria-selected="true"><span>For You</span></button>
    <button type="button" role="tab" aria-selected="false"><span>Following</span></button>
  </div>
</section></div></main></body></html>`

const OUTSIDE_MAIN_HTML = `<!doctype html><html><body><div id="app"><div role="tablist">
  <button type="button" role="tab" aria-selected="true"><span>For You</span></button>
  <button type="button" role="tab" aria-selected="false"><span>Following</span></button>
</div></div></body></html>`

const PINNED_HTML = `<!doctype html><html><body><main><div role="tablist">
  <button type="button" role="tab" aria-selected="true"><span>For You</span></button>
  <button type="button" role="tab" aria-selected="false"><span>Following</span></button>
  <button type="button" role="tab" aria-selected="false"><span>Tech</span></button>
</div></main></body></html>`

const DATA_ACTIVE_HTML = `<!doctype html><html><body><main><div role="tablist">
  <button type="button" role="tab" data-active=""><span>For You</span></button>
  <button type="button" role="tab"><span>Following</span></button>
</div></main></body></html>`

const TABINDEX_HTML = `<!doctype html><html><body><main><div role="tablist">
  <button type="button" role="tab" tabindex="0"><span>For You</span></button>
  <button type="button" role="tab" tabindex="-1"><span>Following</span></button>
</div></main></body></html>`

const FOLLOWING_SELECTED_HTML = `<!doctype html><html><body><main><nav><div role="tablist">
  <div role="presentation"><div role="tab" aria-selected="false"><span>For You</span></div></div>
  <div role="presentation"><div role="tab" aria-selected="true"><span>Following</span></div></div>
</div></nav></main></body></html>`

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function wireTabs(window) {
  const tabs = [...window.document.querySelectorAll('[role="tab"]')]
  const usesActive = tabs.some((tab) => tab.hasAttribute('data-active'))
  const usesTabindex = tabs.some((tab) => tab.hasAttribute('tabindex'))

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      window.__clicks += 1
      for (const candidateTab of tabs) {
        const on = candidateTab === tab
        candidateTab.setAttribute('aria-selected', String(on))
        if (usesActive) {
          if (on) candidateTab.setAttribute('data-active', '')
          else candidateTab.removeAttribute('data-active')
        }
        if (usesTabindex) {
          candidateTab.setAttribute('tabindex', on ? '0' : '-1')
        }
      }
    })
  }
}

function setup(html, url = 'https://x.com/home') {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true, runScripts: 'outside-only' })
  dom.window.__clicks = 0
  wireTabs(dom.window)
  return dom
}

async function start(t, html, url) {
  const dom = setup(html, url)
  t.after(() => dom.window.close())
  dom.window.eval(code)
  await sleep(150)
  return dom
}

function tabsOf(dom) {
  return [...dom.window.document.querySelectorAll('[role="tab"]')]
}

function selected(dom) {
  return tabsOf(dom).map((tab) => tab.getAttribute('aria-selected') === 'true')
}

function hiddenElement(dom) {
  return dom.window.document.querySelector('[data-dx-hide]')
}

test('rweb: hides the wrapper and switches to Following', async (t) => {
  const dom = await start(t, LEGACY_HTML)
  const hidden = hiddenElement(dom)
  assert.ok(hidden, 'For You should be hidden')
  assert.equal(hidden.getAttribute('role'), 'presentation')
  assert.deepEqual(selected(dom), [false, true])
  assert.equal(dom.window.__clicks, 1)
})

test('rweb: switches back when X reselects For You', async (t) => {
  const dom = await start(t, LEGACY_HTML)
  const tabs = tabsOf(dom)
  tabs[0].setAttribute('aria-selected', 'true')
  tabs[1].setAttribute('aria-selected', 'false')

  await sleep(500)
  assert.deepEqual(selected(dom), [false, true])
  assert.equal(dom.window.__clicks, 2)
})

test('xweb: hides the tab button and switches to Following', async (t) => {
  const dom = await start(t, XWEB_HTML)
  const hidden = hiddenElement(dom)
  assert.ok(hidden)
  assert.equal(hidden.getAttribute('data-pinned-timeline'), 'for-you')
  assert.deepEqual(selected(dom), [false, true])
})

test('xweb: recovers after the tab bar is replaced', async (t) => {
  const dom = await start(t, XWEB_HTML)
  const document = dom.window.document
  const oldHeader = document.querySelector('header')
  const newHeader = oldHeader.cloneNode(true)

  for (const node of newHeader.querySelectorAll('[data-dx-hide]')) {
    node.removeAttribute('data-dx-hide')
  }
  const newTabs = [...newHeader.querySelectorAll('[role="tab"]')]
  newTabs[0].setAttribute('aria-selected', 'true')
  newTabs[1].setAttribute('aria-selected', 'false')

  oldHeader.replaceWith(newHeader)
  wireTabs(dom.window)
  await sleep(200)

  assert.ok(hiddenElement(dom))
  assert.deepEqual(selected(dom), [false, true])
})

test('generic: works with unknown attributes, classes and containers', async (t) => {
  const dom = await start(t, GENERIC_HTML)
  assert.ok(hiddenElement(dom))
  assert.deepEqual(selected(dom), [false, true])
})

test('generic: finds a tab bar outside <main>', async (t) => {
  const dom = await start(t, OUTSIDE_MAIN_HTML)
  assert.ok(hiddenElement(dom))
  assert.deepEqual(selected(dom), [false, true])
})

test('generic: with pinned timeline tabs, uses the first two', async (t) => {
  const dom = await start(t, PINNED_HTML)
  const tabs = tabsOf(dom)
  assert.ok(hiddenElement(dom))
  assert.equal(hiddenElement(dom), tabs[0])
  assert.deepEqual(selected(dom), [false, true, false])
})

test('selection: data-active only', async (t) => {
  const dom = await start(t, DATA_ACTIVE_HTML)
  assert.ok(hiddenElement(dom))
  assert.deepEqual(selected(dom), [false, true])
})

test('selection: tabindex only', async (t) => {
  const dom = await start(t, TABINDEX_HTML)
  assert.ok(hiddenElement(dom))
  assert.deepEqual(selected(dom), [false, true])
})

test('does not click when Following is already selected', async (t) => {
  const dom = await start(t, FOLLOWING_SELECTED_HTML)
  assert.ok(hiddenElement(dom))
  assert.deepEqual(selected(dom), [false, true])
  assert.equal(dom.window.__clicks, 0)
})

test('non-English labels do not matter', async (t) => {
  const html = XWEB_HTML.replace('For You', 'Para ti').replace('Following', 'Siguiendo')
  const dom = await start(t, html)
  assert.ok(hiddenElement(dom))
  assert.deepEqual(selected(dom), [false, true])
})

test('does nothing outside /home', async (t) => {
  const dom = await start(t, XWEB_HTML, 'https://x.com/explore')
  assert.equal(hiddenElement(dom), null)
  assert.deepEqual(selected(dom), [true, false])
  assert.equal(dom.window.__clicks, 0)
})

test('removes hiding when leaving Home', async (t) => {
  const dom = await start(t, LEGACY_HTML)
  assert.ok(hiddenElement(dom))

  dom.reconfigure({ url: 'https://x.com/explore' })
  dom.window.dispatchEvent(new dom.window.Event('popstate'))
  await sleep(150)

  assert.equal(hiddenElement(dom), null)
})