export interface ScrollSpyParams {
  /** Called with the id of the active section (or undefined when there are none). */
  onChange: (id: string | undefined) => void
  /** Reading line, as a fraction of the container height from its top. */
  line?: number
}

/**
 * Svelte action for a scroll container. Tracks which `[data-entry-id]` section is at the
 * reading line: the last section whose top has scrolled past it. At the very bottom the
 * last section wins, so short final entries can become active.
 */
export function scrollSpy(container: HTMLElement, params: ScrollSpyParams) {
  let { onChange, line = 0.2 } = params
  let current: string | undefined
  let frame = 0

  const compute = () => {
    frame = 0
    const sections = container.querySelectorAll<HTMLElement>('[data-entry-id]')
    let active: HTMLElement | undefined = sections[0]
    if (sections.length > 0) {
      const readingLine = container.getBoundingClientRect().top + container.clientHeight * line
      for (const s of sections) {
        if (s.getBoundingClientRect().top > readingLine) break
        active = s
      }
      const atBottom =
        container.scrollTop > 0 &&
        container.scrollTop + container.clientHeight >= container.scrollHeight - 2
      if (atBottom) active = sections[sections.length - 1]
    }
    const id = active?.dataset.entryId
    if (id !== current) {
      current = id
      onChange(id)
    }
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(compute)
  }

  container.addEventListener('scroll', schedule, { passive: true })
  // Content changes (entries added/removed, edit mode, text growing) move sections.
  const resize = new ResizeObserver(schedule)
  resize.observe(container)
  for (const child of container.children) resize.observe(child)
  const mutations = new MutationObserver(schedule)
  mutations.observe(container, { childList: true, subtree: true })
  schedule()

  return {
    update(next: ScrollSpyParams) {
      ;({ onChange, line = 0.2 } = next)
      schedule()
    },
    destroy() {
      container.removeEventListener('scroll', schedule)
      resize.disconnect()
      mutations.disconnect()
      cancelAnimationFrame(frame)
    },
  }
}
