import { useEffect } from 'react'

// In a single-page app the browser never reloads, so nothing tells a screen
// reader the page changed — the title stays put and focus stays wherever it
// was. Each page calls this with its own name to fix both halves: the document
// title updates, and the new name is written into the polite live region that
// App renders, which announces the navigation without stealing focus.
export function usePageTitle(title) {
  useEffect(() => {
    document.title = `${title} · Personal Finance`
    const announcer = document.getElementById('route-announcer')
    if (announcer) announcer.textContent = `${title} page`
  }, [title])
}
