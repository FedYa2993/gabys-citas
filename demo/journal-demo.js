(() => {
const realFetch = window.fetch.bind(window)
const loaded = realFetch('data.json').then(r => r.json())
const pad = n => String(n).padStart(2, '0')
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const wdOf = d => { const w = d.getDay(); return w === 0 ? 7 : w }
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const NAMES = ['Lucía Moreno', 'Carmen Ruiz', 'Elena Parra', 'Marta Vidal', 'Paula Reyes', 'Laura Fuentes', 'Ana López', 'Sofía Navarro', 'Cristina Molina', 'Nuria Torres', 'Alba Gris', 'Irene Gil', 'Clara Herrero', 'Sara Ortega', 'Marina Cano', 'Emma Castro']
const SRCS = ['facebook', 'facebook', 'link', 'link', 'bot', 'admin', 'phone', 'bot']
const STATUS = { new: 'Nueva', confirmed: 'Confirmada', done: 'Realizada', noshow: 'No presentada', cancelled: 'Cancelada' }
let cache

const build = D => {
  const now = Date.now()
  const t = new Date()
  const r = rng(hash(ymd(t)))
  const pick = a => a[Math.floor(r() * a.length)]
  const svcs = D.salon.categories.flatMap(c => c.services)
  const rows = []
  let id = 1
  for (let off = -7; off <= 6; off++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + off)
    const day = ymd(d)
    for (const m of D.salon.masters) {
      const wins = D.hours[m.id]?.[wdOf(d)] || []
      if (!wins.length) continue
      const mine = svcs.filter(s => s.masters.includes(m.id))
      const used = []
      const count = off < 0 ? 2 + Math.floor(r() * 2) : 1 + Math.floor(r() * 2)
      for (let k = 0; k < count; k++) {
        const sv = pick(mine)
        for (let tries = 0; tries < 8; tries++) {
          const w = pick(wins)
          if (w[1] - w[0] < sv.min) continue
          const s = w[0] + 30 * Math.floor(r() * ((w[1] - w[0] - sv.min) / 30 + 1))
          if (used.some(([a, b]) => s < b && s + sv.min > a)) continue
          used.push([s, s + sv.min])
          const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, s).getTime()
          const end = start + sv.min * 6e4
          const p = r()
          const status = end < now ? (p < .78 ? 'done' : p < .88 ? 'noshow' : 'cancelled') : (p < .5 ? 'confirmed' : 'new')
          const rating = null
          const ni = Math.floor(r() * NAMES.length)
          rows.push({ id: id++, start_at: start, end_at: end, name: NAMES[ni], phone: `+34600${100 + ni * 7}${100 + ni * 13}`, status, src: pick(SRCS), rating, bot: r() < .3 ? 1 : 0, service: sv.name, price: sv.price, min: sv.min, master: m.name, master_id: m.id, day, time: `${pad(Math.floor(s / 60))}:${pad(s % 60)}`, statusEs: STATUS[status] })
          break
        }
      }
    }
  }
  const done = {}
  for (const x of rows) if (x.status === 'done') done[x.phone] = (done[x.phone] || 0) + 1
  for (const x of rows) x.visits = done[x.phone] || 0
  return rows.sort((a, b) => b.start_at - a.start_at)
}

const filt = (rows, q) => rows.filter(x => (!q.get('from') || x.day >= q.get('from')) && (!q.get('to') || x.day <= q.get('to')) && (!q.get('master') || x.master_id === +q.get('master')) && (!q.get('status') || x.status === q.get('status')) && (!q.get('q') || (x.name + x.phone).toLowerCase().includes(q.get('q').toLowerCase())))
const priceNum = p => { const m = /\d+/.exec(String(p)); return m ? +m[0] : 0 }
const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`
const dmy = d => d.split('-').reverse().join('/')

const csv = rows => '\ufeff' + [['#', 'Fecha', 'Hora', 'Profesional', 'Servicio', 'Minutos', 'Precio, €', 'Clienta', 'Teléfono', 'Estado', 'Origen', 'Bot conectado', 'Valoración'].map(cell).join(';'), ...rows.slice().reverse().map(r => [r.id, dmy(r.day), r.time, r.master, r.service, r.min, r.price, r.name, r.phone, r.statusEs, r.src, r.bot ? 'sí' : 'no'].map(cell).join(';'))].join('\r\n')

window.fetch = async (url, opts) => {
  const u = String(url)
  if (!u.startsWith('api/journal')) return realFetch(url, opts)
  const D = await loaded
  cache ||= build(D)
  const q = new URL(u, location.href).searchParams
  return new Response(JSON.stringify({ rows: filt(cache, q), masters: D.salon.masters }), { headers: { 'content-type': 'application/json' } })
}

document.addEventListener('click', async e => {
  const a = e.target.closest('#csv')
  if (!a) return
  e.preventDefault()
  const D = await loaded
  cache ||= build(D)
  const q = new URL(a.getAttribute('href'), location.href).searchParams
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv(filt(cache, q))], { type: 'text/csv;charset=utf-8' }))
  link.download = 'reservas-demo.csv'
  link.click()
})
})()
