// Custom SVG icons: a 24-by-24 canvas, 2-pixel strokes and currentColor, so every platform shows the
// same shapes in both themes.
const paths = {
  wrench: <path d="M21 6.5a6.3 6.3 0 0 1-7.7 7.4l-6.4 6a2.2 2.2 0 0 1-3.2-3.1l6.2-6.3A6.2 6.2 0 0 1 17.4 3l-4 4 3.4 3.4Z" />,
  building: <path d="M2 21h20M4 21V5l10-3v19m0-14 6 2v12M8 8h2m-2 4h2m-2 4h2m7-4h.1m0 4h.1" />,
  addressBook: <><rect x="5" y="3" width="16" height="18" rx="2.5" /><circle cx="13" cy="10" r="2.4" /><path d="M9.5 17c0-4.2 7-4.2 7 0M3 8h4m-4 4h4m-4 4h4" /></>,
  transfers: <path d="M3 7h17l-4-4m5 14H4l4 4" />,
  branch: <><circle cx="5" cy="12" r="2.5" /><circle cx="19" cy="5" r="2.5" /><circle cx="19" cy="19" r="2.5" /><path d="M7.5 12H9c5 0 1-7 7.5-7M9 12c5 0 1 7 7.5 7" /></>,
  toggles: <><rect x="3" y="3" width="18" height="7" rx="3.5" /><rect x="3" y="14" width="18" height="7" rx="3.5" /><path d="M7 6.5h.1m10 11h.1" strokeWidth="3" /></>,
  drive: <><rect x="2" y="12" width="20" height="8" rx="2" /><path d="m2.3 13 3.3-8q.4-1 2-1h9q1.5 0 2 1l3.1 8M6 16h.1m4 0h.1" /></>,
  archive: <><rect x="3" y="3" width="18" height="5" rx="1" /><path d="M5 8v12h14V8m-9 5h4" /></>,
  list: <path d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1" />,
  home: <><path d="M3 10.2 12 3l9 7.2" /><path d="M5.6 12.2V20a1 1 0 0 0 1 1h10.8a1 1 0 0 0 1-1v-7.8" /></>,
  dashboard: <><rect x="3" y="3" width="7.4" height="8.4" rx="1.4" /><rect x="13.6" y="3" width="7.4" height="5.2" rx="1.4" /><rect x="3" y="14.6" width="7.4" height="6.4" rx="1.4" /><rect x="13.6" y="11.4" width="7.4" height="9.6" rx="1.4" /></>,
  receipt: <><path d="M6 2.8h12v18.4l-2.4-1.6-2.4 1.6L12 19.6l-1.2 1.6-2.4-1.6L6 21.2Z" /><path d="M9.4 8h5.2M9.4 12h5.2" /></>,
  'file-text': <><path d="M13.4 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.6Z" /><path d="M13.4 3v5.6H19" /><path d="M8.8 13h6.4M8.8 16.6h4.4" /></>,
  settings: <><circle cx="12" cy="12" r="3.1" /><path d="M19.2 14.6a1.5 1.5 0 0 0 .3 1.65l.06.06a1.8 1.8 0 1 1-2.55 2.55l-.06-.06a1.5 1.5 0 0 0-2.55 1.07v.17a1.8 1.8 0 1 1-3.6 0v-.09a1.5 1.5 0 0 0-2.61-1.01l-.06.06a1.8 1.8 0 1 1-2.55-2.55l.06-.06A1.5 1.5 0 0 0 4.6 13.9h-.17a1.8 1.8 0 1 1 0-3.6h.09A1.5 1.5 0 0 0 5.53 7.7l-.06-.06A1.8 1.8 0 1 1 8.02 5.1l.06.06a1.5 1.5 0 0 0 1.65.3h.08a1.5 1.5 0 0 0 .91-1.37v-.17a1.8 1.8 0 1 1 3.6 0v.09a1.5 1.5 0 0 0 2.55 1.07l.06-.06a1.8 1.8 0 1 1 2.55 2.55l-.06.06a1.5 1.5 0 0 0-.3 1.65v.08a1.5 1.5 0 0 0 1.37.91h.17a1.8 1.8 0 1 1 0 3.6h-.09a1.5 1.5 0 0 0-1.37.91Z" /></>,
  menu: <path d="M4 6.6h16M4 12h16M4 17.4h16" />,
  close: <path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8" />,
  check: <path d="M4.8 12.6 9.6 17.4 19.2 6.8" />,
  plus: <path d="M12 5v14M5 12h14" />,
  upload: <><path d="M12 15.6V4.4" /><path d="M7.6 8.8 12 4.4l4.4 4.4" /><path d="M4.4 17v2.4a1.2 1.2 0 0 0 1.2 1.2h12.8a1.2 1.2 0 0 0 1.2-1.2V17" /></>,
  download: <><path d="M12 3v12m-4-4 4 4 4-4" /><path d="M4 17v3h16v-3" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 11h18M7 15h2M13 15h2M7 18h2" /></>,
  edit: <><path d="m15 4 5 5M4 20l5-1L20 8a2.1 2.1 0 0 0-5-5L4 14Z" /></>,
  trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></>,
  refresh: <><path d="M20.2 11.4a8.2 8.2 0 0 0-14.3-4.3L3.8 9.2" /><path d="M3.8 4.6v4.6h4.6" /><path d="M3.8 12.6a8.2 8.2 0 0 0 14.3 4.3l2.1-2.1" /><path d="M20.2 19.4v-4.6h-4.6" /></>,
  spinner: <><circle cx="12" cy="12" r="8.6" opacity="0.22" /><path d="M20.6 12A8.6 8.6 0 0 0 12 3.4" /></>,
  user: <><circle cx="12" cy="8.2" r="4" /><path d="M4.4 20.4a7.6 7.6 0 0 1 15.2 0" /></>,
  tag: <><path d="M11.6 3.4H20a.6.6 0 0 1 .6.6v8.4a1.6 1.6 0 0 1-.47 1.13l-6.9 6.9a1.6 1.6 0 0 1-2.26 0l-7.53-7.53a1.6 1.6 0 0 1 0-2.26l6.9-6.9A1.6 1.6 0 0 1 11.6 3.4Z" /><path d="M16.6 7.4h.02" /></>,
  'arrow-up': <><path d="M12 19.6V4.4" /><path d="M6 10.4 12 4.4l6 6" /></>,
  'arrow-down': <><path d="M12 4.4v15.2" /><path d="M18 13.6 12 19.6l-6-6" /></>,
  'arrow-left': <><path d="M19.6 12H4.4" /><path d="M10.4 18 4.4 12l6-6" /></>,
  'arrow-right': <><path d="M4.4 12h15.2" /><path d="M13.6 6l6 6-6 6" /></>,
  sun: <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.6v2.2M12 19.2v2.2M4.36 4.36l1.56 1.56M18.08 18.08l1.56 1.56M2.6 12h2.2M19.2 12h2.2M4.36 19.64l1.56-1.56M18.08 5.92l1.56-1.56" /></>,
  moon: <path d="M20.6 13.6A8.6 8.6 0 0 1 10.4 3.4a8.6 8.6 0 1 0 10.2 10.2Z" />,
  eye: <><path d="M2.2 12S5.9 5.4 12 5.4 21.8 12 21.8 12 18.1 18.6 12 18.6 2.2 12 2.2 12Z" /><circle cx="12" cy="12" r="3.2" /></>,
  'eye-off': <><path d="M10.7 6.6A9.7 9.7 0 0 1 12 5.4c6.1 0 9.8 6.6 9.8 6.6a18 18 0 0 1-3.1 4" /><path d="M6.8 7.6A17.4 17.4 0 0 0 2.2 12s3.7 6.6 9.8 6.6a9.4 9.4 0 0 0 4-.9" /><path d="M9.8 9.8a3.2 3.2 0 0 0 4.4 4.4" /><path d="M3.4 3.4l17.2 17.2" /></>,
  // Additional contact, sorting and drag symbols follow the same SVG conventions.
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 6 9 7 9-7" /></>,
  phone: <path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a15 15 0 0 1-7-7l2-2-2-5Z" />,
  medal: <><circle cx="12" cy="8" r="5" /><path d="m8.2 11.3-1.7 9.2L12 18l5.5 2.5-1.7-9.2" /></>,
  sort: <path d="M8 19.6V4.4m-4 4 4-4 4 4M16 4.4v15.2m-4-4 4 4 4-4" />,
  grip: <path d="M9 5h.02M15 5h.02M9 12h.02M15 12h.02M9 19h.02M15 19h.02" />,
  globe: <><circle cx="12" cy="12" r="8.6" /><path d="M3.4 12h17.2" /><path d="M12 3.4c2.3 2.3 3.5 5.3 3.5 8.6s-1.2 6.3-3.5 8.6c-2.3-2.3-3.5-5.3-3.5-8.6S9.7 5.7 12 3.4Z" /></>,
  // Shared documents: folders, file kinds and their menu.
  folder: <path d="M3.4 6.4a1.6 1.6 0 0 1 1.6-1.6h4.1l2.1 2.4h7.8a1.6 1.6 0 0 1 1.6 1.6v9.4a1.6 1.6 0 0 1-1.6 1.6H5a1.6 1.6 0 0 1-1.6-1.6Z" />,
  'folder-plus': <><path d="M3.4 6.4a1.6 1.6 0 0 1 1.6-1.6h4.1l2.1 2.4h7.8a1.6 1.6 0 0 1 1.6 1.6v9.4a1.6 1.6 0 0 1-1.6 1.6H5a1.6 1.6 0 0 1-1.6-1.6Z" /><path d="M12 10.6v6M9 13.6h6" /></>,
  move: <><path d="M3.4 6.4a1.6 1.6 0 0 1 1.6-1.6h4.1l2.1 2.4h7.8a1.6 1.6 0 0 1 1.6 1.6v9.4a1.6 1.6 0 0 1-1.6 1.6H5a1.6 1.6 0 0 1-1.6-1.6Z" /><path d="M8.6 13.6h6.4M12.6 11.2l2.4 2.4-2.4 2.4" /></>,
  file: <><path d="M13.4 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.6Z" /><path d="M13.4 3v5.6H19" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.6" cy="9.6" r="1.8" /><path d="m21 15.6-4.6-4.6L6 20" /></>,
  video: <><rect x="2.6" y="5.6" width="13.4" height="12.8" rx="2" /><path d="m16 10.2 5.4-3v9.6l-5.4-3Z" /></>,
  table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9.4h18M3 14.6h18M9 9.4V20" /></>,
  presentation: <><rect x="3" y="3.6" width="18" height="12.4" rx="1.6" /><path d="M12 16v4.4M8.4 20.4h7.2" /></>,
  info: <><circle cx="12" cy="12" r="8.6" /><path d="M12 11v5.4M12 7.8h.02" /></>,
  history: <><path d="M3.4 12a8.6 8.6 0 1 0 2.5-6.1L3.4 8.4" /><path d="M3.4 3.6v4.8h4.8" /><path d="M12 7.6V12l3 1.8" /></>,
  'more-vertical': <><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></>,
  sparkles: <><path d="M10.4 3.4c.6 4.2 2.1 5.7 6.3 6.3-4.2.6-5.7 2.1-6.3 6.3-.6-4.2-2.1-5.7-6.3-6.3 4.2-.6 5.7-2.1 6.3-6.3Z" /><path d="M18 14.6c.3 1.8.9 2.4 2.7 2.7-1.8.3-2.4.9-2.7 2.7-.3-1.8-.9-2.4-2.7-2.7 1.8-.3 2.4-.9 2.7-2.7Z" /></>,
  'trending-up': <><path d="M3.4 17.4 9.2 11.6l3.8 3.8 7.6-7.6" /><path d="M15 7.8h5.6v5.6" /></>,
  search: <><circle cx="10.6" cy="10.6" r="6.6" /><path d="m15.4 15.4 5.2 5.2" /></>,
  bell: <><path d="M6.2 9.4a5.8 5.8 0 0 1 11.6 0c0 5.6 2.4 7.6 2.4 7.6H3.8s2.4-2 2.4-7.6Z" /><path d="M10.2 20.2a2 2 0 0 0 3.6 0" /></>,
  alert: <><path d="M10.4 4.2 2.9 17.4a1.8 1.8 0 0 0 1.6 2.7h15a1.8 1.8 0 0 0 1.6-2.7L13.6 4.2a1.8 1.8 0 0 0-3.2 0Z" /><path d="M12 9.4v4.2M12 16.8h.02" /></>,
  message: <path d="M20.6 11.6a7.9 7.9 0 0 1-8.6 7.8 9.6 9.6 0 0 1-3.6-.7L3.4 20.6l1.4-4.1a7.4 7.4 0 0 1-1.4-4.9 8.2 8.2 0 0 1 8.6-8 8.2 8.2 0 0 1 8.6 8Z" />,
  clock: <><circle cx="12" cy="12" r="8.6" /><path d="M12 7.4V12l3.2 2" /></>,
}

export type IconName = keyof typeof paths

/** Whether `name` is one of the icons above (the What's new notes name theirs in JSON). */
export function isIconName(name: string): name is IconName {
  return Object.hasOwn(paths, name)
}

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return <svg className={className ? `icon ${className}` : 'icon'} viewBox="0 0 24 24" width={size} height={size}
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {paths[name]}
  </svg>
}
