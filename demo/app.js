import { t, cfg, on } from '../bind.js'

const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const pr = v => /^\d+([.,]\d+)?$/.test(String(v ?? '').trim()) ? v + ' €' : v
const pad = n => String(n).padStart(2, '0')
const st = { salon: null, cat: null, svc: null, mstr: 0, day: null, slot: null, days: [], note: '', booked: null }
const IDS = ['step-svc', 'step-dt', 'step-form', 'step-ok']

const api = async (u, body) => {
  try {
    const r = await fetch(u, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined)
    return { status: r.status, data: await r.json().catch(() => null) }
  } catch { return { status: 0, data: null } }
}

const HU = cfg.texts.site?.hUnit || 'h', MU = cfg.texts.site?.mUnit || 'min'
const dur = m => m >= 60 ? `${Math.floor(m / 60)} ${HU}${m % 60 ? ` ${m % 60} ${MU}` : ''}` : `${m} ${MU}`
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const LANG = cfg.texts.site?.lang || 'es'
const long = s => parse(s).toLocaleDateString(LANG, { weekday: 'long', day: 'numeric', month: 'long' })
const clock = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
const mname = id => st.salon.masters.find(m => m.id === id)?.name || ''

const setStep = n => {
  IDS.forEach((id, i) => $(id)?.classList.toggle('act', i + 1 === n))
  document.body.dataset.step = n
  document.querySelectorAll('#steps span').forEach(s => { const k = +s.dataset.s; s.classList.toggle('on', k === n); s.classList.toggle('past', k < n) })
  $('steps').style.display = n === 4 ? 'none' : ''
  window.scrollTo({ top: 0 })
}
const goSvc = () => setStep(1)
const goDt = () => setStep(2)

const init = async () => {
  const { data } = await api('api/salon')
  if (!data) { $('list').innerHTML = `<p class="hint">${esc(t('site.loadFail'))}</p>`; return }
  st.salon = data
  st.cat = data.categories[0]?.id
  document.title = `${data.name} — ${t('site.title')}`
  const tc = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  if (tc) document.getElementById('theme-color').content = tc
  const [head, ...rest] = data.name.split(/\s+/)
  $('brand').textContent = data.brand || head
  $('brand-sub').textContent = data.brandSub || rest.join(' ')
  $('ig').href = 'https://facebook.com/gabysstudiotorrevieja'
  $('where').textContent = [data.city, data.hours].filter(Boolean).join(' · ')
  if ($('gal')) $('gal').innerHTML = data.photos.map(p => `<img src="${esc(p)}" alt="" loading="lazy">`).join('')
  $('f').innerHTML = `${esc(data.address)}<br>${esc(data.hours)}<br><a href="https://facebook.com/gabysstudiotorrevieja" target="_blank" rel="noopener">Facebook</a>`
  $('perks').innerHTML = (cfg.texts.site?.perks || []).map(x => `<li>${esc(x)}</li>`).join('')
  renderChips()
  renderList()
  document.body.dataset.step = 1
}

const renderChips = () => {
  $('chips').innerHTML = st.salon.categories.map(c => `<button type="button" class="chip${c.id === st.cat ? ' on' : ''}" data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('')
}
$('chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; st.cat = b.dataset.c; renderChips(); renderList() }

const renderList = () => {
  const c = st.salon.categories.find(x => x.id === st.cat)
  $('list').innerHTML = c.services.map(s => `<button type="button" class="svc" data-s="${s.id}"><b>${esc(s.name)}</b><small>${dur(s.min)}</small><span class="pr">${esc(pr(s.price))}</span></button>`).join('')
}
$('list').onclick = e => { const b = e.target.closest('.svc'); if (b) selSvc(+b.dataset.s) }

const selSvc = async id => {
  st.svc = st.salon.categories.flatMap(c => c.services).find(s => s.id === id)
  st.mstr = 0; st.day = null; st.slot = null; st.note = ''
  $('chosen').innerHTML = `<b>${esc(st.svc.name)}</b><span>${dur(st.svc.min)} · ${esc(pr(st.svc.price))}</span>`
  renderMasters()
  setStep(2)
  await loadSlots()
}

const renderMasters = () => {
  const list = st.salon.masters.filter(m => st.svc.masters.includes(m.id))
  const one = (id, name, ch) => `<button type="button" class="m${st.mstr === id ? ' on' : ''}" data-m="${id}"><span class="av">${esc(ch)}</span><span>${esc(name)}</span></button>`
  $('mstrs').innerHTML = one(0, t('site.anyMaster'), '✦') + list.map(m => one(m.id, m.name, m.name[0])).join('')
}
$('mstrs').onclick = async e => { const b = e.target.closest('.m'); if (!b) return; st.mstr = +b.dataset.m; st.day = null; st.note = ''; renderMasters(); await loadSlots() }

const loadSlots = async () => {
  $('slots').innerHTML = `<p class="none">${esc(t('site.searching'))}</p>`
  const q = `api/slots?service=${st.svc.id}&day=${ymd(new Date())}&days=14${st.mstr ? `&master=${st.mstr}` : ''}`
  const { data } = await api(q)
  st.days = data || []
  if (!st.day) st.day = st.days.find(d => d.slots.length)?.day || null
  renderCal()
  renderSlots()
}

const renderCal = () => {
  $('cal').innerHTML = st.days.map(d => {
    const dt = parse(d.day)
    const has = d.slots.length > 0
    return `<button type="button" class="d${d.day === st.day ? ' on' : ''}${has ? '' : ' off'}" data-d="${d.day}"${has ? '' : ' disabled'}><small>${dt.toLocaleDateString(LANG, { weekday: 'short' })}</small><b>${dt.getDate()}</b></button>`
  }).join('')
  $('cal').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' })
}
$('cal').onclick = e => { const b = e.target.closest('.d'); if (!b || b.disabled) return; st.day = b.dataset.d; st.note = ''; renderCal(); renderSlots() }

const renderSlots = () => {
  const d = st.days.find(x => x.day === st.day)
  const note = st.note ? `<p class="none err">${esc(st.note)}</p>` : ''
  if (!d) { $('slots').innerHTML = `${note}<p class="none">${esc(t('site.noSlotsHint'))}</p>`; return }
  $('slots').innerHTML = note + d.slots.map(s => `<button type="button" class="t" data-t="${s.min}">${esc(s.time)}</button>`).join('')
}
$('slots').onclick = e => {
  const b = e.target.closest('.t'); if (!b) return
  st.slot = st.days.find(x => x.day === st.day).slots.find(s => s.min === +b.dataset.t)
  renderSum()
  $('err').textContent = ''
  setStep(3)
}

const who = () => st.mstr || st.slot.masters[0]

const renderSum = () => {
  $('sum').innerHTML = `<b>${esc(st.svc.name)}</b><span>${esc(long(st.day))}, ${esc(st.slot.time)}</span><span>${esc(t('site.master'))}: ${esc(mname(who()))} · ${dur(st.svc.min)} · ${esc(pr(st.svc.price))}</span>`
}

$('book-f').onsubmit = async e => {
  e.preventDefault()
  const name = $('n').value.trim(), phone = $('p').value.trim()
  $('n').classList.toggle('bad', name.length < 2)
  $('p').classList.toggle('bad', phone.replace(/\D/g, '').length < 7)
  if (name.length < 2) return void ($('err').textContent = t('site.errName'))
  if (phone.replace(/\D/g, '').length < 7) return void ($('err').textContent = t('site.errPhone'))
  $('err').textContent = ''
  $('go').disabled = true
  const src = (new URLSearchParams(location.search).get('src') || 'link').replace(/[^\w-]/g, '').slice(0, 30) || 'link'
  const { status, data } = await api('api/book', { service: st.svc.id, master: who(), day: st.day, min: st.slot.min, name, phone, src })
  $('go').disabled = false
  if (status === 409) { st.note = t('site.taken'); setStep(2); return loadSlots() }
  if (!data?.id) return void ($('err').textContent = t('site.errGeneric'))
  st.booked = { id: data.id, master: who(), day: st.day, slot: st.slot, svc: st.svc }
  $('ok-d').innerHTML = `<b>${esc(st.svc.name)}</b><span>${esc(long(st.day))}, ${esc(st.slot.time)}</span><span>${esc(t('site.master'))}: ${esc(mname(st.booked.master))}</span><span>${esc(st.salon.address)}</span>`
  $('bot-c').innerHTML = data.bot
    ? `<a class="btn tg wide" href="${esc(data.bot)}" target="_blank" rel="noopener">${esc(t('site.connectBot'))}</a>`
    : `<button class="btn wide" type="button" disabled>${esc(t('site.botOff'))}</button>`
  setStep(4)
}

$('ics').onclick = () => {
  const b = st.booked
  const t0 = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
  const s = parse(b.day); s.setMinutes(b.slot.min)
  const e = new Date(s.getTime() + b.svc.min * 6e4)
  const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${st.salon.name}//${LANG.toUpperCase()}`, 'BEGIN:VEVENT', `UID:${'salon'}-${b.id}@${location.host}`, `DTSTAMP:${t0(new Date())}`, `DTSTART:${t0(s)}`, `DTEND:${t0(e)}`, `SUMMARY:${b.svc.name} · ${st.salon.name}`, `LOCATION:${st.salon.address}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }))
  a.download = 'reserva.ics'
  a.click()
}

$('back-svc').onclick = goSvc
$('back-dt').onclick = goDt
$('again').onclick = () => location.reload()

if (on('booking')) init()
