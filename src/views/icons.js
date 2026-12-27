import { raw } from '../lib/html.js';

const svg = (body, viewBox = '0 0 24 24') =>
  raw(
    `<svg viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
  );

export const icons = {
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/>'),
  bag: svg('<path d="M5 7h14l1 14H4L5 7Z"/><path d="M9 7V5.5a3 3 0 0 1 6 0V7"/>'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 3C19.5 15.4 12 20 12 20Z"/>'),
  arrowLeft: svg('<path d="M33 7H1m0 0 6-6M1 7l6 6"/>', '0 0 34 14'),
  arrowRight: svg('<path d="M1 7h32m0 0-6-6m6 6-6 6"/>', '0 0 34 14'),
  chevronDown: svg('<path d="m6 9 6 6 6-6"/>'),
  chevronRight: svg('<path d="m9 6 6 6-6 6"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  truck: svg('<path d="M1 6h13v10H1zM14 9h4l3 3v4h-7z"/><circle cx="6" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>'),
  back: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/>'),
  tag: svg('<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1.2"/>'),
  ruler: svg('<path d="M2 8h20v8H2z"/><path d="M6 8v4M10 8v3M14 8v4M18 8v3"/>'),
  shield: svg('<path d="M12 3 4 6v6c0 4.4 3.4 8.2 8 9 4.6-.8 8-4.6 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>'),
  support: svg('<circle cx="12" cy="12" r="9"/><path d="M12 17v.01M12 14c0-2 2-2.2 2-4a2 2 0 1 0-4 0"/>'),
  gift: svg('<path d="M3 11h18v10H3z"/><path d="M3 7h18v4H3zM12 7v14"/><path d="M12 7S9.5 3 7.5 4.5 10 7 12 7Zm0 0s2.5-4 4.5-2.5S14 7 12 7Z"/>'),
  star: raw(
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 17.3-6.2 3.5 1.6-7-5.3-4.7 7-.6L12 2l2.9 6.5 7 .6-5.3 4.7 1.6 7z"/></svg>'
  ),
  instagram: svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/>'),
  tiktok: svg('<path d="M15 4c.6 2.6 2.2 3.9 4.5 4.1v3.2c-1.6.1-3.1-.4-4.5-1.3v5.6a5.6 5.6 0 1 1-4.8-5.5v3.3a2.4 2.4 0 1 0 1.7 2.3V4Z"/>'),
  pinterest: svg('<circle cx="12" cy="12" r="9"/><path d="M11 17.5 12.3 12M9.6 10.2a2.6 2.6 0 0 1 5.1.7c0 2-1.1 3.4-2.6 3.4-.8 0-1.4-.6-1.2-1.4"/>'),
  whatsapp: svg('<path d="M20 11.8A7.9 7.9 0 0 1 8.2 19L4 20l1.1-4A8 8 0 1 1 20 11.8Z"/><path d="M9 9.5c0 3 2.4 5.4 5.4 5.4l.8-1.4-1.9-.9-.8.8a4.4 4.4 0 0 1-2-2l.8-.8-.9-1.9Z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  check: svg('<path d="m5 13 4 4L19 7"/>'),
  filter: svg('<path d="M3 5h18M6 12h12M10 19h4"/>'),
  grid: svg('<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'),
  print: svg('<path d="M6 9V3h12v6M6 18H4v-6h16v6h-2M8 14h8v7H8z"/>'),
  download: svg('<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>'),
  edit: svg('<path d="M4 20h4l10-10-4-4L4 16z"/><path d="m14 6 4 4"/>'),
  zoom: svg('<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21M11 8v6M8 11h6"/>'),
  share: svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.6 6.8-4.2M8.6 13.4l6.8 4.2"/>'),
  box: svg('<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>'),
  card: svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>'),
  bank: svg('<path d="m3 9 9-5 9 5M5 9v9m4-9v9m6-9v9m4-9v9M3 20h18"/>'),
  cash: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/><path d="M17 11a3 3 0 1 0-1.5-5.6M18 20c0-2.2-.6-3.9-1.7-5"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/>'),
};

export default icons;
