// Stroke glyphs on a 24 px grid, drawn in currentColor.
export const ICONS = {
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  /** A crossed circle: "not" (a filter that excludes). */
  not: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.6 5.6l12.8 12.8',
  /** A picture: the "no picture" sign of an empty thumbnail. */
  image: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 16l5-5 4 4 2-2 5 5M15.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  /** A picture crossed out: one that should be there but did not load. */
  'image-off': 'M20 16V5a1 1 0 0 0-1-1H8M4 7v12a1 1 0 0 0 1 1h12M4 16l5-5 4 4M3 3l18 18',
  /** A magnifier: a search field. */
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  /** A plus: add. */
  plus: 'M12 5v14M5 12h14',
  /** A cross: clear or close. */
  close: 'M6 6l12 12M18 6L6 18',
  /** A house: home, the main record (a song's own tab). */
  home: 'M4 11l8-7 8 7M6 9.5V20h4.5v-5.5h3V20H18V9.5',
} as const

export type IconName = keyof typeof ICONS

export const ICON_NAMES = Object.keys(ICONS) as IconName[]
