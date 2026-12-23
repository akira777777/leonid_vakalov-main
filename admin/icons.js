const paths = {
  inbox: 'M3 13 6 4h12l3 9v7H3z M3 13h5l2 3h4l2-3h5',
  people: 'M14 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 3a4 4 0 0 1 0 8 M17 13q5 1 5 7',
  paw: 'M12 11c-2.5 0-3 2-5 4-4 4-1 7 2 6l3-1 3 1c3 1 6-2 2-6-2-2-2.5-4-5-4Z M10 5a2 3 0 1 1-4 0 2 3 0 0 1 4 0 M18 5a2 3 0 1 1-4 0 2 3 0 0 1 4 0 M5 11a2 2.5 0 1 1-4 0 2 2.5 0 0 1 4 0 M23 11a2 2.5 0 1 1-4 0 2 2.5 0 0 1 4 0',
  eye: 'M2 12Q12 -4 22 12 12 28 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  enter: 'M4 12h16m-7-7 7 7-7 7',
  exit: 'M10 3H4v18h6 M9 12h12m-5-5 5 5-5 5',
  refresh: 'M20 10a8.3 8.3 0 1 0-1 6 M20 4v6h-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  plus: 'M5 12h14 M12 5v14',
  cross: 'M5 5l14 14 M5 19 19 5',
  copy: 'M9 9h12v12H9z M15 5V3H3v12h2',
  send: 'M2 11 22 3l-5 18-7-6-5-2Z M10 15l7-7',
  pin: 'M20 10q0 5-8 12-8-7-8-12a8 8 0 0 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  edit: 'M3 21l1-5L17 3l4 4L8 20Z M14 6l4 4',
  calendar: 'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18',
  back: 'M20 12H4m7-7-7 7 7 7',
  down: 'M6 9l6 6 6-6',
  userPlus: 'M16 21v-2a6 6 0 0 0-6-6H8a6 6 0 0 0-6 6v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M19 8v6m-3-3h6',
  notes: 'M5 3h14v14l-4 4H5z M15 21v-5h4 M9 8h6 M9 12h4',
};

export function icon(name) {
  return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="${paths[name]}"/></svg>`;
}
