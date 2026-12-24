import { normalizeContact } from '../booking.js';
import { icon } from './icons.js';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const demo = local && new URLSearchParams(location.search).has('demo');
const titles = { bookings: 'Заявки', clients: 'Клиенты', dogs: 'Собаки' };
const labels = { new: 'Новая', contacted: 'В работе', closed: 'Закрыта' };
const filters = { all: 'Все', new: 'Новые', contacted: 'В работе', closed: 'Закрытые' };
const singular = { clients: 'клиента', dogs: 'собаку' };
const date = (value, options) => new Date(value).toLocaleString('ru-RU', options);
const time = { hour: '2-digit', minute: '2-digit' };
const day = { day: 'numeric', month: 'short' };
const mobile = matchMedia('(max-width: 900px)');
const pageSize = 50;
let data, preview, selected, editing, timer;
let tab = 'bookings', filter = 'all', page = 0, busy = false;
let setup = false;
let expiresAt = 0, expiryTimer;

for (const el of document.querySelectorAll('[data-brand]')) {
  el.append($('#logo').content.cloneNode(true));
}
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
}
$('#preview').hidden = !local;
$('#demo').hidden = !demo;

function notice(message) {
  const box = $('#editor').open ? $('#formError') : $('#notice');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { box.hidden = true; }, 4200);
}

async function request(action, payload = {}, { restore = false } = {}) {
  const response = await fetch('/api/trainer', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }), cache: 'no-store', signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401) {
    if (action !== 'login') lock();
    if (restore) return null;
    throw new Error(action === 'login' ? 'Проверьте пароль.' : 'Сеанс завершён. Войдите снова.');
  }
  if (response.status === 404 && (action === 'save' || action === 'link')) {
    const record = payload.table === 'bookings' ? 'Заявка' : 'Карточка';
    throw new Error(record + ' больше недоступна. Обновите список.');
  }
  if (response.status === 422) throw new Error('Проверьте введённые данные. Новый пароль должен отличаться от временного.');
  if (response.status === 409) throw new Error('Проверьте контакт клиента и обновите список.');
  if (response.status === 429) throw new Error('Слишком много попыток. Попробуйте позже.');
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Сервер кабинета недоступен. Попробуйте позже.');
  }
  return response.json();
}

async function perform(task, getFocus) {
  if (busy) return;
  const previous = document.activeElement;
  busy = true;
  $('#workspace').inert = $('#login').inert = $('#editForm').inert = true;
  document.body.classList.add('pending');
  try {
    await task();
  } catch (error) {
    const message = error instanceof TypeError || error.name === 'TimeoutError'
      ? 'Не удалось получить ответ сервера. Проверьте соединение.' : error.message;
    if ($('#gate').hidden) notice(message);
    else $('#loginError').textContent = message;
  } finally {
    busy = false;
    $('#workspace').inert = $('#login').inert = $('#editForm').inert = false;
    document.body.classList.remove('pending');
    checkExpiry();
    if (!$('#gate').hidden && ((setup && !$('#loginError').textContent) || previous?.id === 'logout')) {
      $('#password').focus();
    } else {
      (getFocus?.() || previous)?.focus({ preventScroll: true });
    }
  }
}

function lock() {
  clearTimeout(expiryTimer);
  expiresAt = 0;
  data = selected = null;
  closeEditor();
  for (const id of ['#rows', '#detail', '#filters', '#badge', '#pageRange']) $(id).replaceChildren();
  $('#pagination').hidden = true;
  $('#search').value = '';
  $('#search').dataset.previous = '';
  $('#workspace').hidden = true;
  $('#gate').hidden = false;
  $('#notice').hidden = true;
  $('#loginError').textContent = '';
  $('#password').type = 'password';
  $('#password').value = '';
  setSetup(false);
  $('#reveal').setAttribute('aria-pressed', 'false');
  $('#reveal').setAttribute('aria-label', 'Показать пароль');
}

function checkExpiry() {
  if (!busy && expiresAt && Date.now() >= expiresAt) {
    lock();
    $('#loginError').textContent = 'Сеанс завершён. Войдите снова.';
  }
}
document.addEventListener('visibilitychange', checkExpiry);
window.addEventListener('pageshow', event => { if (event.persisted && !demo) location.reload(); });

function setSetup(active) {
  setup = active;
  $('#setupFields').hidden = !active;
  for (const id of ['#nextPassword', '#confirmPassword']) {
    $(id).disabled = !active;
    $(id).required = active;
    $(id).value = '';
  }
  $('#loginSubmit span').textContent = active ? 'Сохранить пароль и войти' : 'Войти';
}

function openWorkspace(records) {
  data = records;
  clearTimeout(expiryTimer);
  expiresAt = !demo && Number.isFinite(records.expiresAt) ? records.expiresAt * 1000 : 0;
  if (expiresAt) expiryTimer = setTimeout(checkExpiry, Math.max(0, expiresAt - Date.now()));
  $('#gate').hidden = true;
  $('#workspace').hidden = false;
  navigate('bookings');
}

$('#reveal').onclick = () => {
  const show = $('#password').type === 'password';
  $('#password').type = show ? 'text' : 'password';
  $('#reveal').setAttribute('aria-pressed', String(show));
  $('#reveal').setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
};
$('#login').onsubmit = event => {
  event.preventDefault();
  perform(async () => {
    $('#loginError').textContent = '';
    const password = $('#password').value;
    const nextPassword = $('#nextPassword').value;
    if (setup && (nextPassword !== $('#confirmPassword').value || nextPassword.trim().length < 12 ||
        new TextEncoder().encode(nextPassword).length > 72 || nextPassword === password)) {
      $('#loginError').textContent = 'Пароли должны совпадать, отличаться от временного и содержать не менее 12 символов (до 72 байт).';
      return;
    }
    $('#password').value = '';
    const result = await request('login', { password, ...(setup ? { nextPassword } : {}) });
    if (result.setup) {
      setSetup(true);
      return;
    }
    setSetup(false);
    openWorkspace(await request('load'));
  });
};
$('#logout').onclick = () => {
  if (!canLeave()) return;
  if (demo) return location.replace(location.pathname);
  lock();
  perform(async () => {
    try { await request('logout'); }
    catch { $('#loginError').textContent = 'Не удалось подтвердить выход. Закройте браузер на общем устройстве.'; }
  });
};
$('#refresh').onclick = () => {
  if (!canLeave()) return;
  perform(async () => {
    if (!demo) data = await request('load');
    render();
    notice('Данные обновлены');
  });
};

function dirty() {
  const notes = $('#notes');
  return notes && notes.defaultValue !== notes.value;
}
function canLeave() {
  return !dirty() || confirm('Выйти без сохранения заметки?');
}
function formValues() {
  return Object.fromEntries(new FormData($('#editForm')));
}
function editorDirty() {
  return $('#editor').open && JSON.stringify(formValues()) !== editing.initialValues;
}
function closeEditor() {
  $('#editor').close();
  $('#editForm').replaceChildren();
  editing = null;
}
function cancelEditor() {
  if (busy || (editorDirty() && !confirm('Закрыть карточку без сохранения изменений?'))) return;
  closeEditor();
}
window.addEventListener('beforeunload', event => {
  if (dirty() || editorDirty()) {
    event.preventDefault();
    event.returnValue = true;
  }
});

function navigate(next, id) {
  tab = next;
  selected = id;
  filter = 'all';
  page = 0;
  $('#search').value = '';
  $('#search').dataset.previous = '';
  $('#list').scrollTop = 0;
  $('#workspace').classList.toggle('viewing', Boolean(id));
  render();
  if (id) $('#list [aria-current]')?.scrollIntoView({ block: 'nearest' });
  if (mobile.matches) window.scrollTo(0, 0);
}

function selectedCard() {
  return mobile.matches && !$('#workspace').classList.contains('viewing')
    ? $('#list [aria-current]') || $('#search')
    : $('#detail');
}

function results() {
  const q = $('#search').value.trim().toLowerCase();
  return data[tab].filter(row => {
    if (filter !== 'all' && row.status !== filter) return false;
    if (!q) return true;
    return [row.name, row.contact, row.service, row.location, row.dog, row.details, row.notes,
      row.note, ...(row.tasks || []), owner(row)?.name, ...dogs(row).map(d => d.name)]
      .join(' ').toLowerCase().includes(q);
  });
}
const owner = row => data.clients.find(c => c.id === row.client_id);
const dogs = row => data.dogs.filter(d => d.client_id === row.id);
const current = () => data?.[tab].find(r => r.id === selected);

function rowButton(row) {
  const { name, id, service, location, status, created_at } = row;
  const today = new Date().toDateString() === new Date(created_at).toDateString();
  const sub = tab === 'bookings' ? service.split(' (')[0] : tab === 'clients' ? row.contact : row.details;
  const extra = tab === 'bookings' ? location.split(' (')[0] :
    tab === 'clients' ? dogs(row).map(d => d.name).join(', ') : owner(row)?.name;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  return `<button class="row" data-id="${escape(id)}" ${id === selected ? 'aria-current="true"' : ''}>
    <span class="avatar tone${name.charCodeAt(0) % 5}">${tab === 'dogs' ? icon('paw') : escape(initials)}</span>
    <span class="summary"><strong>${escape(name)}</strong><span>${escape(sub)}</span>
      <small>${escape(extra)}</small></span>
    <span class="meta"><time>${date(created_at, today ? time : day)}</time>
      ${status ? `<span class="status ${status}">${labels[status]}</span>` : ''}</span>
  </button>`;
}

function render() {
  const bookings = tab === 'bookings';
  $('#today').textContent = date(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' });
  $('#title').textContent = titles[tab];
  $('#badge').textContent = data.bookings.filter(b => b.status === 'new').length || '';
  for (const button of document.querySelectorAll('[data-tab]')) {
    button.setAttribute('aria-pressed', String(tab === button.dataset.tab));
    if (tab === button.dataset.tab) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  $('#filters').hidden = !bookings;
  $('#filters').innerHTML = Object.entries(filters).map(([key, text]) =>
    `<button data-filter="${key}" aria-pressed="${filter === key}">${text}
      <span>${data.bookings.filter(b => key === 'all' || b.status === key).length}</span></button>`).join('');
  $('#add').hidden = bookings;
  $('#add').innerHTML = icon('plus') + 'Добавить ' + singular[tab];
  $('#search').placeholder = tab === 'dogs' ? 'Кличка или владелец' : 'Имя, контакт или кличка';
  const rows = results();
  const index = rows.findIndex(row => row.id === selected);
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  page = index < 0 ? Math.min(page, lastPage) : Math.floor(index / pageSize);
  const start = page * pageSize;
  const visible = rows.slice(start, start + pageSize);
  if (index < 0) {
    selected = visible[0]?.id;
    $('#workspace').classList.remove('viewing');
  }
  $('#pagination').hidden = lastPage === 0;
  $('#pageRange').textContent = rows.length ? `${start + 1}–${start + visible.length} из ${rows.length}` : '';
  $('#previousPage').disabled = page === 0;
  $('#nextPage').disabled = page === lastPage;
  $('#rows').innerHTML = visible.map(rowButton).join('') || `<div class="empty">${icon('search')}
    ${data[tab].length ? 'Ничего не найдено' : 'Здесь пока нет записей'}
    ${filter !== 'all' || $('#search').value ? '<button data-action="reset">Сбросить фильтры</button>' : ''}</div>`;
  renderDetail();
}

function relation(target, record, label = record.name) {
  return `<button class="relation" data-target="${target}" data-id="${escape(record.id)}">
    ${icon(target === 'dogs' ? 'paw' : target === 'clients' ? 'people' : 'inbox')}
    <span>${escape(label)}</span>${icon('enter')}</button>`;
}

function field(title, text, symbol) {
  return `<div class="field">${icon(symbol)}<div><h3>${title}</h3>${escape(text || 'Не указано')}</div></div>`;
}
function bookingInfo(row) {
  return `<div class="facts">
      ${field('Услуга', row.service, 'inbox')}${field('Место', row.location, 'pin')}
      ${field('Собака', row.dog, 'paw')}
    </div>
    ${row.tasks.length ? `<h3>Цели занятий</h3><div class="tags">${row.tasks.map(t => `<span>${escape(t)}</span>`).join('')}</div>` : ''}
    ${row.note ? `<h3>Сообщение клиента</h3><p class="message">${escape(row.note)}</p>` : ''}
    ${owner(row) ? relation('clients', owner(row), 'Клиент · ' + owner(row).name) :
      `<button class="primary" data-action="link">${icon('userPlus')}Добавить в клиенты</button>`}`;
}

function profileInfo(row) {
  if (tab === 'dogs') return `${field('О собаке', row.details, 'paw')}
    <h3>Владелец</h3>${owner(row) ? relation('clients', owner(row)) : 'Не найден'}`;
  const requests = data.bookings.filter(b => b.client_id === row.id);
  return `<h3>Собаки</h3>${dogs(row).map(d => relation('dogs', d)).join('')}
    <button class="secondary" data-action="dog">${icon('plus')}Добавить собаку</button>
    ${requests.length ? '<h3>Заявки</h3>' : ''}
    ${requests.map(b => relation('bookings', b, date(b.created_at, day) + ' · ' + b.service)).join('')}`;
}

function renderDetail() {
  const row = current();
  if (!row) {
    $('#detail').innerHTML = `<div class="empty">${icon('inbox')}Выберите запись из списка</div>`;
    return;
  }
  const contact = row.contact || owner(row)?.contact;
  const value = contact && normalizeContact(contact);
  const href = value?.startsWith('@') ? 'https://t.me/' + value.slice(1) : 'tel:' + value;
  const link = value && !demo ? `<a href="${href}"${href.startsWith('https://') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escape(contact)}</a>` : escape(contact);
  $('#detail').innerHTML = `
    <button class="back" data-action="back">${icon('back')}К списку</button>
    <div class="detailTop">
      <span>${icon('calendar')}${date(row.created_at, { ...day, year: 'numeric', ...time })}
        ${row.lang ? ' · ' + escape(row.lang.toUpperCase()) : ''}</span>
      ${row.status ? `<label class="picker status ${row.status}">
        <select id="status" aria-label="Статус заявки">${Object.entries(labels).map(([key, label]) =>
          `<option value="${key}" ${row.status === key ? 'selected' : ''}>${label}</option>`).join('')}</select>${icon('down')}</label>` :
        `<button class="secondary" data-action="edit">${icon('edit')}Изменить</button>`}
    </div>
    <h2>${escape(row.name)}</h2>
    ${contact ? `<div class="contact">${icon(contact.startsWith('@') ? 'send' : 'people')}${link}
      <button class="icon" data-action="copy" aria-label="Скопировать контакт">${icon('copy')}</button></div>` : ''}
    <div class="info">${row.status ? bookingInfo(row) : profileInfo(row)}</div>
    <label class="noteLabel" for="notes">${icon('notes')}Заметки тренера</label>
    <textarea id="notes" rows="3" maxlength="3000" placeholder="Добавьте заметку для себя…"></textarea>
    <button class="primary save" data-action="save" hidden>Сохранить заметку</button>`;
  $('#notes').defaultValue = row.notes;
  $('#notes').oninput = () => { $('.save').hidden = !dirty(); };
  $('#detail').scrollTop = 0;
}

async function update(change) {
  if (demo) return preview.previewUpdate(data, change);
  const result = await request(change.action || 'save', change);
  const rows = data[change.table];
  if (change.id) Object.assign(rows.find(r => r.id === change.id), result.row);
  else rows.unshift(result.row);
  if (result.client && !owner(result.row)) data.clients.unshift(result.client);
  return result.row;
}

function edit(table, row = {}, clientId = row.client_id) {
  const dog = table === 'dogs';
  if (dog && !data.clients.length) return notice('Сначала добавьте владельца в разделе «Клиенты».');
  $('#editForm').innerHTML = `
    <div class="detailTop"><h2 id="formTitle">${row.id ? 'Изменить' : 'Добавить'} ${singular[table]}</h2>
      <button type="button" class="icon" aria-label="Закрыть" data-action="cancel">${icon('cross')}</button></div>
    <label>${dog ? 'Кличка' : 'Имя'}<input name="name" maxlength="100" required value="${escape(row.name)}"></label>
    ${dog ? `<label>Владелец<select name="client_id" required><option value="">Выберите владельца</option>
       ${data.clients.map(c => `<option value="${escape(c.id)}" ${clientId === c.id ? 'selected' : ''}>
       ${escape(c.name)} · ${escape(c.contact)}</option>`).join('')}</select></label>
       <label>Порода, возраст и другие сведения<input name="details" maxlength="200" value="${escape(row.details)}"></label>` :
       `<label>Телефон или @имя в Telegram<input name="contact" maxlength="40" required value="${escape(row.contact)}"></label>`}
    <label>Заметки тренера<textarea name="notes" rows="3" maxlength="3000"></textarea></label>
    <p id="formError" role="alert"></p>
    <button class="primary">Сохранить</button>`;
  $('#editForm').elements.notes.value = row.notes || '';
  editing = { table, id: row.id, initialValues: JSON.stringify(formValues()) };
  $('#editor').showModal();
}
$('#editor').oncancel = event => {
  event.preventDefault();
  cancelEditor();
};
$('#editForm').onsubmit = event => {
  event.preventDefault();
  const { table, id } = editing;
  const fields = formValues();
  fields.name = fields.name.trim();
  if (!fields.name) return notice('Заполните имя или кличку.');
  if (table === 'clients') {
    fields.contact = normalizeContact(fields.contact);
    if (!fields.contact) return notice('Введите номер телефона или @имя в Telegram.');
  }
  perform(async () => {
    const saved = await update({ table, id, fields });
    closeEditor();
    navigate(table, saved.id);
    notice('Карточка сохранена');
  }, () => $('#editor').open ? $('#editForm button.primary') : selectedCard());
};

$('#search').oninput = () => {
  if (!canLeave()) {
    $('#search').value = $('#search').dataset.previous || '';
    return;
  }
  $('#search').dataset.previous = $('#search').value;
  selected = null;
  page = 0;
  $('#list').scrollTop = 0;
  render();
};

$('#detail').onchange = event => {
  if (event.target.id !== 'status') return;
  const status = event.target.value;
  event.target.value = current().status;
  if (!canLeave()) return;
  perform(async () => {
    await update({ table: tab, id: selected, fields: { status } });
    render();
    notice('Статус изменён');
  }, () => current() && (filter === 'all' || filter === status) ? $('#status') :
    $('#filters [aria-pressed=true]'));
};

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || busy) return;
  const { action, filter: key, tab: next, id, target } = button.dataset;
  if (action === 'cancel') return cancelEditor();
  if (!data) return;
  if (action === 'copy') {
    const contact = current().contact || owner(current()).contact;
    if (!navigator.clipboard) return notice('Скопируйте контакт вручную');
    return navigator.clipboard.writeText(contact).then(() => notice('Контакт скопирован'))
      .catch(() => notice('Скопируйте контакт вручную'));
  }
  if (action === 'save') {
    return perform(async () => {
      await update({ table: tab, id: selected, fields: { notes: $('#notes').value } });
      render();
      notice('Заметка сохранена');
    }, () => $('#notes'));
  }
  if (!next && !key && !id && !action && button.id !== 'add') return;
  if (!canLeave()) return;
  if (next || action === 'reset') {
    navigate(next || tab);
    if (action === 'reset') $('#search').focus();
    return;
  }
  if (target) {
    navigate(target, id);
    selectedCard().focus({ preventScroll: true });
    return;
  }
  if (key) {
    filter = key;
    selected = null;
    page = 0;
    $('#list').scrollTop = 0;
    render();
    $('#filters [aria-pressed=true]').focus();
    return;
  }
  if (action === 'page') {
    page += button.id === 'nextPage' ? 1 : -1;
    selected = null;
    $('#list').scrollTop = 0;
    render();
    (button.disabled ? $('#pagination button:not(:disabled)') : button).focus();
    return;
  }
  if (id) {
    selected = id;
    $('#workspace').classList.add('viewing');
    render();
    if (mobile.matches) window.scrollTo(0, 0);
    selectedCard().focus({ preventScroll: true });
  }
  if (action === 'back') {
    $('#workspace').classList.remove('viewing');
    renderDetail();
    $('#list [aria-current]')?.focus();
  }
  if (button.id === 'add') edit(tab);
  if (action === 'edit') edit(tab, current());
  if (action === 'dog') edit('dogs', {}, selected);
  if (action === 'link') {
    perform(async () => {
      const row = await update({ action: 'link', table: tab, id: selected });
      navigate('clients', row.client_id);
      notice('Заявка связана с клиентом');
    }, selectedCard);
  }
});

if (demo) {
  preview = await import('./demo.js');
  openWorkspace(preview.previewData());
} else {
  // The HttpOnly session cookie survives a refresh; no credentials are stored in JS.
  await perform(async () => {
    const records = await request('load', {}, { restore: true });
    if (records) openWorkspace(records);
  });
}
