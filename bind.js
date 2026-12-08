const pick = (o, k) => k.split('.').reduce((a, p) => a?.[p], o)
const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m)

export const cfg = await fetch('api/config').then(r => r.json()).catch(() => ({ texts: {}, features: {}, design: {} }))
document.documentElement.lang = cfg.texts.site?.lang || document.documentElement.lang
export const t = (k, v) => { const s = pick(cfg.texts, k); return typeof s === 'string' ? fill(s, v) : k }
export const on = f => cfg.features[f] !== false

export const bind = (root = document) => {
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t)
  for (const el of root.querySelectorAll('[data-t-ph]')) el.placeholder = t(el.dataset.tPh)
  for (const el of root.querySelectorAll('[data-feature]')) if (!on(el.dataset.feature)) el.remove()
  for (const el of root.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria))
  if (cfg.design.logo) for (const el of root.querySelectorAll('[data-logo]')) el.src = cfg.design.logo
}

if (!document.querySelector('link[href="theme.css"]')) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'theme.css' }))
bind()
