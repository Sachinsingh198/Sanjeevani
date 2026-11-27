/**
 * Shared helpers for formatting free OTP delivery channels across Login & Register flows.
 */

export function getOtpChannelLabel(channel, l) {
  switch (channel) {
    case 'email_smtp':
      return l('निःशुल्क Gmail ईमेल सेवा', 'Free Gmail SMTP');
    case 'resend_http':
      return l('निःशुल्क Resend ईमेल API', 'Free Resend Email API');
    case 'brevo_http':
      return l('निःशुल्क Brevo ईमेल API', 'Free Brevo Email API');
    case 'ntfy_push':
      return l('निःशुल्क ntfy.sh पुश सूचना', 'Free ntfy.sh Push Alert');
    case 'telegram':
      return l('निःशुल्क Telegram बॉट संदेश', 'Free Telegram Bot');
    case 'fast2sms':
      return 'Fast2SMS';
    case 'dev_sandbox':
      return l('डेव सैंडबॉक्स पूर्वावलोकन', 'Dev Sandbox Preview');
    default:
      return l('निःशुल्क OTP डिलीवरी', 'Free OTP Delivery');
  }
}

export function buildActiveFreeChannelsList(capabilities, l) {
  if (!capabilities?.channels) return [];
  const ch = capabilities.channels;
  const list = [];
  if (ch.email_smtp || ch.resend_http || ch.brevo_http) {
    list.push(l('ईमेल (Gmail SMTP)', 'Email (Gmail SMTP)'));
  }
  if (ch.ntfy_push) {
    list.push('ntfy.sh Push');
  }
  if (ch.telegram) {
    list.push('Telegram');
  }
  if (ch.dev_sandbox) {
    list.push(l('लोकल Dev OTP', 'Local Dev OTP'));
  }
  return list;
}
