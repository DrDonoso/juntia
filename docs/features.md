# Features

Juntia is a private portal for **one** residential community. This page describes what each part
does, for residents and for administrators. Installation and operation are covered in
[deployment.md](deployment.md), settings in [configuration.md](configuration.md), and statement
imports in [importing-statements.md](importing-statements.md).

All screenshots show synthetic data from the [demo](https://demo.juntia.drdonoso.com).

## Contents

- [Roles](#roles)
- [Navigation](#navigation)
- [Search](#search)
- [Languages](#languages)
- [What's new](#whats-new)
- [Notifications](#notifications)
- [Finances](#finances)
- [Actions](#actions)
- [Events](#events)
- [Documents](#documents)
- [Neighbors](#neighbors)
- [Contacts](#contacts)
- [Accounts and sign-in](#accounts-and-sign-in)
- [Administration](#administration)
- [Home-screen installation](#home-screen-installation)

## Roles

- **Residents** (neighbors) have invited accounts, each linked to one dwelling. They all read the
  same community finances (not a ledger filtered by dwelling), take part in Actions, Events,
  Documents and Contacts, see the Neighbors directory and edit their own profile. Unless they are
  administrators too, they cannot change finances, see statements or original bank PDFs, or manage
  accounts.
- **Administrators** are accounts with the administrator role. They open the
  [administration](#administration) from the user menu to import and classify the finances and
  manage settings, dwellings, users, labels and storage, and they can moderate what others wrote
  (comments, PDFs, images and shared documents). An administrator may have no dwelling; one with a
  dwelling, such as the president, is also a neighbor. Administrators take part in actions, events,
  documents and contacts like everyone, under their own name.
- The **community president** is a designation for one active neighbor, an account with a
  dwelling, shown with a medal. It grants no extra permission.
- Anonymous visitors only see the sign-in pages.

**The first administrator.** A new installation has no accounts: the first person to open it gets
**Create the administration account** instead of the sign-in, with their name, email and a password.
It creates an administrator without a dwelling, signs it in and opens the administration. It is
offered only while the installation has no accounts, and never on an installation upgraded from a
release with a technical administrator (see [deployment](deployment.md#the-administration-account)).
Then administrators invite the neighbors and give or take the role in [Users](#managing-users): at
least one active administrator always remains, and nobody changes their own role. Only accounts
with a dwelling appear in the Neighbors directory and can hold the presidency.

Earlier releases had a single **technical administrator** defined in the server configuration,
without an account. What it wrote keeps the author "Technical administrator", in each reader's
language.

## Navigation

- The residents' sidebar groups **Finances** (Overview, Transactions), **Management** (Actions,
  Events and Documents, when they are on) and **Community** (Neighbors, Contacts).
- The administration sidebar groups **Finances** (Import, Classify transactions, Rules, Categories
  and tags, Manage statements), **Settings** (General, Features, Dwellings, Users, Community labels,
  Storage) and **Housekeeping** (Free up space, Deleted documents, Document reading, Deleted
  contacts). On short screens, expand a group to see its links; the current group opens first.
- Only administrators see the **Portal / Administration** switch at the top of the sidebar. It stays
  in reach when the menu scrolls. Both areas use the same session and are also linked from the
  user menu. Signed out, `/admin` leads to the
  sign-in, which returns there; for an account without the role it shows "Page not found.". The
  server checks the role on every request, independently of that.
- Old bookmarks such as `/admin/actions`, `/admin/actions/<id>`, `/admin/neighbors` and
  `/admin/contacts` redirect to the matching community pages, keeping filters and fragments;
  `/admin/contacts?deleted=1` redirects to `/admin/deleted-contacts`.
- The menu button at the top left opens and closes the navigation. On desktop, closing it gives the
  space back to the page and the browser remembers the choice. At 720 pixels wide or less, the
  navigation starts closed and opens over the page; choosing a link, pressing Escape or clicking
  outside closes it.
- The avatar at the top right opens the user menu: for administrators, **Administration** on the
  community pages or **Community portal** on the administration pages; then **My profile**,
  the **Language** selector and **Sign out**. Next to it are the **Hide amounts**
  button (on financial and search pages) and, on desktop, the light and dark theme button.
  On a phone, switch themes inside the user menu. The navigation and the avatar menu
  work with the keyboard and return the focus when closed with Escape.
- The top bar of every page, the administration's included, has the [search](#search) box: at 720
  pixels wide or less, a magnifier before the buttons at the top right opens it.
- Dialogs close with their **Close** button, Escape or a click outside them, except while they are
  saving or deleting something.

## Search

**Search the portal**, the box at the top of every page, finds what members read in the portal as
they type:

- **Actions** by title, description and labels, and by their comments and the names of their PDFs
  (one comment or PDF name containing every word); **events** by title, location and description;
  **folders** by name and **files** by name or by the words inside them, once Juntia has
  [read them](#folders-and-files); **neighbors** by name, dwelling, email and phone; **contacts** by
  any field or tag; and **transactions** by description and merchant.
- From two characters on, and after a short pause, it lists what contains every word typed (up to
  10 words), ignoring capitals and accents; phone numbers match with or without spaces, dots,
  hyphens and parentheses. Each result shows what it is in a box on the right of its first line
  (**Action**, **Event**, **Folder**, **Document**, **Neighbor**, **Contact** or **Transaction**), a
  line of details such as the status, date, folder, dwelling, company or amount and, when the
  words are not in the title, the text around them, with the words highlighted.
- Titles that start with what was typed come first, then titles with every word, then the rest;
  files found only by their text come last. The list shows up to 5 results of each kind and 20 in
  total; its last option, **See all results**, opens the [page of results](#the-page-of-results).
- The arrows choose a result and Enter opens it; without a chosen result, Enter opens the page of
  results. Escape hides the results and then empties the box. Ctrl+K (⌘K on a Mac), or `/` outside
  text fields, goes to the box from any page without an open dialog.
- A result opens its page: the action, the event over the agenda, the folder, the file in its folder
  (in the viewer, or its **Info** when the viewer cannot show it), the neighbor marked in the
  directory, the contact's details, or the exact transaction (`/transactions?transaction=<id>`),
  even if several have the same day and description. Close a transaction to return to where you
  opened it. Like any page, the addresses of files (`/documents/folders/<id>?file=<id>`, or
  `/documents?file=<id>` at the top level), neighbors (`/neighbors?neighbor=<id>`) and contacts
  (`/contacts?contact=<id>`) can be bookmarked and shared.
- At 720 pixels wide or less, the magnifier opens the search under the top bar; choosing a result,
  **See all results**, Escape or a click outside closes it.
- It only finds what the account can read in the portal: actions, events and documents while they
  are [on](#features-switches), nothing deleted, and only the neighbors the directory lists. On the
  administration's pages it searches the portal too, not statements, accounts or deleted items.
  Amounts follow **Hide amounts**.

<p align="center">
  <img src="screenshots/search.png" alt="The search box at the top of the Actions page with the results for lift: an action, two events, a document, a contact and transactions, each with its type in a box on the right and the word highlighted" width="900"><br>
  <sub>The <b>search</b> at the top of every page (synthetic demo data).</sub>
</p>

### The page of results

**Search results** (`/search?q=<words>`) lists everything that matches, with the same rules and
order as the box:

- Filters above the results count the matches of each kind: **All**, then **Actions**, **Events**,
  **Folders**, **Documents**, **Neighbors**, **Contacts** and **Transactions**, only those with
  matches.
- **All** shows the best 5 of each kind, the kinds with the best matches first, each with a link to
  see all of them when there are more.
- A kind's filter (`&kind=action`, `event`, `folder`, `file`, `neighbor`, `contact` or
  `transaction`) lists every match of that kind, 20 per page (`&page=2`…), up to 500 pages: more
  words narrow a broader search.
- The search box keeps your words ready to edit. The address keeps the search, the filter and
  the page, so Back returns to them and they can be
  bookmarked. Amounts follow **Hide amounts**, whose button is on this page too.

<p align="center">
  <img src="screenshots/search-results.png" alt="Search results for lift: filters with the number of actions, events, documents, contacts and transactions found, then the best of each kind, each kind in its own card with a link to see all of them" width="900"><br>
  <sub>The page of <b>search results</b> (synthetic demo data).</sub>
</p>

## Languages

- The interface is available in **English** and **Spanish**. The first visit follows the browser's
  preferred languages (the first English or Spanish one) and falls back to English.
- Anyone can switch with the **Language** selector in the user menu and on the sign-in, first-run,
  password recovery and account activation screens. The choice is kept in that browser, not in the
  account.
- Dates, numbers, amounts and alphabetical sorting follow the chosen language (British English or
  Spanish conventions: day/month/year dates in both).
- Texts people write, such as names, categories, labels and descriptions, are never translated.
- Texts the server writes, such as emails and the defaults of a new installation, follow
  `APP_LANGUAGE` (see [configuration](configuration.md#language-and-time-zone)).

## What's new

- When someone opens Juntia after an update brought something they will notice, a **What's new**
  window tells them in a couple of plain sentences, in their language: everything new since they
  last looked (several updates together), new things first, each with a **Take me there** button
  when it has a place in the app. Closing it counts the notes as read, on every device.
- Accounts that have just joined start with nothing to catch up on, and only administrators see the
  notes about the administration pages.
- Select the installed **Version** at the bottom of the sidebar to read every note again, by month.
  On a phone, open the navigation menu first. Closing the history returns you to the menu.
- The dot beside the version is green when Juntia is up to date, orange when a newer release is
  available and grey while checking, on local builds or when the check fails. Open **What's new**
  to read the status and the number of any newer release. The dot does not count unread notes.
- The notes ship with Juntia and the server keeps track of which ones each account has read.
  The separate [update check](deployment.md#releases-and-image-tags) never blocks reading them.

## Notifications

- The **bell** in the top bar counts unread notifications (**9+** above nine). A dot and bold
  title mark unread items. A warning icon and amber stripe distinguish a missing statement
  from news and comments. If the list cannot load, retry from the bell or notification settings.
- The bell opens the list, newest first: what each notification is about, one line of explanation
  and how long ago it came. Its title opens its own page (the action, the event, the Overview of a
  month…) and counts it as read; the check mark marks it as read, the archive icon dismisses it, and **Mark
  all as read** does it for all of them. Escape, a click outside or the bell close the list; on a
  phone it spans the screen.
- Nobody is told what they did themselves, and doing something on an action or an event (commenting
  on it, changing it) counts what the account was told about it as read.
- There is **one notification per subject**. News about an action or an event the account was
  already told about brings that notification up to date instead of adding another: it is unread
  again and at the top, even if it had been dismissed, and replaces the earlier one on the devices.
  While unread, it adds up what came ("3 new comments"), and a new action or event stays new with its
  latest status or time. News is forgotten 90 days after it came.

Each kind:

- **Missing statement**, for administrators: from the first day of each month (in the community's
  time zone, `TZ`), when the ledger has movements from earlier months but none booked in the
  previous one, its bank statement has not been imported yet. It opens **Finances > Import**, goes
  away as soon as a statement with movements of that month is imported, and comes back if that
  statement is removed. A statement that covers only part of the month counts as imported, and an
  installation without statements is never told. Dismissed, it never comes back.
- **Accounts of the month**: when an imported statement brings movements of the month that just
  ended, every account but the administrator who imported it is told, once, that its accounts are
  ready. It opens **Overview** for that month, and goes away while that month has no movements.
- **Actions**: someone created an action or changed its status. It opens the action.
- **Comments on the actions you follow**: new comments and PDFs on the actions the account created,
  edited, commented on or attached a PDF to, with who sent the latest. It opens the action.
- **Events**: someone created an event that has not ended, changed its date, time or place, or
  deleted it (**Event cancelled**). It says when it starts and where, opens the event and goes away
  when the event ends.
- **Event reminders**: 24 hours before each event starts (an event of whole days, from midnight of
  the day before), everyone is reminded of it, its author included: "Tomorrow: Owners' meeting".
  An event set less than 24 hours before it starts is not reminded: its news told everyone then. The
  reminder goes away when the event starts, and moving the event moves it.
- While Actions or Events are [turned off](#features-switches), their kinds are neither listed, nor
  sent, nor offered in the settings.

Settings and devices:

- **My profile > Notifications** (also **Notification settings** under the bell) turns each kind on
  or off for the account: a kind turned off is neither listed nor sent to its devices. Every kind is
  on at first.
- **Notifications on this device**, in the same card, also shows them as notifications of the phone
  or computer, even with Juntia closed, from 9:00 to 21:00 in the community's time zone (a device
  that is off then gets them when it comes back). News about actions and events waits two minutes,
  so that several changes in a row arrive as one, with the latest. Each device is turned on by
  itself, and is told in the language of its interface. It needs HTTPS (or `localhost`) and outbound
  access from the server to the browsers' push services
  ([configuration](configuration.md#push-notifications)); on an iPhone or iPad, Juntia added to the
  Home Screen (iOS 16.4 or later) and turned on from there; and the browser's permission, which the
  card says when it is blocked.
- A device stops receiving them when it signs out, and every device of an account does when its
  password changes, its sessions are closed or it is disabled or deleted; signing in again there and
  opening Juntia turns them back on. A session that just expires does not stop them. Tapping one
  opens its page in Juntia.

<p align="center">
  <img src="screenshots/notifications.png" alt="The list under the bell of a neighbor, open on the Overview: unread first, new comments on two actions they follow, a new event and a cancelled one with their day, time and place; then older news already read, such as an action now in progress; each with how long ago it came and buttons to mark it as read and to dismiss it" width="900"><br>
  <sub>A neighbor's <b>notifications</b>: the news of the community (synthetic demo data).</sub>
</p>

## Finances

Residents read the finances in **Overview** and **Transactions**. All changes, statement imports and
the original PDFs belong to the administration; see
[importing statements](importing-statements.md).

### Overview

- The period defaults to the current calendar year (1 January to 31 December, in the browser's
  time zone). Dates in the address override it, and clearing a date leaves that end open.
  On both finance pages, choose **This month**, **This year**, **All dates** or **Custom**.
  Dates are day first in either language. On a phone, **Filters** expands the other controls;
  the dates and removable filters stay visible when folded.
- **Latest bank balance** is the balance observed on the latest booking date in the whole ledger.
  It and **Data available up to** do not change with the filters. **Selected period and filters**
  groups the income, expenses and net flow of the matching transactions. When nothing matches,
  you can clear the filters and show all dates; an empty ledger says that nothing has been imported.
- **Monthly trend** compares income (left bar) and expenses (right bar) per month. On a phone,
  **Monthly breakdown** opens the table. Net flow is green when positive, red when negative and
  neutral at zero.
- **Expenses by category** shows each category's share of the period's expenses, uncategorized
  expenses included; each horizontal bar, its label and its figures are one link. **Top merchants** lists
  where the money went.
- Every chart, category and merchant link opens **Transactions** with the same dates and filters,
  restricted to expenses. Uncategorized transactions and transactions without a merchant have their
  own filters.

### Transactions

- Filters: dates, a description search, category (including **Uncategorized**), tag, type (income
  or expenses) and, under **More filters**, merchant and minimum and maximum amounts. Here and
  on **Overview**, these extra filters stay visible when folded and can be removed individually.
- Columns can be sorted by date, original description, category and tags, amount and balance after.
  On narrow screens each transaction fits in one card, with the same sorting and details.
- Pages of 50 transactions, in euros. Each transaction opens a dialog with its booking and value
  dates, amount, balance after and identifier.
- Same-day transactions follow the bank's order (see
  [ordering, totals and balances](importing-statements.md#ordering-totals-and-balances)).

### Hide amounts

The eye button in the top bar blurs amounts, chart figures and tooltips in the residents'
pages, for reading the finances in public. Amounts are visible by default and the choice is kept in
that browser; screen readers announce "Hidden amount". The administration is never blurred. It is a
visual aid only: the data is still in the page and the API.

### Finances in the administration

- **Import**: upload and review statements; see [importing statements](importing-statements.md).
- **Classify transactions**: the ledger with an editor for each transaction's category, merchant and
  tags. Original bank fields cannot be edited.
- **Rules** lists conditions, results and status by priority. **Edit** opens one rule at a time.
  Saving a rule does not change existing transactions. **Preview on history** shows the count and
  a sample before you confirm applying the form's values, which may replace manual corrections.
- **Categories and tags**: the financial catalog, with colors. A category or tag can only be deleted
  while it is not in use.
- **Manage statements**: download the original PDFs or delete an import. The confirmation shows
  how many transactions will be removed and how many are backed by other statements.

The tag picker (shared with Contacts and Actions) suggests existing tags as you type, most used
first, and shows each tag's color as a chip. Space, Enter, a comma or leaving the field adds the
typed tag; Backspace in an empty field removes the last one. Up to 30 tags per transaction. New tags
are created only when the transaction or import is saved, so a cancelled or failed save leaves no
orphan tag, and an existing name keeps its color. Financial tags, action labels and contact tags are
three independent catalogs.

<p align="center">
  <img src="screenshots/rules.png" alt="Classification rules, with each priority, condition, result and status" width="900"><br>
  <sub><b>Rules</b> in priority order (synthetic demo data).</sub>
</p>

## Actions

**Actions** (`/actions`) track repairs, improvements and works from the moment someone detects them
until they are done. The section is on by default and can be turned off in
[Features](#features-switches).

**Who can do what.** Every active account can create an action, edit any action, change its status,
comment, attach PDFs and paste images. Only the author of a comment or a PDF, or an administrator,
can edit, rename or withdraw that contribution. None of this grants access to the finances'
administration or to accounts.

**Content.** An action has a title (up to 200 characters), an optional description in Markdown (up
to 20,000 characters) and up to 20 labels (up to 100 characters each). Comments accept up to 10,000
characters of Markdown. See [Markdown and images](#markdown-and-images).

### Statuses, list and board

- Statuses: **Detected** (the initial one), **Requesting quotes**, **Voting**, **Approved**,
  **Ordered / paid**, **In progress**, **Done** and **Discarded**. An action can skip, go back or be
  reopened. Each status has its own color, in light and dark themes.
- **Voting** is informational: record the community's decision in a comment or a PDF. There is no
  voting engine, payment processing or automatic link to bank transactions.
- The **List** shows open actions by default. Search the title and description, filter by status
  and by labels (all selected labels must match), and choose **Open**, **All** or **Closed**. Sort
  by action title, status or last activity (click again to reverse); 20 actions per page. Filters
  and sorting stay in the address when you open an action or switch views. On a phone the title,
  status control, activity and counts stack together without horizontal scrolling.
- The **Kanban** board has one column per status, ordered by recent activity, with its own pages of
  20 cards and counts that cover every match. Drag cards between columns on desktop, or use the
  status selector on each card (touch and keyboard). Closed columns accept drops even while their
  cards are hidden. On a phone, choose one column with its count instead of scrolling sideways.
  If a change hides an action, the confirmation links to the corresponding open or closed list.
  An action's header links directly to its comments, attachments and events when enabled.

<p align="center">
  <img src="screenshots/actions-board.png" alt="Kanban board of community actions" width="900"><br>
  <sub>The <b>Actions</b> board (synthetic demo data).</sub>
</p>

### Labels

Labels group actions by topic. A new label gets a color derived from its name, or the color an
administrator saves in [Community labels](#community-labels). Labels are reused across actions and
are independent from financial tags and contact tags.

### Comments

Comments are the last section of an action's page, after its attachments and events, and appear
newest first. Editing or withdrawing a comment keeps its earlier text in the history; a withdrawn
comment links to it. A new comment never conflicts with someone editing the action's fields.

### Markdown and images

The descriptions of actions and events and the comments are written in GitHub-flavored Markdown:
**bold**, *italics*, ~~strikethrough~~, lists and task lists, links, quotes, code, tables and
footnotes. Single line breaks are kept, as in plain text. HTML is shown as text, links to other
sites open in a new tab, and headings are shown smaller than the page's own headings.

- **Write** and **Preview** tabs show the text as it will look before saving.
- **Images:** paste an image (for example a screenshot), drag and drop it onto the text, or choose
  it with **Add image** (handy on phones). The image is uploaded right away and the text receives
  `![name](address)` where the cursor was, like on GitHub; a placeholder marks it while it uploads,
  and saving waits until every upload has finished. Several images upload one after another. When
  the clipboard also holds text (cells copied from a spreadsheet, for example), the text is pasted.
- PNG, JPEG, GIF and WebP images are accepted, up to **10 MiB** each, 16,384 pixels a side and 40
  megapixels; SVG and HEIC are not. Before uploading, the browser turns photos upright, reduces
  them to at most **2,560 pixels** a side and saves them again, which removes their metadata
  (camera, date, GPS position). GIFs are uploaded as they are, to keep their animation.
- Only images uploaded this way are shown as pictures; links to images on other sites are shown as
  links and never loaded. Selecting an image shows it at full size in Juntia's viewer.
- Images are visible to every member, like the text that shows them. Removing an image from the
  text does not delete it: earlier versions in the history may still show it, and it keeps counting
  against the [storage quotas](deployment.md#storage-quotas-and-purging). Only administrators
  can delete an image permanently, in [Free up space](#free-up-space); the texts then show "Image
  not available".
- Images in an action's texts follow the Actions switch, and images in event descriptions follow
  the Events switch.
- The history shows the Markdown source, line by line.

### Attachments

- Save the action first, then use **Upload PDF** in **Attachments** or drop PDFs onto the picker.
  You can select several at once, also on Android and iOS. They upload one at a time, even if you move to
  another page in Juntia. Keep the tab open and stay signed in. Progress and any failures appear
  above the page, with a link to the action. **Retry** sends only the affected file when possible.
- Each PDF may be up to **20 MiB** (20,971,520 bytes) and each action may have **20 active PDFs**.
  Scanned documents are fine; no parser, OCR or AI reads attachments. Only PDFs are accepted.
- Each PDF also counts against the [storage quotas](deployment.md#storage-quotas-and-purging): a
  per-person budget, administrators included, and a community-wide one, withdrawn PDFs included
  until an administrator purges them.
- The eye icon shows the PDF in Juntia's viewer, an authenticated preview on the portal's own
  address (on phones and tablets, and where the browser cannot show PDFs inside a page, in a new
  tab); the download icon saves it. The author or an administrator can also rename it
  (the `.pdf` extension and the content are kept) and withdraw it.
- PDF contents never change: to correct a document, upload a new one and withdraw the old one.
- **Withdrawing** frees an active slot but **does not erase the file**: it stays visible and
  downloadable to every member in the history, and keeps counting against the quotas, until an
  administrator deletes it permanently in [Free up space](#free-up-space). The interface warns
  about this before withdrawing. A permanently deleted PDF keeps its name, size and checksum in the
  history and is shown as "Permanently deleted", but it can no longer be opened or downloaded.
- Size and format checks are not antivirus scanning: a PDF from another resident is not necessarily
  trustworthy.

### History

**History** opens the action's change history, newest first, 20 entries per page: creation, field,
label and status changes, comments, attachments, renames, withdrawals and permanent deletions. **View changes**
shows a line-by-line comparison (additions in green with `+`, removals in red with `-`, unchanged
lines once); labels are compared one by one, and very large edits show both complete versions.

Each entry keeps the author's name **at that moment**: renaming, deactivating or deleting an
account does not rewrite earlier entries, and account identifiers are never reused, so a new account
with the same email gains no rights over older contributions. What the technical administrator of
earlier releases wrote shows "Technical administrator". Times are shown in the browser's time
zone.

Actions are never deleted: discard them instead. There is no way to edit the history or delete
content permanently, except an administrator's permanent deletion of a withdrawn PDF's file. Do
not post content that may need to be erased later.

**Concurrent edits.** If someone else saved first, your save is rejected instead of overwriting their
changes: your draft stays in the form, and you can compare it with the current version and keep your
changes on top of it. There is no real-time collaboration; the others learn about new actions,
statuses, comments and PDFs through their [notifications](#notifications).

<p align="center">
  <img src="screenshots/action-detail.png" alt="An action with its status, labels, description and PDF attachments" width="900"><br>
  <sub>An <b>action</b> with its description, labels and PDFs (synthetic demo data).</sub>
</p>

### Turning Actions off

Turning **Actions** off in Features hides the section, shows "Actions turned off" on direct links
and blocks its whole API, downloads and images included (`404 actions_disabled`). Actions,
comments, labels, history, files and images are kept, and turning it on again restores everything.
Events stay available, but their links to actions are hidden until Actions returns. Label and
storage administration keep working.

## Events

**Events** (`/events`) is the community's shared agenda. It is **off by default**: turn it on in
[Features](#features-switches). Every active account can create, edit and delete any event; versions
stop concurrent edits from overwriting each other.

### Agenda

- **Upcoming and ongoing** lists events that have not ended, in date order and grouped by day.
  **Past** lists finished events, newest first. **All** combines both in date order and opens on the
  page that contains today; there, finished events appear muted (and are announced as finished to
  screen readers). **Deleted** is read-only.
- Search by title; pages hold 20 day entries. The agenda refreshes automatically and marks
  **Today** and **Tomorrow** in the community time zone. Back returns from the event to your
  filtered agenda without stepping through individual keystrokes.
- A multi-day event shows a full card on its first day and a **Continues** row on each following day,
  marked **Continues · Last day** on the final one. All rows open the same event.
- An event has a title and an optional location (up to 200 characters each), an optional description
  in [Markdown, with images](#markdown-and-images) (up to 20,000), and either a start and end time or
  a range of whole days. There are no recurring events, invitations, RSVPs or monthly calendar view.
- Everyone is told about new, moved and cancelled events, and reminded of each one the day before,
  through their [notifications](#notifications).

<p align="center">
  <img src="screenshots/events.png" alt="Events agenda grouped by day" width="900"><br>
  <sub>The <b>Events</b> agenda (synthetic demo data).</sub>
</p>

### Event details

- An event opens in a dialog over the current page (the agenda or an action), which keeps its
  filters, page and scroll position. **Close**, Escape, a click outside it or the browser's Back
  button return to it.
- The address gains an `event=<id>` parameter, so reloading or sharing it opens the same dialog.
  Links to `/events/<id>`, such as those in calendar exports, open the agenda with that event.
- The dialog shows **Location**, **Description** and **Related action**, and offers **Edit event**,
  **History**, **Add to my calendar** and **Delete event**.
- **Delete event** asks for confirmation and keeps the event and its history, visible under
  **Deleted**. Deleted events cannot be edited, exported or restored.

### Linked actions

An event can link to one action, and an action can have several events. Pick it in the **Linked
action (optional)** field (type to search), remove it with **Remove link**, or start from the action
with the **+** button of its **Events** (**New event for this action**), which links the new event to
it. The action page shows all its events on a horizontal timeline in date order: finished events
first and muted, a **Now** mark, then ongoing events (marked **Ongoing**) and upcoming ones. The
timeline opens centered on **Now**; drag it sideways, with a finger or the mouse, to move along it.
A click anywhere on an event opens it over the action (a drag does not). The 20 latest finished
events and the next 20 load first; **Load earlier events** and **Load later events**, at its ends,
bring 20 more. **View events for this action** shows them in the agenda. Linking never changes the
action's status.

### Dates and time zone

Events use the community's time zone (`TZ` on the server), even on devices set to another zone.
Date fields show day/month/year, weeks start on Monday and times use the 24-hour clock, in both
languages. A day range is entered with an inclusive last day. Times that do not exist or happen
twice at a daylight-saving change are rejected with a field error instead of being moved.

### Adding events to a personal calendar

**Add to my calendar** offers a prefilled Google Calendar link and **Other calendars (.ics)**, a
download named `event-<id>.ics` for Apple Calendar, Outlook and other apps. Both create **copies**:
later changes or deletions in Juntia are not synchronized, and importing again may duplicate the
event. The description is copied as written, in Markdown, with the addresses of its images made
complete (they open in Juntia, for members who are signed in). The Google link does not need
Juntia's Google sign-in. When a link would exceed 8,000 characters, only the `.ics` file is offered.

### Turning Events off

Turning **Events** off hides the section, clears its data from open browsers and blocks its API
(`404 events_disabled`), images of event descriptions included. Events, their images, links and
history are kept for when it is turned on again.

## Documents

**Documents** (`/documents`) is the community's shared drive, for documents of common interest such
as minutes, rules, plans, quotes or videos of the building. It is **off by default**: turn it on in
[Features](#features-switches). Everything in it is **public to every neighbor**, as the page
reminds above the files: do not upload documents with private information. It does not include the
PDFs attached to actions.

### Folders and files

- Switch between **Grid** and **List**. Compact folders come first, sorted by name, last change or
  size. A folder shows how many files it holds and their size; a file shows its type, size, last
  change and version. The path under the title leads back to the folders above.
- **New folder** creates a folder inside the current one (up to 10 levels and 1000 items per
  folder). Names have up to 200 characters, without `/ \ : * ? " < > |`, and are unique in each
  folder regardless of case.
- **Upload to…** names the destination folder even during a search across folders. The current
  formats and size limits appear beside the visibility reminder. An upload whose name is
  already in use gets a number, such as "Minutes (2).pdf". Accepted files are PDFs; JPG, PNG, GIF,
  WebP and HEIC pictures; Word, Excel and PowerPoint files and their OpenDocument equivalents,
  without macros; plain text and CSV; and phone videos (MP4, M4V, MOV). Each file may take 50 MiB
  and each video 1 GiB by default; administrators change these sizes in
  [Storage](#storage). Files of other types, empty or too large are explained in the
  upload list without sending them.
- **Uploads** shows progress throughout Juntia. The bar tracks bytes sent; checking the file and
  retrying a connection have separate messages. Keep the tab open and stay signed in. Once a file
  is saved, its card is highlighted and a confirmation with **View file** clears after five seconds
  unless focused. Searching by content can take longer. Errors stay until dismissed or resolved.
  An interrupted upload continues where it stopped when you **Retry** it within a day. For an
  invalid file, **Choose another file** keeps the same destination.
- The file name indicates **Preview** or **Download**. The viewer shows PDFs in the browser's PDF
  viewer, pictures, videos, and text and CSV files, CSV files as a table, in the encoding they were
  saved with (large text files show their first MiB). On phones and tablets, and in browsers that
  cannot show PDFs inside a page, PDFs open in a new tab instead. Pictures and videos the browser
  cannot show, such as HEIC pictures outside Safari, say so. Clicking a file opens that preview, or
  downloads the file when it has none; Ctrl-click or the middle button opens it in a new tab.
- **Search all documents**, above the cards, finds folders and files in any folder by name, and
  files by the words inside them, ignoring capitals and accents, 20 at a time: folders first, then
  the files whose name contains the words, then those that only contain them in their text, each
  with an excerpt that highlights them. Each result says where it is, with a link to its folder,
  and works like the cards of a folder: open, select, download together, or use its options.
  Emptying the box shows the folder again.
- Juntia reads the text of PDFs, Word, Excel and PowerPoint files and their OpenDocument
  equivalents, and text and CSV files; scanned pages and JPG, PNG, GIF and WebP pictures are read
  with OCR, on the server itself. Each file is read in the background shortly after its upload, and
  while some are waiting the search says how many cannot be found by their text yet. Only the
  current version of each file is searched; videos and HEIC pictures are found by name only.
  **Info** says whether the text of a file is searchable.

<p align="center">
  <img src="screenshots/documents.png" alt="Documents: the box that searches all documents above folders and files as cards, two of them selected for one ZIP download, and the options menu of a folder, with Delete in red" width="900"><br>
  <sub><b>Documents</b>, with a selection and the options of a folder (synthetic demo data).</sub>
</p>

### Options menu

The **⋮** button at the top right of each card offers:

- **Preview** (PDFs, pictures, videos, text and CSV files) and **Download**; a folder downloads as a
  ZIP file with everything inside it.
- **Select**, like the card's checkbox. With items selected, a bar shows how many there are and what
  they hold, and **Download ZIP** downloads them together (up to 100 items, 5000 files and 10 GiB).
  Selection follows you across folders, searches and pages while you stay in Documents. **View
  selection** shows each location and lets you remove individual items. A selected folder already
  includes its contents, so choosing a file inside it does not add it to the ZIP or the size twice.
- **Rename** (files keep their extension), **Move to…** (choose the destination folder) and **Upload
  new version** (a file of the same type, which becomes the current one; earlier versions stay
  downloadable from **Info**), for those allowed to change the item.
- **Info**: type, size, location, who uploaded or created it and when, whether its text is
  searchable, its versions and its [history](#document-history).
- **Delete**, in red, for those allowed to delete the item. After a confirmation it disappears for
  everyone, with everything inside it; only administrators can restore it or delete it
  permanently, in [Deleted documents](#deleted-documents).

The menu works with the keyboard (arrows, Home, End and Escape) and only lists what you may do.

### Permissions

Every account can create folders and upload files. Who can rename, move, upload new versions and
delete is chosen in [Features](#features-switches), below the Documents switch:

- **Whoever created them** (default): each neighbor changes the files and folders they created. A
  folder can only be deleted by whoever created everything inside it.
- **Only administrators**: neighbors add files and folders, and only administrators change or
  delete them.
- **Every neighbor**: anyone changes or deletes any file or folder.

Administrators can always change everything.

### Document history

**Info** shows the history of the file or folder as a timeline beside its details, newest first:
who created or uploaded it, uploaded each new version, renamed it, moved it, deleted, restored or
permanently deleted it, and when, with the names and folders involved. **Hide history** folds the
timeline away, and Juntia remembers it for the next items until **Show history**. It records who did
what, not what changed inside the files, which are never compared.

### Turning Documents off

Turning **Documents** off hides the section, clears its data from open browsers and blocks its API
(`404 documents_disabled`). Folders, files, their versions and history are kept for when it is
turned on again, and **Storage**, **Free up space**, **Deleted documents** and **Document reading**
keep working in the administration.

## Neighbors

**Neighbors** (`/neighbors`) is the private directory of the community, for every account:

- It lists the names, emails and phone numbers of the active accounts with a dwelling, grouped by
  dwelling. Pending and deactivated accounts, and administrators without a dwelling, are not shown;
  dwellings without active residents still appear.
- Each email has a link and a copy button (with instructions to copy it manually when the browser
  does not allow it); phone numbers open the device's dialer. Juntia itself never sends messages or
  places calls. Your own card shows **You**.
- The community president has a gold medal next to their name, with a "Community president" tooltip
  on hover, focus or touch.
- Account state, last sign-in and ownership coefficients are not part of the directory.
- Use **Go to dwelling** to find a door directly. With a saved layout you can switch between
  **Floor plan** and **List** by floor, keeping the person found by search highlighted.
- Until a [layout](#dwelling-layout) is saved, dwellings follow a natural order: labels starting with
  a number sort as floors (`2 A` before `10 A`), a few Spanish floor names (ground floor, mezzanine
  and attic) are recognized, and other labels sort naturally.

Phone numbers are optional. Residents add theirs in **My profile** (the form says it is visible to
signed-in neighbors); administrators can set them too. They accept 7 to 15 digits with an optional
leading `+`, and spaces, dots, hyphens and parentheses are removed. Numbers are not verified and are
never used to sign in.

<p align="center">
  <img src="screenshots/neighbors.png" alt="Neighbors directory laid out by floors" width="900"><br>
  <sub>The <b>Neighbors</b> directory with a saved layout (synthetic demo data).</sub>
</p>

### Dwelling layout

In **Settings > Dwellings**, **Arrange dwellings** lays the directory out like the building:

- Create **zones** for blocks, entrances or detached homes. Each zone has fixed columns and ordered
  rows with optional names; put the upper floors first. Names never change the order.
- Under **Neighbors view**, **Show row names** and **Show column names** control the directory's
  headings; both are off by default. Hidden headings take no space.
- Drag a dwelling by its handle into a cell, or use **Move…** to pick a zone, row and column.
  Dropping on an occupied cell swaps the two dwellings; nothing else moves. Empty cells keep their
  space, so columns stay aligned.
- Rows and zones move up and down, and columns are added or removed across every row. Removing a
  part of the layout that holds dwellings asks first and returns them to **Unplaced**; dwellings and
  accounts are never deleted.
- Everything stays in a draft: **Preview** shows the directory as it will look, and **Save layout**
  publishes it for everyone. Cancelling or closing with changes asks before discarding them, and a
  failed save keeps the draft. If the layout was saved meanwhile, for example by another
  administrator, **Load saved version** replaces your draft with it. Drafts are never stored in the
  browser.
- On narrow screens each zone scrolls sideways on its own. Touch dragging uses the handle, and the
  keyboard can drag with Space, the arrow keys and Escape.
- After the first save, new or unplaced dwellings appear under **Other dwellings**. Renaming a
  dwelling or changing its residents does not move it.
- Limits: 50 zones, 100 rows per zone, 24 columns and 10,000 cells in total; names up to 150
  characters.

### Community president

In **Settings > Users**, the **Presidency** card shows the current holder. **Change president**
offers the active neighbors, accounts with a dwelling, by name and dwelling, and **Unassigned**; the
confirmation describes the transfer. There is a single holder, and the designation belongs to the
person, not the dwelling.

The presidency grants no permissions: the administration needs the administrator role.
Editing the holder's name, phone or dwelling keeps it; deactivating or deleting the holder, or
changing their email, clears it (the confirmation warns first), and so does leaving an
administrator holder without a dwelling. Reactivating does not restore it. If two administrators
change it at once, the later change is rejected instead of overwriting the first.

## Contacts

**Contacts** (`/contacts`) is the community's shared address book of services and useful people,
separate from the Neighbors directory, accounts and dwellings. Every active account can create, edit
and delete any contact, whatever the state of the Actions switch.

- A contact has a name (required) and a company or service (up to 150 characters each), one email
  and one phone (at least one of the two), plain-text notes (up to 20,000 characters) and up to 30
  colored tags. Creating a contact never creates or invites an account.
- Invalid fields are highlighted one by one, without losing the draft. As in the action editor,
  closing a changed form with Escape, Cancel, the close button or a click outside offers **Keep
  editing** or **Discard changes**. Unchanged forms close immediately.
- Search covers every field and tag, ignoring case and accents, and also matches formatted phone
  numbers. Column headers sort in either direction, with empty values last. Pages hold 50 contacts;
  the search, sorting and page stay in the address. Narrow screens show cards instead of the table.
- Clicking a name opens the contact's details with buttons to email or call (disabled when the
  channel is missing). The menu of each contact offers **Edit**, **History** and **Delete**.
- Tags are created or reused when the contact is saved, with the same picker as financial tags.
  Administrators rename and recolor them in [Community labels](#community-labels); tags cannot be
  deleted globally.
- **History** shows each change with its author, date and the values before and after, including tag
  names and colors.
- **Deleting** a contact removes it from the address book but **keeps its details and history,
  readable by every member**; the confirmation says so. There is no restore or permanent erasure.
  Administrators can browse removed contacts in [Deleted contacts](#deleted-contacts).

<p align="center">
  <img src="screenshots/contacts.png" alt="Shared contacts address book" width="900"><br>
  <sub>The shared <b>Contacts</b> (synthetic demo data).</sub>
</p>

## Accounts and sign-in

### Invitations

There is no public registration: apart from the administration account of a new installation (see
[roles](#roles)), every account starts with an invitation. In **Settings > Users**, **Invite user**
takes a name, an email (unique, compared without case), an optional phone number, the
**Administrator** checkbox and a dwelling (create it first). Only administrators may have **No
dwelling**.

- The email contains a single-use link, valid for **72 hours**, to choose a password or, when
  configured, to continue with Google. It names the community. Passwords need at least 10
  characters (at most 72 bytes; longer ones are rejected, not truncated), administrators' included.
- The link carries its token after `#`, so it never reaches server logs; the page removes it from
  the address bar, and it is used only when the person saves a password or continues with Google.
  If the page is reloaded before that, open the email again.
- The users list shows each account's status (**Pending activation**, **Active**, **Deactivated**),
  the invitation state (**Not sent**, **Delivery pending**, **Accepted by the mail server**, **Delivery
  failed**, **Link expired**), the sign-in methods and the **Last sign-in** (**Never** before the
  first one).
- If sending fails, the account stays pending and the failed link is invalidated: fix the email
  settings and use **Resend invitation**, which creates a new link and invalidates the old ones.
  **View invitation** takes you to the saved account, so there is no need to create it again.
  Acceptance by the mail server does not mean the invitation reached the inbox.

### Signing in and recovering a password

Everyone, administrators included, signs in at `/login` with their email and password, or with
Google when it is linked, and gets the same kind of session; administrators then open the
administration from the user menu. After signing in, Juntia returns to the page that asked for it,
administration pages included.
**Forgot your password?** sends a single-use link valid for **one hour** to active accounts only.
The answer is the same whether the account exists or not, and the email is sent after answering so
its timing reveals nothing. A reset signs the account out everywhere and cancels other links. The
email is sent by the running process, not a durable queue: request another link if the server
restarted meanwhile.

Sign-in attempts are throttled: 10 per email and 50 per client address every five minutes. An
administrator's 10 attempts count per client address, so failures elsewhere never lock them out.

### Managing users

- Sort the list by **User**, **Phone**, **Dwelling**, **Status** or **Last sign-in** (click again to
  reverse), search by name or email and filter by dwelling or expired and failed invitations.
  Sorting stays in the address. Missing phones and **Never** stay last. **More** groups the
  actions to deactivate, reactivate or permanently delete another account.
- Administrators have an **Administrator** badge next to their name, and accounts without a
  dwelling show **No dwelling**.
- Editing the name or dwelling keeps the account. **Changing the email** signs the account out,
  cancels its links, removes its password, unlinks Google, clears the presidency and sends an
  invitation to the new address (when the account is reactivated, if it is deactivated).
- **Administrator**, in the edit dialog, gives or takes the role. It applies at once, without
  signing the person out: their browser notices within 30 seconds, or right after the server
  refuses an administration request, and the administration page of someone who lost the role then
  closes. A dwelling is required unless the account is an administrator, so taking the role from an
  account without a dwelling needs a dwelling too.
- At least one active administrator always remains: taking the role from the last one, or
  deactivating, deleting or changing the email of that account, is refused. Nobody changes their own
  role or email, or deactivates or deletes their own account: ask another administrator.
  Administrators manage other administrators like any account.
- **Deactivate** signs the account out and cancels its links immediately. **Reactivate** lets an
  activated account sign in again without restoring old sessions; accounts never activated get a new
  invitation.
- **Delete user** asks you to type the account's email, then permanently deletes the account with its
  sessions, links and Google link. Its dwelling, if any, the finances and the other accounts stay,
  and so do the actions, comments, PDFs and history the person wrote, under the name they had. To
  start over with the same email, invite it again: the new account starts pending, with no history
  and no access to the old one. Dwellings cannot be deleted.

<p align="center">
  <img src="screenshots/users.png" alt="Administration users page" width="900"><br>
  <sub><b>Users</b> in the administration (synthetic demo data).</sub>
</p>

### My profile

The avatar menu opens **My profile**, for every account, administrators included:

- The header says **Neighbor account**, **Neighbor and administrator account** or, for an
  administrator without a dwelling, **Administrator account**.
- Everyone edits their name and contact phone, and sees their email, dwelling (**None** without
  one), ownership coefficient (when the feature is on and the account has a dwelling) and last
  sign-in. Administrators manage the email and dwelling in [Users](#managing-users).
- **Change password** needs the current password and signs the account out on every device,
  cancelling any recovery link. **Sign out of all my sessions** does the same without changing the
  password.
- **Link Google** and **Unlink Google** manage Google sign-in (see below). Accounts that only use
  Google can request a link to create a **Local password**.
- **Notifications** chooses which ones the account receives and turns them on for that device (see
  [notifications](#notifications)).

### Google sign-in

Optional and invitation-only: Google is another way to sign in, not a way to register or to prove
membership. Configure it as described in [configuration](configuration.md#google-sign-in).

- On the invitation page, **Continue with Google** requires a Google account with the same verified
  email and consumes the invitation. The account takes its name from the Google profile (given name
  and family name, or the full name) when it is valid, and keeps the name given in the invitation
  otherwise. Everyone can change it in **My profile**; later sign-ins never overwrite it.
- Existing accounts, administrators included, sign in with their password and choose **Link
  Google** in **My profile**, confirming their current password. Matching emails alone never link
  accounts.
- Later Google sign-ins match the linked Google account and require the account's current email.
  Another Google account, an address that was never invited, a deactivated account, an expired
  invitation or a revoked link get no access. Google never grants a role: an account linked to
  Google opens the administration only while it has the administrator role. An administrator, like
  anyone, may also sign in with Google alone, without a password.
- **Unlink Google** requires a local password and signs the account out.
- Juntia asks Google only for `openid email profile`, loads no Google script on its pages and keeps
  no Google token. An attempt expires after ten minutes and belongs to the browser that started it.
- Google may refuse embedded browsers inside other apps (`disallowed_useragent`): use a regular
  browser.
- Removing the configuration hides the Google button without deleting links or signing anyone out.

## Administration

Administrators manage the community at `/admin`, which they open with **Administration** in the
sidebar or user menu. Finances are described [above](#finances-in-the-administration); users and the
presidency in [accounts and sign-in](#accounts-and-sign-in) and [Neighbors](#community-president).

### General

**General** sets the community name (up to 150 characters), shown in the header, the browser tab,
home-screen shortcuts and the web app manifest. It is independent of the bank account: changing it
does not affect the IBAN, the transactions or pending imports.

### Features switches

**Features** turns parts of Juntia on and off for the whole community, without restarting or
rebuilding anything:

- **Ownership coefficients** (on by default): see [dwellings](#dwellings-and-ownership-coefficients).
- **Actions** (on by default): see [turning Actions off](#turning-actions-off).
- **Events** (off by default): see [turning Events off](#turning-events-off).
- **Documents** (off by default): see [turning Documents off](#turning-documents-off). Once it is on,
  **Who can change shared documents** appears below it: see [permissions](#permissions).

Each switch saves immediately and only administrators can change it. The values live in the
database, so they survive restarts and backups, and the server applies them on the next request. Open
pages notice within a few seconds (and when they regain focus). Turning a feature off never deletes
its data.

### Dwellings and ownership coefficients

**Dwellings** lists the community's homes and how many accounts each has. Create them before
inviting residents: each resident's account belongs to exactly one dwelling (administrators may
have none), and a dwelling can have several accounts. Dwellings cannot be deleted.

When **Ownership coefficients** is on, each dwelling has a coefficient from 0 to 100 with up to two
decimals, shared by its accounts and shown to them in **My profile**. Coefficients are informational:
they do not need to add up to 100 and nothing is calculated from them. When the switch is off,
coefficients are hidden everywhere and cannot be written, but the stored values are kept; new
dwellings can then be created without one. Turning it on again shows the stored values and "Not set"
for missing ones, and a coefficient becomes required when such a dwelling is edited. The switch does
not affect the percentages in the finances.

### Community labels

**Community labels** (`/admin/labels`) edits the two shared catalogs, **Action labels** and
**Contact tags**, each with its own search and pages, unused entries included:

- Edit a name and a color with a live preview, then **Save label** or **Save tag**. The change
  applies everywhere the label is used, without changing its identity, its assignments or earlier
  history.
- Names have up to 100 visible characters and are unique within each catalog, ignoring case and
  equivalent Unicode forms; colors are six-digit hexadecimal values. If someone else saved first,
  your draft stays and you can compare it with the current version.
- Renaming or recoloring an action label is recorded in the history of every action that uses it.
- New labels come from the action and contact forms; there is no global deletion. Financial tags are
  managed separately in **Categories and tags**. This page keeps working while Actions is off.

### Storage

**Storage** (`/admin/storage`) shows how much space the PDFs attached to community actions, the
images pasted into descriptions and comments and the shared documents use, and sets the limits of
shared documents:

- **Community**: the total against the community quota, with active and withdrawn PDFs and images;
- **Technical administrator**: the PDFs and images that the technical administrator of earlier
  releases uploaded, which count only towards the community quota; it appears only while some
  remain;
- **Documents**: shared documents have their own quotas. The card shows current files, earlier
  versions, deleted documents not yet purged and unfinished uploads, plus **Uploaded by the
  technical administrator** while files of the technical administrator of earlier releases remain.
  Links to earlier versions and deleted documents show what could be freed. Withdrawn PDFs and
  images also link to their lists under **Free up space**. Following a link deletes nothing;
- **Server disk**: the free space against the reserve kept for uploads and imports;
- **Shared documents limits**: the largest file and video that can be uploaded to
  [Documents](#documents) and the documents quotas per neighbor and for the community. Each has a
  slider between its minimum and maximum, which stops at round sizes, and a box to type an exact
  size in MiB or GiB, which moves the slider. Fractions of a GiB must give a whole number of MiB.
  The (i) next to each name explains it on hover, focus or tap.
  **Save limits** applies them at once to new uploads, and the page warns when a quota is below
  what is already stored. **Change the limits**, on the Documents card, leads here.
- **Storage by neighbor**: each person who stored files, administrators and deleted accounts
  included, against the personal quota of PDFs and images and against the documents quota, with the
  number of document versions they keep. Everyone has the same quotas. The people using the most
  space come first; each column header sorts by that column, and a second click reverses it.

The action quotas and the reserve are server settings; the quotas, the reserve and the permanent
deletion (purge) are explained in [storage quotas and purging](deployment.md#storage-quotas-and-purging)
and, for documents, in [shared documents](deployment.md#shared-documents).

<p align="center">
  <img src="screenshots/storage.png" alt="Storage page: the limits of shared documents, each with a slider between its minimum and maximum, a box for an exact size in MiB and an (i) explanation, above a sortable table of each neighbor against the PDFs and images quota and the documents quota" width="900"><br>
  <sub><b>Storage</b> in the administration (synthetic demo data).</sub>
</p>

### Free up space

**Housekeeping** gathers what keeps using space or is kept as an archive, and the reading of the
documents: **Free up space**, [Deleted documents](#deleted-documents),
[Document reading](#document-reading) and [Deleted contacts](#deleted-contacts).

**Free up space** (`/admin/cleanup`) lists the files that stay on the server until an
administrator deletes them permanently, each list 5 per page with a box that finds files by name,
ignoring capitals and accents. Previews open in the same viewer as in [Documents](#folders-and-files):

- **Withdrawn PDFs**: the withdrawn PDFs that still use space, the latest withdrawn first, each with
  its size, uploader, withdrawal date and action. The eye shows it and the arrow downloads it, also
  while Actions is turned off. **Delete permanently** removes a file for good after a confirmation
  that names its action and the space it frees.
- **Images in texts**: every stored image with a thumbnail, which shows it at full size, its size,
  dimensions, section, uploader and upload date, the newest first. **Delete permanently** removes it
  for good after a confirmation; the texts and history entries that show it then say "Image not
  available".
- **Earlier versions of documents**: the replaced versions of shared documents, the latest uploaded
  first. Each can be previewed (PDFs, pictures, videos, text and CSV files), downloaded and deleted
  permanently; the current version of a file is only deleted with the file.

### Deleted documents

**Deleted documents** (`/admin/deleted-documents`) lists what was deleted from
[Documents](#documents), newest first: each file or folder with its size, where it was, who deleted
it and when. **Info** shows its details, versions and history. **Restore** puts it back, with
everything deleted together with it, where it was (or at the top level if that folder no longer
exists; a number is added to its name if it is in use there). **Delete permanently** removes its
files, every version included, for good after a confirmation that shows the space it frees; its
name and history stay. The page keeps working while Documents is off.

### Document reading

**Document reading** (`/admin/document-reading`) follows how Juntia reads the text of the shared
documents for their [search](#folders-and-files), with the documents that already existed when the
feature arrived included:

- **Progress**: how many files have been processed, including unsuccessful attempts, and which
  one is being read and since when. **Show failed files** filters the list to the failures. The
  breakdown distinguishes files with text, without text, that could not be read, waiting, read
  with OCR or only in part (very long files), and those found by name only (videos and HEIC pictures).
- Whether OCR is available, with the version of Tesseract and its model, which follows the
  server's language (`APP_LANGUAGE`). Without it, scanned pages and pictures wait until it is
  installed.
- **Files**, 20 per page and filtered by their state: where each one is, how it was read and when,
  or why it could not be (protected with a password, damaged, too large or too slow to read).
  **Read again** reads a file again, and a button above reads again every file that failed.

The page follows the reading while files are waiting, and keeps working while Documents is off.

### Deleted contacts

**Deleted contacts** (`/admin/deleted-contacts`) is a read-only archive of the contacts removed from
the address book, with their details and history.

## Home-screen installation

Juntia can be added to a phone's home screen: on iOS Safari with **Share > Add to Home Screen**, on
Android Chrome with **Install app** or **Add to Home screen** when offered. Outside `localhost` this
needs HTTPS, and the wording depends on the device. The shortcut uses the community name and the
community-building icon (including a maskable icon for Android); re-add an existing shortcut to
refresh them.

Nothing is cached for offline use. A service worker (`/sw.js`) is installed only on the devices
where [notifications](#notifications) are turned on, and it only shows them. The manifest is
requested with credentials, so an access gate in front of Juntia can authorize it.

<p align="center">
  <img src="screenshots/mobile.png" alt="Juntia on a phone" width="320"><br>
  <sub>Juntia on a phone (synthetic demo data).</sub>
</p>
