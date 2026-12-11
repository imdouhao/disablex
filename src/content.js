(() => {
  'use strict'

  const HOME_PATHS = new Set(['/', '/home'])
  const HIDE_ATTR = 'data-dx-hide'
  const SWITCH_DEBOUNCE_MS = 250
  const MAX_SWITCH_ATTEMPTS = 5

  const DEBUG = (() => {
    try {
      return localStorage.getItem('dxDebug') === '1'
    } catch {
      return false
    }
  })()

  let frameQueued = false
  let retryTimer = null
  let lastSwitchAttempt = 0
  let switchAttempts = 0
  let lastForYouTab = null
  let hiddenTarget = null
  let lastMissingLog = 0

  function debug(...args) {
    if (DEBUG) console.debug('[Disable X]', ...args)
  }

  function isHomePage() {
    const path = location.pathname.replace(/\/+$/, '') || '/'
    return HOME_PATHS.has(path)
  }

  /**
   * Selection is tracked through accessibility attributes first. X's own
   * internal attributes are only a tertiary fallback.
   */
  function isSelected(tab) {
    if (tab.getAttribute('aria-selected') === 'true') return true
    const active = tab.getAttribute('data-active')
    if (active !== null && active !== 'false') return true
    return tab.getAttribute('tabindex') === '0'
  }

  function tabsIn(tablist) {
    if (tablist.closest('[role="dialog"], [role="menu"]')) return null
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'))
    return tabs.length >= 2 ? tabs : null
  }

  function candidate(tabs, tablist, strategy) {
    return { forYou: tabs[0], following: tabs[1], tablist, strategy }
  }

  /**
   * Find the Home timeline's tab bar using the most stable signals available.
   *
   * 1. X's explicit timeline markers (fast path, never required).
   * 2. The first tablist in <main> with at least two tabs.
   * 3. Any other tablist on /home with at least two tabs.
   *
   * Only ARIA roles and DOM order are required: the first tab is For You and
   * the second is Following in every X UI and language so far.
   */
  function findTimelineTabs() {
    const markedForYou = document.querySelector('[role="tab"][data-pinned-timeline="for-you"]')
    const markedFollowing = document.querySelector('[role="tab"][data-pinned-timeline="following"]')
    if (markedForYou && markedFollowing) {
      const tablist = markedForYou.closest('[role="tablist"]')
      if (tablist) {
        return candidate([markedForYou, markedFollowing], tablist, 'markers')
      }
    }

    let firstMainCandidate = null
    for (const tablist of document.querySelectorAll('main [role="tablist"]')) {
      const tabs = tabsIn(tablist)
      if (tabs == null) continue

      const found = candidate(tabs, tablist, 'main')
      if (tabs.some(isSelected)) return found
      firstMainCandidate ??= found
    }
    if (firstMainCandidate) return firstMainCandidate

    for (const tablist of document.querySelectorAll('[role="tablist"]')) {
      const tabs = tabsIn(tablist)
      if (tabs == null) continue
      if (tabs.some(isSelected)) {
        return candidate(tabs, tablist, 'fallback')
      }
    }

    return null
  }

  function hideNodeFor(tab, tablist) {
    // Hide the tab's direct child of the tablist: a button in the new UI, or
    // the presentation wrapper in the old UI. This keeps spacing/underline gone.
    let node = tab
    while (node.parentElement && node.parentElement !== tablist) {
      node = node.parentElement
    }
    return node
  }

  function hideForYou(tabs) {
    const target = hideNodeFor(tabs.forYou, tabs.tablist)
    if (target === hiddenTarget) return
    restore()
    target.setAttribute(HIDE_ATTR, '')
    hiddenTarget = target
  }

  function restore() {
    if (hiddenTarget == null) return
    if (hiddenTarget.isConnected) hiddenTarget.removeAttribute(HIDE_ATTR)
    hiddenTarget = null
  }

  function scheduleRetry(delay) {
    if (retryTimer != null) return
    retryTimer = setTimeout(() => {
      retryTimer = null
      schedule()
    }, delay)
  }

  function maybeSwitch(tabs) {
    const forYouSelected = isSelected(tabs.forYou)
    const followingSelected = isSelected(tabs.following)

    if (!forYouSelected || followingSelected) {
      switchAttempts = 0
      return
    }

    if (switchAttempts >= MAX_SWITCH_ATTEMPTS) return
    if (tabs.following.getAttribute('aria-disabled') === 'true' || tabs.following.hasAttribute('disabled')) return

    const now = Date.now()
    const elapsed = now - lastSwitchAttempt
    if (elapsed < SWITCH_DEBOUNCE_MS) {
      scheduleRetry(SWITCH_DEBOUNCE_MS - elapsed)
      return
    }

    lastSwitchAttempt = now
    switchAttempts += 1
    tabs.following.click()
    debug('clicked Following', { strategy: tabs.strategy, attempt: switchAttempts })

    if (switchAttempts < MAX_SWITCH_ATTEMPTS) {
      scheduleRetry(SWITCH_DEBOUNCE_MS * 2)
    }
  }

  function tabsSummary(tabs) {
    return Array.from(tabs.tablist.querySelectorAll('[role="tab"]')).map((tab) => ({
      text: (tab.textContent || '').trim().slice(0, 40),
      selected: isSelected(tab),
    }))
  }

  function logMissing() {
    const now = Date.now()
    if (now - lastMissingLog < 5000) return
    lastMissingLog = now

    const tablists = Array.from(document.querySelectorAll('[role="tablist"]')).map((tablist) => ({
      inMain: Boolean(tablist.closest('main')),
      inDialog: Boolean(tablist.closest('[role="dialog"], [role="menu"]')),
      tabs: Array.from(tablist.querySelectorAll('[role="tab"]')).map((tab) =>
        (tab.textContent || '').trim().slice(0, 30),
      ),
      html: tablist.outerHTML.slice(0, 300),
    }))

    debug('no timeline tabs found', { path: location.pathname, tablists })
  }

  function enforce() {
    frameQueued = false

    if (!isHomePage()) {
      restore()
      switchAttempts = 0
      lastForYouTab = null
      return
    }

    const tabs = findTimelineTabs()
    if (tabs == null) {
      restore()
      lastForYouTab = null
      if (DEBUG) logMissing()
      return
    }

    if (tabs.forYou !== lastForYouTab) {
      lastForYouTab = tabs.forYou
      switchAttempts = 0
      lastSwitchAttempt = 0
      debug('matched tabs', { strategy: tabs.strategy, tabs: tabsSummary(tabs) })
    }

    hideForYou(tabs)
    maybeSwitch(tabs)
  }

  function schedule() {
    if (frameQueued) return
    frameQueued = true
    requestAnimationFrame(enforce)
  }

  const observer = new MutationObserver(schedule)
  observer.observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-selected', 'data-active', 'tabindex'],
  })

  window.addEventListener('popstate', schedule)
  window.addEventListener('pageshow', schedule)

  schedule()
})()