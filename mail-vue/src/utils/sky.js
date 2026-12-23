// Which sky the panorama shows. Light theme: dawn, day or dusk by the local
// clock. Dark theme always reads as night (tokens.css), whatever this says.
export function skyFor(date = new Date()) {
  const h = date.getHours()
  if (h >= 5 && h < 9) return 'dawn'
  if (h >= 9 && h < 17) return 'day'
  return 'dusk'
}

export function startSky() {
  const apply = () => { document.documentElement.dataset.sky = skyFor() }
  apply()
  // Ten minutes is fine-grained enough for a sky; a tab left open overnight
  // also catches up as soon as it is looked at.
  setInterval(apply, 10 * 60 * 1000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) apply() })
}
