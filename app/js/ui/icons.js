// The app's line icons: the tab bar's language (24 grid, 1.75 stroke, round caps and joins, currentColor), one place.
// An icon beside text is decorative (aria-hidden); an icon that stands in for a word carries role="img" and that word as its name.
// Colour comes from the surrounding text (grey ink or the deep blue), never from the icon.
export const STROKE = 1.75;
export const ICON_PATHS = {
  // conditions
  waves: '<path d="M3 9.5c2-2.2 4-2.2 6 0s4 2.2 6 0 4-2.2 6 0M3 15.5c2-2.2 4-2.2 6 0s4 2.2 6 0 4-2.2 6 0"/>',
  air: '<path d="M10 5.5a2 2 0 0 1 4 0V14a4 4 0 1 1-4 0z"/><path d="M12 9.5v6"/>',
  rain: '<path d="M7.6 14.2a3.8 3.8 0 0 1-.5-7.5 5.3 5.3 0 0 1 10.1 1.4 3.2 3.2 0 0 1-.4 6.1z"/><path d="M8.5 17.6l-1 2.6M12.5 17.6l-1 2.6M16.5 17.6l-1 2.6"/>',
  uv: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18"/>',
  tide: '<path d="M8 3.5v8M5.8 5.7 8 3.5l2.2 2.2M16 11.5v-8M13.8 9.3l2.2 2.2 2.2-2.2"/><path d="M3 17.5c2-2.2 4-2.2 6 0s4 2.2 6 0 4-2.2 6 0"/>',
  // chart cards
  score: '<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 14.2l3.6-4.6"/><circle cx="12" cy="14.8" r="1.1"/>',
  wind: '<path d="M3.5 9h10a2.5 2.5 0 1 0-2.5-2.5M3.5 13.5h14a2.5 2.5 0 1 1-2.5 2.5M3.5 18h6"/>',
  // the day's light
  sunrise: '<path d="M3 19h18M7 19a5 5 0 0 1 10 0M12 4v5M9.6 6.4 12 4l2.4 2.4"/>',
  sunset: '<path d="M3 19h18M7 19a5 5 0 0 1 10 0M12 4v5M9.6 6.6 12 9l2.4-2.4"/>',
  firstlight: '<path d="M3 19h18M12 8.5v5M5.6 11.6l2.8 2.8M18.4 11.6l-2.8 2.8"/>',
  lastlight: '<path d="M3 19h18M12 8.5v5M5.6 11.6l2.8 2.8M18.4 11.6l-2.8 2.8"/>',
};
export const ICON_NAMES = Object.keys(ICON_PATHS);
// icon('rain', 16) decorative; icon('rain', 16, 'Rain') stands for the word "Rain"
export const icon = (name, size = 16, label = '') => {
  const d = ICON_PATHS[name]; if (!d) throw new Error(`unknown icon: ${name}`);
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>${d}</svg>`;
};
// a chart card's title icon, by the card's name (Swell is the waves card of a spot without a rating)
export const titleIcon = (name, size = 16) => icon({ score: 'score', waves: 'waves', swell: 'waves', wind: 'wind', tide: 'tide' }[String(name).toLowerCase()] || 'waves', size);
