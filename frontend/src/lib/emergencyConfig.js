/**
 * Central Emergency Call Routing & Family Contact Helpers (Zero Paid Telephony).
 * In safe demo mode, routes all interactive 108 SOS dials safely to 8191980879 (India)
 * instead of dialing India's real 108 emergency hotline, and gathers family contact phones.
 */
import { getFamilyMembers } from './familyStore';

export const DEMO_EMERGENCY_PHONE = '8191980879';
export const DEMO_EMERGENCY_E164 = `+91${DEMO_EMERGENCY_PHONE}`;
export const DEMO_EMERGENCY_TEL = `tel:${DEMO_EMERGENCY_E164}`;

export function normalizeIndianMobile(rawPhone) {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

export function getEmergencyTelUri(rawNumber, blockReal108 = true) {
  const numStr = String(rawNumber || '').trim();
  if (blockReal108 && numStr === '108') {
    return DEMO_EMERGENCY_TEL;
  }
  const cleanIn = normalizeIndianMobile(numStr);
  if (cleanIn) return `tel:+91${cleanIn}`;
  return `tel:${numStr}`;
}

export function getEmergencySmsRecipients(user, familyMembers = null, blockReal108 = true) {
  const primary = blockReal108 ? DEMO_EMERGENCY_E164 : '108';
  const contacts = collectEmergencyFamilyContacts(user, familyMembers);
  const phones = [primary, ...contacts.map((c) => `+91${c.phone}`)];
  return Array.from(new Set(phones)).join(',');
}

export function collectEmergencyFamilyContacts(user = null, explicitMembers = null) {
  const seen = new Set();
  const list = [];

  const pushContact = (name, rawPhone, relationship) => {
    const digits = normalizeIndianMobile(rawPhone);
    if (!digits || digits === DEMO_EMERGENCY_PHONE || seen.has(digits)) return;
    seen.add(digits);
    list.push({
      name: (name || '').trim() || 'Family Contact',
      phone: digits,
      relationship: relationship || 'family',
      telUri: `tel:+91${digits}`,
      whatsappUrl: `https://wa.me/91${digits}`,
    });
  };

  if (user?.emergency_contact_phone) {
    pushContact(
      user.emergency_contact_name || 'Primary Emergency Contact',
      user.emergency_contact_phone,
      'emergency_contact'
    );
  }

  const members = Array.isArray(explicitMembers) ? explicitMembers : getFamilyMembers(user);
  for (const m of members || []) {
    if (m?.phone) {
      pushContact(m.name, m.phone, m.relationship || 'family');
    }
  }

  return list;
}
