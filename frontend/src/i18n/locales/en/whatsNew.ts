// What's new (src/whats-new): the dialog that tells each person what changed since their last visit,
// and the history opened from the version button. Each note's texts live in its JSON file.
export const whatsNew = {
  title: "What's new",
  version: 'Version {version}',
  localVersion: 'Version {version} (local)',
  loadingVersion: 'Version …',
  unknownVersion: 'Version unknown',
  open: "{status} · See what's new",
  status: {
    checking: 'Checking for updates…',
    current: 'Up to date',
    available: 'Available: {latest}',
    local: 'Local build, not checked for updates',
    unknown: 'Could not check the latest version',
  },
  intro: "Here's what's new since you last came in.",
  allIntro: 'Everything new in the portal, newest first.',
  empty: 'Nothing new yet.',
  gotIt: 'Got it!',
  showMore: { one: 'Show {count} more', other: 'Show {count} more' },
  goThere: 'Take me there',
  // Starts with the visible text (WCAG 2.5.3 Label in Name) and tells the links of several notes apart.
  goThereLabel: 'Take me there: {title}',
  adminsOnly: 'Administrators only',
  /** What kind of change a note is about. */
  kinds: {
    new: 'New',
    improved: 'Improved',
    fixed: 'Fixed',
  },
} as const
