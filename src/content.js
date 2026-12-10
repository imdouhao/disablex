(() => {
  'use strict'

  const HOME_PATHS = new Set(['/', '/home'])
  const HIDDEN_CLASS = 'dx-hide-for-you'
  const SWITCH_DEBOUNCE_MS = 250

  let frameQueued = false
  let retryTimer = null
  let lastSwitchAttempt = 0
  let hiddenTarget = null

  function isHomePage() {
    const path = location.pathname.replace(/\/+$/, '') || '/'
    return HOME_PATHS.has(path)
  }

  /**
   * Locate the Home timeline's For You and Following tabs.
   *
   * New UI (xweb, rolled out Dec 2026): buttons marked with data-pinned-timeline.
   * Old UI (rweb): the only tablist inside a nav; the first tab is For You and
   * the second is Following, regardless of the UI language.
   */
  function findTimelineTabs() {
    const forYou = document.querySelector('[role="tab"][data-pinned-timeline="for-you"]')
    const following = document.querySelector('[role="tab"][data-pinned-timeline="following"]')
    if (forYou && following) {
      return { forYou, following, legacy: false }
    }

    // New UI fallback if the data attributes change: on /home the page header's
    // tablist holds For You and Following as its first two tabs.
    const homeTabs = document.querySelector('header[data-page-header] [role="tablist"]')
    if (homeTabs) {
      const tabs = homeTabs.querySelectorAll('[role="tab"]')
      if (tabs.length >= 2) {
        return { forYou: tabs[0], following: tabs[1], legacy: false }
      }
    }

    for (const tablist of document.querySelectorAll('nav div[role="tablist"]')) {
      const tabs = tablist.querySelectorAll('[role="tab"]')
      if (tabs.length >= 2) {
        return { forYou: tabs[0], following: tabs[1], legacy: true }
      }
    }

    return null
  }

  function hideTarget(tab, legacy) {
    // Old UI wraps each tab in a presentation div; hide the wrapper so its
    // underline and spacing go away too. New UI tabs are the visual unit.
    return legacy ? tab.closest('[role="presentation"]') || tab.parentElement || tab : tab
  }

  function hideForYou(tab, legacy) {
    const target = hideTarget(tab, legacy)
    if (target === hiddenTarget) return
    restore()
    target.classList.add(HIDDEN_CLASS)
    target.setAttribute('aria-hidden', 'true')
    hiddenTarget = target
  }

  function restore() {
    if (hiddenTarget == null) return
    hiddenTarget.classList.remove(HIDDEN_CLASS)
    hiddenTarget.removeAttribute('aria-hidden')
    hiddenTarget = null
  }

  function enforce() {
    frameQueued = false

    if (!isHomePage()) {
      restore()
      return
    }

    const tabs = findTimelineTabs()
    if (tabs == null) {
      // The tab bar is replaced when pinned Lists load, so drop our reference
      // while it is missing and re-apply once it renders again.
      restore()
      return
    }

    hideForYou(tabs.forYou, tabs.legacy)

    if (tabs.forYou.getAttribute('aria-selected') !== 'true') return

    const now = Date.now()
    const elapsed = now - lastSwitchAttempt
    if (elapsed < SWITCH_DEBOUNCE_MS) {
      // Retry once the debounce window has passed instead of dropping the
      // switch, since no further mutation may arrive to trigger us again.
      if (retryTimer == null) {
        retryTimer = setTimeout(() => {
          retryTimer = null
          schedule()
        }, SWITCH_DEBOUNCE_MS - elapsed)
      }
      return
    }
    lastSwitchAttempt = now
    tabs.following.click()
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
    attributeFilter: ['aria-selected', 'data-active'],
  })

  window.addEventListener('popstate', schedule)
  window.addEventListener('pageshow', schedule)

  schedule()
})()
