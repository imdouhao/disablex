(() => {
  'use strict'

  const HOME_PATHS = new Set(['/', '/home'])
  const HIDDEN_CLASS = 'dx-hide-for-you'
  const SWITCH_DEBOUNCE_MS = 250

  let frameQueued = false
  let retryTimer = null
  let lastSwitchAttempt = 0
  let hiddenWrapper = null

  function isHomePage() {
    const path = location.pathname.replace(/\/+$/, '') || '/'
    return HOME_PATHS.has(path)
  }

  /*
   * X renders the Home timeline tabs as the only tablist inside a nav:
   *   div[role="tablist"] > div > [role="tab"]   (For You)
   *                        > div > [role="tab"]   (Following)
   *
   * The first tab is always For You and the second is always Following,
   * regardless of the UI language. Never match on tab text.
   */
  function findTimelineTabs() {
    for (const tablist of document.querySelectorAll('nav div[role="tablist"]')) {
      const tabs = tablist.querySelectorAll('[role="tab"]')
      if (tabs.length >= 2) {
        return { forYou: tabs[0], following: tabs[1] }
      }
    }
    return null
  }

  function tabWrapper(tab) {
    return tab.closest('[role="presentation"]') || tab.parentElement || tab
  }

  function hideForYou(tab) {
    const wrapper = tabWrapper(tab)
    if (wrapper === hiddenWrapper) return
    restore()
    wrapper.classList.add(HIDDEN_CLASS)
    wrapper.setAttribute('aria-hidden', 'true')
    hiddenWrapper = wrapper
  }

  function restore() {
    if (hiddenWrapper == null) return
    hiddenWrapper.classList.remove(HIDDEN_CLASS)
    hiddenWrapper.removeAttribute('aria-hidden')
    hiddenWrapper = null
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

    hideForYou(tabs.forYou)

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
    attributeFilter: ['aria-selected'],
  })

  window.addEventListener('popstate', schedule)
  window.addEventListener('pageshow', schedule)

  schedule()
})()
