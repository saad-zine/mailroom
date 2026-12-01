export type Email = {
  id: string;
  sender: string;
  address: string;
  time: string;
  subject: string;
  category: string;
  body: string;
  rtl?: boolean;
  draft: string;
  sources: string[];
};

export const EMAILS: Email[] = [
  {
    id: 'maya',
    sender: 'Maya Chen',
    address: 'maya.chen@example.com',
    time: '2 min ago',
    subject: 'Where is my order?',
    category: 'Product question',
    body: `Hi Juniper Goods,

I ordered the canvas weekender bag last Tuesday and the tracking page has not moved since. My order number is JG-4821. Could you check where it is?

Thanks,
Maya`,
    draft: `Hi Maya,

Thanks for reaching out. Order JG-4821 left our warehouse on Friday and is with the carrier now. Tracking should update within one business day.

Best,
Juniper Goods Support`,
    sources: ['shipping-faq.md', 'order-tracking.md'],
  },
  {
    id: 'camille',
    sender: 'Camille Moreau',
    address: 'camille.moreau@example.fr',
    time: '18 min ago',
    subject: "Retour d'un article",
    category: 'Complaint',
    body: `Bonjour,

J'ai reçu la veste en laine hier, mais la taille ne convient pas. Comment puis-je la retourner ?

Merci,
Camille`,
    draft: `Bonjour Camille,

Merci pour votre message. Vous pouvez retourner la veste sous 30 jours. Je vous envoie une étiquette de retour prépayée.

Bien à vous,
Juniper Goods`,
    sources: ['returns-policy.md'],
  },
  {
    id: 'layla',
    sender: 'ليلى حسن',
    address: 'layla.hassan@example.com',
    time: '41 min ago',
    subject: 'هل يمكنني تغيير العنوان؟',
    category: 'Other',
    body: `مرحباً،

أريد تغيير عنوان التوصيل لطلبي JG-5190 قبل أن يتم شحنه. هل هذا ممكن؟

شكراً،
ليلى`,
    rtl: true,
    draft: `مرحباً ليلى،

نعم، يمكننا تغيير العنوان قبل الشحن. أرسلي العنوان الجديد وسنحدّث الطلب.

مع التحية،
فريق Juniper Goods`,
    sources: ['shipping-faq.md'],
  },
];

export const DRAFT_WORD = 'Friday';
export const DRAFT_WORD_AFTER = 'Thursday';

export const DRAFT_BEFORE = EMAILS[0].draft;
export const DRAFT_AFTER = DRAFT_BEFORE.replace(DRAFT_WORD, DRAFT_WORD_AFTER);
