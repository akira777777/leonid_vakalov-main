// Fictional records for the local preview. Changes live only in this tab.
export function previewData() {
  const ago = minutes => new Date(Date.now() - minutes * 60000).toISOString();
  const bookings = [
    ['Анна Миронова', '@demo_mironova', 'Индивидуальные занятия', 'Белград', 'Рэй, бордер-колли, 1 год 4 месяца', 'new', 12],
    ['Марко Петрович', '+38100000002', 'Групповые занятия', 'Нови-Сад', 'Луна, лабрадор, 2 года', 'new', 85],
    ['Елена Соколова', '@demo_sokolova', 'Мини-гостиница', 'Белград', 'Роки, бигль, 3 года', 'new', 184],
    ['Дмитрий Волков', '+38100000004', 'Индивидуальные занятия', 'Белград', 'Альма, овчарка, 2 года', 'contacted', 1470],
    ['София Йованович', '@demo_sofia', 'Консультация', 'Нови-Сад', 'Тоби, корги, 8 месяцев', 'contacted', 1790],
    ['Алексей Орлов', '@demo_orlov', 'Групповые занятия', 'Белград', 'Бруно, доберман, 3 года', 'closed', 3200],
    ['Ирина Ким', '+38100000007', 'Консультация', 'Белград', 'Макс, метис, 5 лет', 'closed', 5400],
  ].map(([name, contact, service, location, dog, status, age], i) => ({
    id: 'b' + i, name, contact, service, location, dog, status, created_at: ago(age),
    client_id: i < 3 ? null : 'c' + i, notes: '', lang: i === 1 ? 'sr' : 'ru',
    tasks: i ? [] : ['Провисший поводок и город', 'Надёжный подзыв и контакт'],
    note: i ? '' : 'Рэй сильно тянет поводок и отвлекается на других собак. Хотим научиться спокойно гулять в городе. Удобнее заниматься по вечерам.',
  }));
  const clients = bookings.slice(3).map(({ client_id, name, contact, created_at }) =>
    ({ id: client_id, name, contact, created_at, notes: '' }));
  const dogs = bookings.slice(3).map(({ client_id, dog, created_at }, i) => {
    const [name, ...rest] = dog.split(', ');
    return { id: 'd' + i, client_id, name, details: rest.join(', '), created_at, notes: '' };
  });
  return { bookings, clients, dogs };
}

export function previewUpdate(data, { table, id, fields, action }) {
  const record = data[table].find(row => row.id === id);
  if (action === 'link') {
    const { name, contact } = record;
    const client = data.clients.find(c => c.contact.toLowerCase() === contact.toLowerCase());
    record.client_id = client?.id || previewUpdate(data, { table: 'clients', fields: { name, contact, notes: '' } }).id;
    return record;
  }
  if (table === 'clients' && fields.contact && data.clients.some(c =>
    c.id !== id && c.contact.toLowerCase() === fields.contact.toLowerCase())) {
    throw new Error('Клиент с таким контактом уже есть.');
  }
  if (record) return Object.assign(record, fields);
  const added = { ...fields, id: crypto.randomUUID(), created_at: new Date().toISOString() };
  data[table].unshift(added);
  return added;
}
