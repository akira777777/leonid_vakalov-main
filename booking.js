// The website form accepts a Telegram username or a phone number for the reply.
export const QUIZ_SERVICE_KEYS = Object.freeze(['mobile', 'groups', 'hotel', 'consult']);

export function normalizeContact(value) {
  const contact = value.trim();
  if (/^@[a-z\d_]{5,32}$/i.test(contact)) return contact;
  const phone = contact.replace(/[\s().-]/g, '');
  return /^\+?\d{7,15}$/.test(phone) ? phone : '';
}
