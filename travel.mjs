// Travel Q&A module: safely reuses the unlocked inbox key & bound webhook
// with strict payload isolation (never sends health/cycle/diary data) and
// questionId-based deduplication + encrypted reply decryption.
const $ = id => document.getElementById(id)
const dialog = $('travel'), input = $('trText'), threads = $('trThread')
const uid = () => crypto.randomUUID()
const bytes = new TextEncoder()
const sessionSlot = 'travel392.v3'
const POLL_INTERVAL_MS = 8000
const POLL_MAX_MS = 180000
const thread = () => ({id:uid(), draft:'', turns:[]})
let revision = 0, pollTimer = null, pollStarted = 0
let state, owner, cacheKey, webhookUrl, allowed = false, generation = 0, writes = Promise.resolve()
const current = () => state.threads[state.index]
const validWebhook = url => {
  if (typeof url !== 'string' || !url.trim()) return ''
  try {
    const u = new URL(url.trim())
    if (u.protocol === 'https:') return u.href
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return u.href
    return ''
  } catch { return '' }
}
const currentWebhook = () => validWebhook(typeof getWebhook === 'function' ? getWebhook() : '')
const identity = () => INBOX_DATA && !pendingLink && !document.hidden &&
  localStorage.getItem('inboxKey') === inboxKey && inboxKey
const valid = token => token === generation && owner && identity() === owner && webhookUrl === currentWebhook()
const status = message => { $('trStatus').textContent = message }
const binding = () => ({name:'AES-GCM', additionalData:bytes.encode(JSON.stringify([sessionSlot, webhookUrl]))})

function stopPoll(){
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
  pollStarted = 0
}
function save(){
  if (!state || !cacheKey) return
  const original = webhookUrl, aad = binding(), key = cacheKey
  const content = bytes.encode(JSON.stringify(state)), token = generation
  writes = writes.then(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = await crypto.subtle.encrypt({...aad, iv}, key, content)
    if (currentWebhook() !== original) return
    sessionStorage.setItem(sessionSlot, JSON.stringify([[...iv], [...new Uint8Array(ct)]]))
  }).catch(() => { if (token === generation) status('无法保存，草稿仅保留在当前页面') })
}
function lock(){
  generation++
  stopPoll()
  if (dialog.open) dialog.close()
  owner = cacheKey = state = webhookUrl = null
  allowed = false
  input.value = ''
  threads.replaceChildren()
  $('trLog').replaceChildren()
  status('')
}
addEventListener('travel-lock', lock)
addEventListener('pagehide', lock)
document.addEventListener('visibilitychange', () => { if (document.hidden) lock() })
addEventListener('storage', e => { if (!e.key || ['inboxKey', WEBHOOK_KEY].includes(e.key)) lock() })

function fit(){
  dialog.style.setProperty('--trH', (window.visualViewport?.height || innerHeight) + 'px')
  dialog.style.setProperty('--trY', (window.visualViewport?.offsetTop || 0) + 'px')
}
window.visualViewport?.addEventListener('resize', fit)
window.visualViewport?.addEventListener('scroll', fit)

function card(label, body, mine){
  const article = document.createElement('article'), small = document.createElement('small')
  if (mine) article.className = 'mine'
  small.textContent = label
  article.append(small, document.createTextNode(body))
  $('trLog').append(article)
  return article
}
function render(){
  if (!state) return
  const t = current()
  threads.replaceChildren(...state.threads.map((_, i) => new Option('对话 ' + (i + 1), i)))
  threads.selectedIndex = state.index
  $('trLog').replaceChildren()
  t.turns.forEach((q, i) => {
    const item = card('第 ' + (i + 1) + ' 问 · ' + q.status, q.text, true)
    if (q.status === '待确认') {
      const retry = document.createElement('button')
      retry.type = 'button'
      retry.textContent = '重试原问题'
      retry.onclick = () => send(q)
      item.append(document.createElement('br'), retry)
    }
    if (q.answer) {
      card('噜噜回复 · ' + q.answer.title, [q.answer.body, q.answer.tip].filter(Boolean).join('\n'), false)
    }
  })
  $('trIdeas').hidden = !!t.turns.length
  input.value = t.draft
  const busy = t.turns.some(q => q.status === '发送中')
  $('trSend').disabled = busy
  input.placeholder = t.turns.length ? '接着问，或告诉噜噜哪里要改…' : '想去哪儿？写下你的问题…'
  const waiting = t.turns.some(q => q.status === '待回复')
  if (!allowed) {
    status('请先在设置中绑定同步通道，草稿已保留在本标签页。')
  } else if (waiting && pollTimer) {
    status('噜噜正在联系旅行规划师，通常 45–90 秒，回复会自动刷新。')
  } else {
    status('发送即同意仅分享本条旅行需求，请勿填写健康或隐私信息。')
  }
  const scroll = $('trScroll')
  scroll.scrollTop = scroll.scrollHeight - scroll.clientHeight > 44 ? scroll.scrollHeight : 0
}
function matches(a, t, q){
  return a?.type === 'travel_chat' && a.conversationId === t.id && a.questionId === q.id && a.parentId === q.parent
}
function applyReplies(replies){
  if (!Array.isArray(replies) || !state) return false
  let updated = false
  for (const t of state.threads) for (const q of t.turns) {
    if (q.answer) continue
    const reply = replies.find(a =>
      matches(a, t, q) &&
      typeof a.title === 'string' && a.title.trim() && a.title.length <= 200 &&
      typeof a.body === 'string' && a.body.trim() && a.body.length <= 5000 &&
      (a.tip == null || (typeof a.tip === 'string' && a.tip.length <= 5000))
    )
    if (reply) {
      q.answer = {title: reply.title.trim(), body: reply.body.trim(), tip: (reply.tip || '').trim()}
      q.status = '已回复'
      updated = true
    }
  }
  return updated
}
function hasPending(){
  return !!state?.threads.some(t => t.turns.some(q => q.status === '待回复' && !q.answer))
}
function startPoll(){
  stopPoll()
  if (!hasPending()) return
  pollStarted = Date.now()
  pollTimer = setInterval(() => {
    if (!dialog.open || !hasPending() || Date.now() - pollStarted >= POLL_MAX_MS) {
      stopPoll()
      if (dialog.open && hasPending()) status('回复可能还在打包路上，稍等半分钟点「刷新」即可查看。')
      return
    }
    refresh(true)
  }, POLL_INTERVAL_MS)
}
async function refresh(silent = false){
  const token = generation
  if (!valid(token)) return lock()
  const request = ++revision
  allowed = !!webhookUrl
  try {
    const box = await readLatest('agent_inbox.enc.json')
    if (!valid(token) || request !== revision) return
    const data = await privateData.open(box, owner, 'raw')
    if (!valid(token) || request !== revision) return
    const gotNew = applyReplies(data.travelReplies)
    if (gotNew) save()
    if (!hasPending()) stopPoll()
    render()
    if (gotNew) status('收到噜噜的旅行建议啦！')
  } catch {
    if (!valid(token) || request !== revision) return
    if (!silent) status('暂时无法拉取回复，草稿已保留。联网后点刷新。')
  }
}
async function openChat(){
  if (!identity()) {
    lock()
    showToast('请先在「今天」的顾问回复解锁，再来提问')
    switchTab('today')
    jumpTo('inboxBox')
    return
  }
  if (!valid(generation)) lock()
  if (!state) {
    const token = ++generation
    owner = identity()
    webhookUrl = currentWebhook()
    allowed = !!webhookUrl
    const raw = Uint8Array.from(atob(owner.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
    await writes
    let restored
    try {
      const [iv, ct] = JSON.parse(sessionStorage.getItem(sessionSlot))
      restored = JSON.parse(new TextDecoder().decode(
        await crypto.subtle.decrypt({...binding(), iv: new Uint8Array(iv)}, key, new Uint8Array(ct))
      ))
      for (const t of restored.threads) for (const q of t.turns) if (q.status === '发送中') q.status = '待确认'
    } catch { restored = null }
    if (!valid(token)) return
    cacheKey = key
    state = restored || {index: 0, threads: [thread()]}
    if (INBOX_DATA?.travelReplies) applyReplies(INBOX_DATA.travelReplies)
  }
  fit()
  dialog.showModal()
  render()
  if (hasPending()) startPoll()
  refresh(true)
}
async function send(retry){
  const token = generation
  if (!valid(token)) return lock()
  const t = current(), text = (retry ? retry.text : t.draft.trim()), last = t.turns.at(-1)
  if (!text) return status('先写下想问的事吧')
  if (text.length > 800) return status('单条旅行问题请控制在 800 字以内')
  if (!allowed) return status('请先在设置中绑定同步通道，草稿已保留。')
  if (!navigator.onLine) return status('当前离线，未发送。联网后再试，草稿已保留。')
  if (t.turns.some(q => q.status === '发送中')) return
  if (!retry && last?.status === '待确认') return status('上一问尚未确认，请先刷新或重试原问题。')
  const q = retry || {id: uid(), parent: last?.id || null, text}
  if (q.answer || (retry && q.status !== '待确认')) return
  if (!retry) { t.turns.push(q); t.draft = '' }
  q.status = '发送中'
  save()
  render()
  // Strict travel-only payload: never attach health, diary, cycle, or location data.
  const payload = {
    type: 'travel_chat',
    conversationId: t.id,
    questionId: q.id,
    parentId: q.parent,
    text,
    sentAt: new Date().toISOString()
  }
  try {
    const res = await postWebhook(payload)
    if (!valid(token)) return
    if (!res?.ok) throw new Error(res?.reason || 'send_failed')
    if (!q.answer) q.status = '待回复'
  } catch {
    if (!q.answer) q.status = '待确认'
  }
  if (!valid(token)) return
  save()
  if (t === current()) {
    render()
    if (q.status === '待确认') {
      status('未确认收到，已保留原问题。可刷新或用同一编号重试。')
    } else if (q.status === '待回复') {
      startPoll()
      status('已发送给噜噜，通常 45–90 秒后自动刷新回复。')
    }
  }
}
document.querySelectorAll('.travel-link').forEach(b => b.onclick = openChat)
$('trClose').onclick = () => { stopPoll(); dialog.close() }
$('trRefresh').onclick = () => refresh(false)
$('trSend').onclick = () => send()
input.oninput = () => { if (!state) return; current().draft = input.value; save() }
$('trIdeas').onclick = e => {
  if (e.target.tagName !== 'BUTTON' || !state) return
  input.value = (input.value + e.target.textContent).slice(0, 800)
  input.oninput()
  input.focus()
}
threads.onchange = () => { if (!state) return; state.index = threads.selectedIndex; save(); render() }
$('trNew').onclick = () => {
  if (!state) return
  state.index = state.threads.push(thread()) - 1
  save()
  render()
  input.focus()
}
