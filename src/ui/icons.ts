const SVG_BASE =
  'fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

export const ICONS = {
  logoCrest: `<svg class="logo-crest" viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">
    <defs>
      <linearGradient id="dlCrestGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#00f5d4"/>
        <stop offset="100%" stop-color="#38bdf8"/>
      </linearGradient>
    </defs>
    <polygon points="32,4 56,18 56,46 32,60 8,46 8,18" fill="rgba(8,15,28,0.9)" stroke="url(#dlCrestGrad)" stroke-width="2.2"/>
    <polygon points="32,14 46,32 32,50 18,32" fill="rgba(0,245,212,0.12)" stroke="#00f5d4" stroke-width="1.6"/>
    <line x1="12" y1="32" x2="52" y2="32" stroke="#ff3366" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="4.2" fill="#f8fafc"/>
  </svg>`,
  soundOn: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/></svg>`,
  soundOff: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><path d="M11 5 6 9H2v6h4l5 4V5Z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`,
  haptics: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3 8v8"/><path d="M21 8v8"/></svg>`,
  pause: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`,
  play: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/></svg>`,
  grid: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  calendar: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M3 10h18"/><path d="M8 15h3"/></svg>`,
  infinity: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><path d="M18.2 8.8a4.2 4.2 0 1 1 0 6.4c-2.8-2.6-6.2-6.4-6.2-6.4s-3.4 3.8-6.2 6.4a4.2 4.2 0 1 1 0-6.4c2.8 2.6 6.2 6.4 6.2 6.4s3.4-3.8 6.2-6.4Z"/></svg>`,
  gear: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><polygon points="12 2 19 6 19 18 12 22 5 18 5 6 12 2"/><circle cx="12" cy="12" r="3"/></svg>`,
  settings: `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" ${SVG_BASE}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.68.28 1.15.96 1.15 1.75H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`,
  trophy: `<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" ${SVG_BASE}><path d="M6 9H4a2 2 0 0 1-2-2V5h4"/><path d="M18 9h2a2 2 0 0 0 2-2V5h-4"/><path d="M12 17v4"/><path d="M8 21h8"/><path d="M6 5h12v5a6 6 0 0 1-12 0V5Z"/></svg>`,
  lock: `<svg class="ui-icon" viewBox="0 0 24 24" width="14" height="14" ${SVG_BASE}><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  crown: `<svg class="ui-icon" viewBox="0 0 24 24" width="14" height="14" ${SVG_BASE}><path d="m2 18 2-10 5 4 3-6 3 6 5-4 2 10H2Z"/></svg>`,
  share: `<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" ${SVG_BASE}><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/></svg>`,
  ghost: `<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" ${SVG_BASE}><path d="M9 10h.01"/><path d="M15 10h.01"/><path d="M12 2a8 8 0 0 0-8 8v11l3-2 2.5 2 2.5-2 2.5 2 2.5-2 3 2V10a8 8 0 0 0-8-8Z"/></svg>`,
  retry: `<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" ${SVG_BASE}><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  shield: `<svg class="ui-icon" viewBox="0 0 24 24" width="13" height="13" ${SVG_BASE}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>`,
  flame: `<svg class="ui-icon" viewBox="0 0 24 24" width="13" height="13" ${SVG_BASE}><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  heart: `<svg class="ui-icon" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" stroke="none"><path d="M12 21s-7-4.5-9.5-8.5C.6 9.4 2.2 5 6 5c2.2 0 3.7 1.2 4.5 2.5h3C14.3 6.2 15.8 5 18 5c3.8 0 5.4 4.4 3.5 7.5C19 16.5 12 21 12 21Z"/></svg>`,
} as const;
