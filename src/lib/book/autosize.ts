/** Svelte action: grow a textarea with its content. */
export function autosize(node: HTMLTextAreaElement) {
  const resize = () => {
    node.style.height = 'auto'
    node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`
  }
  resize()
  node.addEventListener('input', resize)
  return { destroy: () => node.removeEventListener('input', resize) }
}
