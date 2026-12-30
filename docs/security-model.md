# Security model

Juntia is a single-community application, not a multi-tenant service.
Financial reads require the session of an active account: an invited resident or
an administrator. Accounts without the administrator role can view community
financial movements but cannot write financial data or access statement
metadata, original bank PDFs, user management, or AI operations. Community
actions are intentionally collaborative as described below.
An external access policy can provide defense in depth; apply it to every allowed
hostname/access route and prevent direct origin bypass when using one.
Allowing a second URL does not create a separate community or bypass login.

## Administrator accounts

Administrators are ordinary accounts with an administrator role, stored in the
database. There is no shared or environment-defined administrator credential, no
separate administrator sign-in (the `/api/admin/auth/*` endpoints of earlier
releases are gone) and no default account: the `ADMIN_USERNAME`,
`ADMIN_PASSWORD` and `ALLOW_INSECURE_LOCAL_ADMIN` settings of earlier releases
are ignored, and startup logs a warning naming each one still set, never its
value, until it is removed.
Set a unique `AUTH_SECRET` in the server environment and keep `.env` readable
only by the deployment owner. Environment variables are not an encrypted secret
store and remain visible to privileged host/container operators. Never prefix
server secrets with `VITE_`.

**First run.** A new installation, seeded without accounts, offers its first
visitor the creation of the administration account: `GET /api/auth/setup` tells
whether the offer is open, and `POST /api/auth/setup` with a name, email and
password creates an active administrator without a dwelling and signs it in. It
has the Origin and `X-Juntia-Request` checks, body limit and password policy of
the other account endpoints, and is throttled to 5 attempts per email and 20 per
client address per hour. One atomic update closes the offer as the account is
created, so simultaneous requests cannot create two administrators; later
requests get `409 setup_unavailable`. The offer stays closed once any account
exists (`python -m juntia.admins invite` also closes it), and migration `0024`
leaves upgraded installations closed, also those without accounts. Until the
account exists, **anyone who can reach the server can create it** and administer
the community: create it right after the first start, while Juntia is reachable
only from the server itself (or through an SSH tunnel to it) and before
publishing its hostname, then check that `GET /api/auth/setup` answers
`{"available":false}`.

**Authorization.** `/api/admin/*` requires a signed-in account with the role:
without a session it answers `401 authentication_required`, and for a signed-in
account without the role `403 administrator_required`. The role is read from the
database on every request, with the account's status and session, so granting or
revoking it applies at once, without signing anyone out; administrative changes
check it before their body is received and again when they run. The browser
re-reads the session every 30 seconds and right after a refused administration
request, then closes an open administration page; that is a convenience, not the
protection. Administrative writes keep the Origin and anti-CSRF checks of every
change.

**Managing the role.** Administrators invite accounts, with or without the role,
and manage other administrators like any account: give the role only to people
trusted with the whole community's data. A change that would leave no active
administrator (taking the role from the last one, or deactivating, deleting or
changing the email of that account) is refused with `409 last_administrator`;
these changes are serialized under one lock, so two administrators cannot remove
each other at once. Nobody changes their own role or email, or deactivates or
deletes their own account (`409 cannot_modify_self`): another administrator must.
A dwelling is required unless the account is an administrator
(`422 dwelling_required`).

**Command line.** `python -m juntia.admins` lists the administrators, grants and
revokes the role with the same rules (it never revokes the last active
administrator), invites a pending administrator and prints one-time activation or
password links for every configured origin, without sending email. It needs the
application's settings and database, that is, a shell on the server or in the
container: whoever has that access already controls the data. A printed link
gives access to its account until it is used or expires (72 hours for an
activation, one hour for a recovery): do not paste it into tickets, chats or
logs. See [administrators](deployment.md#administrators).

`docker-compose.local.yml` has no administrator credentials either: a new local
database offers the same first-run screen. Local Compose fixes the published
address to `127.0.0.1`; never expose it through a proxy, tunnel, or shared
network. `LOCAL_PUBLIC_ORIGIN` is passed to `PUBLIC_ORIGIN`; list only HTTP
origins whose hostname is `localhost`, `127.0.0.1`, or `::1` there, because the
local stack uses non-Secure cookies. Database passwords and `AUTH_SECRET` still
require unique local values.

The server verifies bcrypt password hashes and stores only hashes of random
session tokens. Every account, administrators included, gets the same session
cookie, `juntia_user`: host-only (no Domain attribute), HttpOnly and SameSite
Strict, with Secure enabled in production and Path `/api`. It is not
automatically shared between hostnames; sign in on each hostname separately.
Adding an origin alone does not invalidate existing sessions. Secret rotation
invalidates existing sessions after process restart; logout revokes the current
token. With Compose, recreate the API container after editing `.env` (a plain
restart retains its old environment). Rotate `AUTH_SECRET` when restoring a
backup so old sessions cannot reappear. Signing in and signing out also delete
the `juntia_admin` cookie that earlier releases gave the technical
administrator, whose sessions migration `0024` removed. Same-origin
POST/PUT/PATCH/DELETE requests, including sign-in and the first-run setup,
require exactly one configured Origin and `X-Juntia-Request: 1`. Google's GET
callback has separate protocol state, browser binding, nonce and PKCE protection
described below.

Sign-in uses shared, atomic database counters: 10 attempts per email and 50 per
client address in five minutes. For an administrator, the 10 attempts count per
client address and email, like the technical administrator's sign-in of earlier
releases: failures from one client never lock an administrator out elsewhere.
Changing emails or untrusted forwarded headers does not evade the address limit.
Successful attempts also count. These counters survive process restarts and
expire at the window boundary. The legacy `State.login_attempts` field is no
longer used for authentication. When an account does not exist or cannot sign in
with a password, the password is still checked against a placeholder bcrypt
hash, so the answer takes as long as a real check; empty or overlong passwords
never match, not even that placeholder. Clients behind the same trusted address
share its allowance. A neighbor's per-email counter is shared by every client,
so whoever knows that email can keep its password sign-in throttled, five
minutes at a time; existing sessions and Google sign-in are not affected. Distributed
attacks still require appropriate proxy/access-policy protection. The client
address is the proxy's unless `TRUSTED_PROXY_IPS` lists it: with Docker, a proxy
on the same host reaches the container from the Compose network's gateway, not
`127.0.0.1` (see [trusted proxies](deployment.md#trusted-proxies)). Without that
setting, every visitor shares the proxy's allowance.

Administrators write under their own account and name, like everyone. What the
technical administrator of earlier releases wrote (actions, comments, PDFs,
images, events, contacts and all their history entries, and shared documents)
is returned with the fixed author label "Technical administrator" (in
`APP_LANGUAGE`) instead of its login name, and the interface renders it in the
reader's own language.

Cookie names do not use the `__Host-` prefix, because that prefix requires
`Path=/` while Juntia scopes its session cookie to `/api` (and the short-lived
Google sign-in cookie to `/api/auth`). Without it, a site on a sibling subdomain
of the same registrable domain (for example `other.example.com` next to
`juntia.example.com`) could set a cookie with the same name for the parent
domain. The server uses the last of duplicate cookies, so such a planted cookie
could sign a visitor into an account chosen by the attacker. Host Juntia on a
domain whose sibling subdomains you control, and do not let untrusted parties
publish content on other subdomains of it.

## Accounts and invitations

Only administrators can create dwellings and invite accounts. There is no public
registration: apart from the first-run setup of a new installation (see
[administrator accounts](#administrator-accounts)), every account starts with an
invitation. Emails are validated, normalized, and uniquely constrained. A
resident belongs to exactly one dwelling, and an administrator to one or none;
the dwelling's coefficient is shared metadata, not an authorization boundary.
Every active account can read the same community ledger.

Passwords of every account, administrators included, use bcrypt, with a minimum
of 10 characters and a maximum of 72 UTF-8 bytes; overlong inputs are rejected,
never silently truncated. Password forms count Unicode code points for the
minimum and show localized inline errors without exposing storage details.
Session and account-link tokens are random, purpose-bound, and stored only as
hashes bound to `AUTH_SECRET`. Every account has the single session cookie
described above; the interface's logout revokes it and clears private caches.
Sessions expire 168 hours after sign-in by default, not after inactivity; `SESSION_HOURS` can set
the lifetime from 1 to 168 hours for newly issued sessions. Existing sessions keep their original
expiry. A longer lifetime also extends the time a stolen cookie can be used.

Invitations expire after 72 hours and recovery links after one hour. Acceptance
requires an explicit password-submission POST or a verified Google callback
after same-origin initiation from the invitation. GETs from email scanners do
not consume invitation links. Tokens are
single-use and consumed atomically. Changing a password or email, or disabling a
user, revokes that account's sessions and outstanding links. Reactivation never
resurrects old sessions. A disabled or unactivated account cannot use password
recovery to obtain access. The last connection records successful password or Google
authentication, not browsing activity.

The profile, available to every account, resolves its owner exclusively from the
authenticated session, never a client-supplied user ID. Display name and contact
phone are self-editable; email, dwelling, coefficient, role and account state
remain administrator-managed, and administrators cannot change their own role or
email in the administration either.
Password changes require the current password, are throttled separately, and
recheck session/account validity after password verification. Password changes
and the explicit all-devices logout revoke sessions and pending account links
without updating the last-login timestamp.

Permanent account deletion is administrator-only, refused for one's own account
and for the last active administrator, and requires the current
record version and matching normalized email as explicit confirmation. The user
row is locked while its session/token/Google-flow records and then the user are
removed in one transaction. A failed deletion rolls back revocation as well.
Dwelling and finance records are not deleted. A fresh invitation can reuse the
email but not the deleted account's ID; old sessions and links do not transfer.
Google consent outside this application and expiring abuse-prevention counters
are unaffected. No self-service or anonymous user-deletion endpoint is exposed.

The authenticated neighbors directory exposes only dwelling labels and the IDs,
names, account emails and voluntarily supplied/admin-managed contact phones of
active accounts with a dwelling.
This community-only email visibility is intentional. It excludes pending/disabled accounts,
accounts without a dwelling, roles, credentials, invitation details,
coefficients and last-login information. Its API uses the same authenticated
reader gate as financial data; no anonymous directory is available.
Phone entry explicitly discloses community visibility and may be left blank.
Numbers are normalized to digits with an optional leading `+`; dialer control
characters and URI schemes are rejected before producing `tel:` links.
Contact phones are not verified identities or authentication factors. Updating
a number does not change credentials, revoke sessions or count as a login.

Login is limited to 10 attempts per email (per client address and email for
administrators) and 50 per client address per five-minute window. Recovery is limited to 5 requests per
identity and 20 per client per hour, like the first-run setup; invitations sent
by administrators to 10 per identity and 200 per client per hour. Token
submissions are separately limited. Counters are persisted and expired records
are cleaned up. Trust only configured proxies for the client address.

SMTP secrets remain in server configuration. STARTTLS/implicit TLS verifies
certificates; plaintext is restricted to explicit loopback development. SMTP
calls have bounded timeouts and do not hold the financial-state lock. Failures
are logged without exception strings or recipient/token values. Administrator
actions surface send failures while retaining recoverable pending records.
Public recovery responses stay neutral to avoid exposing account existence;
SMTP delivery runs after the response so its latency cannot disclose membership.
Operators must monitor sanitized delivery failures; in-process recovery mail
may need to be requested again after a server restart. SMTP acceptance is not
proof of final delivery. No raw session, invitation or recovery token is
returned by a production API; only `python -m juntia.admins`, run on the server,
prints invitation and recovery links.

Email links use only the first normalized origin in `PUBLIC_ORIGIN`, carry tokens in fragments, and
are removed from the browser address bar when opened. Do not add third-party
analytics to these screens. Tokens and passwords must not enter logs, browser
storage, screenshots, or monitoring payloads. Preserve the no-referrer policy.
Only branding, feature availability, assets, health, the installed version (`/api/version`),
the first-run setup status and account-access flows remain public. The separate
[release check](deployment.md#releases-and-image-tags) requires a session. Only the server
contacts the fixed GitHub Releases endpoint, without forwarding cookies or account data.
Protect backups containing account emails and password hashes; rotating
`AUTH_SECRET` also invalidates restored sessions and account links.

## Google authentication

Google is optional and server-configured through `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`. The application requests only `openid email profile` and never
grants administrator permissions through Google: a Google sign-in opens the
account it is linked to, with the role that account has in the database, so
protect the Google accounts linked to administrators like their passwords. It
neither creates an account nor assigns a dwelling or role from a Google response.
Initial association requires either a valid invitation for that verified email
or an active session and the current local password. This applies to Gmail,
Workspace and third-party email accounts alike: a Google email match is never
sufficient for automatic account linking. The stable Google `sub` is unique in
the database; it is not derived from the email address.

Only invitation activation imports the optional full name from the verified ID
token. The existing account-name validation applies; missing or invalid names
leave the administrator-supplied name unchanged without blocking activation.
Invalid names are logged without including their contents. Google profile names
are not verified legal identities, and later logins or account linking never
overwrite account names.

The server-side code flow uses a short-lived, hashed database state bound to the
browser, origin and (for linking) the account's session/version. State is consumed
atomically before contacting the provider. PKCE verifiers and nonces are derived
from unpredictable state using `AUTH_SECRET`; invitation tokens are never sent
to Google. A separate `juntia_google` cookie is HttpOnly, host-only, scoped to
`/api/auth`, expires in ten minutes and uses SameSite **Lax** for the top-level
redirect from Google. The normal session cookie remains SameSite **Strict**.
Expired/replayed state or cross-browser/origin callbacks fail.

Token exchange and signing-key retrieval use fixed Google HTTPS endpoints,
bounded timeouts and verified TLS, without following arbitrary redirects.
Validation requires an RS256 signature using Google's cached public keys, the
configured audience, Google's issuer, expiry, issue time, nonce, a verified email
and a subject. Authorized-party claims are checked where present/required.
User, invitation and session eligibility are rechecked after the provider
response, so deactivation, resends, logout and password/email changes cannot be
undone by an old linking/activation flow.

Existing local passwords are preserved when linking Google. Google-only users
can add a password via the existing SMTP recovery proof; password creation/reset
retains their Google association and revokes local sessions. Unlinking requires
a local password and revokes sessions. Changing the account email removes both
password eligibility and the Google association until a new invitation is
accepted. Activation is stored explicitly, never represented by a fabricated
password hash.

Google codes, ID/access/refresh tokens, client secrets and raw protocol state
must not enter logs or analytics. No Google token is persisted. Callback query
parameters must be redacted at proxies; production access logs stay disabled.
No third-party Google JavaScript is loaded into pages containing financial data.
Synthetic-provider overrides live only in the disposable browser-test script.

## Shared contacts and retained history

The contacts, contact-tag and contact-history APIs require a current session of
an active account. All members may create, edit and
withdraw any contact and create/edit shared colored contact tags. These rights
do not grant financial, account-management, community-action moderation or
administrative permissions. Contact tags are separate from both other catalogs,
and contacts do not depend on the community-actions feature flag.

Mutation authentication shares the account/session-locking and revalidation
helper used by community actions, without adopting that domain's feature gate
or ownership rules. Versions and database serialization reject stale edits or
removals. Origin/header protection applies to every mutation. A change and its
server-authored history event are one transaction; rejected and unchanged saves
do not create events. Contacts never advance the financial import revision.

Removal is logical, not erasure: former contact details, notes, tag snapshots
and authorship remain readable by authenticated members in the history. Actor
IDs/names are historical snapshots, not cascading references to accounts.
The deletion confirmation discloses retention. Only administrators
can enumerate removed contacts through `/api/admin/contacts/deleted`; the
individual history retains its existing authenticated read-only access.
There are no application
endpoints for editing/deleting history or restoring removed contacts, and the
schema downgrade refuses to silently destroy contact/tag/history data.
This is an application audit trail, not a tamper-proof external log.

Notes are rendered as plain text. Emails and normalized phones are validated
before constructing mail/dialer links, and colors accept only six-digit hex.
Copying requires browser clipboard permission or an explicit manual fallback.
Opening a link delegates to the device, not an SMTP or telephony service.
Private queries are cleared on logout, revocation, identity changes and changes of
the administrator role, and responses from the previous identity cannot
repopulate that cache.

## Community actions and retained PDFs

`/api/actions` requires a session of an active account for
every read, mutation and download, including historical documents. Community
actions deliberately allow every member to create and edit any action or change
its state. This does not grant financial write access or access to administration.
Only a contribution's author or an administrator can edit or withdraw a
comment, or rename or withdraw a PDF. Parent-action identifiers are checked when
resolving comments and attachments.

Actors and timestamps are resolved on the server. Mutations recheck the session
after acquiring account/session locks, and after staging uploaded content.
Per-action serialization and resource versions prevent stale overwrites and
overruns of the 20-active-PDF limit; the byte quotas below are additionally
serialized across all actions. Each mutation and its audit event share a
database transaction; rejected/no-op edits do not invent history. Action changes
do not advance the financial import revision.

The history is append-only through the application, not a tamper-proof external
audit log. Previous text, actor names at the time of the action and withdrawn
PDFs remain visible to all authenticated members, including after the original
author changes name, is deactivated or is deleted. Actor IDs are snapshots;
account IDs are not reused, so a newly invited account cannot acquire ownership
of an earlier account's contributions. The interface discloses this retention.
There is no endpoint to delete actions, comments or history entries. The only
permanent deletion is an administrator's purge of a withdrawn PDF's file (see
[storage quotas and retention](#storage-quotas-and-retention)), which keeps its
record and history. Do not publish content that must later be erased through the
ordinary withdrawal controls.

Each PDF is limited to 20 MiB, with at most 20 active PDFs per action. Multiple
selection uses one bounded request per file. Basic filename, header (`%PDF-`) and
end-of-file (`%%EOF`) checks are not antivirus scanning, authenticity
verification or complete PDF validation. Do not treat a member-uploaded PDF as
trusted content. No banking parser, OCR or AI service receives these attachments.

Downloads are served with `Content-Disposition: attachment`. The eye icon opens a
separate, equally authenticated preview endpoint that serves the same file
**inline, on the application's own origin**. Both responses carry
`Content-Type: application/pdf`, `nosniff`, `no-store` and the application's
Content Security Policy (`script-src 'self'`, `object-src 'none'`). Nothing the
server sends may be shown in a frame (`frame-ancestors 'none'`, `X-Frame-Options:
DENY`), except PDFs served inline: the portal shows them in its own viewer, a
frame of the same origin, so they may be framed by the portal's pages and by no
other site (`frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`). The viewer
reads the file's first byte before framing it, so a deleted file or an expired
session is explained instead of shown as the server's raw answer; and it is used
only on computers whose browser shows PDFs inside a page (phones and tablets open
the preview in a new tab). Either way, the browser displays the preview in its
built-in PDF viewer, isolated from the application's pages, and the review found
no way for a document to run script in the application's origin through this
path. Two residual risks remain:

- a resident can upload a convincing fake document, such as a forged invoice or a
  notice asking neighbors to sign in elsewhere, and it is displayed under the
  community's trusted address. Treat member-uploaded PDFs as untrusted, whatever
  address shows them;
- the preview relies on the browser's PDF engine. Flaws in PDF viewers have let
  documents run script before (for example CVE-2024-4367 in outdated versions of
  Firefox), so keep browsers up to date.

There is no setting to turn the inline preview off.

Storage uses immutable, server-generated names in `UPLOAD_DIR/actions`, never
client paths. Upload identifiers make retries idempotent without sharing ownership
across accounts/actions. File staging and publication use compensating cleanup;
after an ambiguous commit, cleanup checks for a retained database reference.
If that check cannot reach the database, it logs the need for reconciliation
and preserves the possible original rather than destroying evidence. Only remove
an orphan after confirming it has no retained attachment record. Back up both
volumes consistently, including withdrawn documents. The schema downgrade guard
refuses to drop a nonempty backlog.

### Markdown texts and pasted images

Action and event descriptions and comments are Markdown. The browser renders them
with `react-markdown` into React elements, never through `dangerouslySetInnerHTML`:
raw HTML is shown as text, link schemes other than `http`, `https`, `mailto` and
relative addresses are dropped, links to other sites open in a new tab with
`rel="noopener noreferrer"`, and footnote identifiers are unique per text. Only
the community's own image addresses (`/api/actions/images/<uuid>` and
`/api/events/images/<uuid>`) are loaded as pictures; any other image is shown as a
link or as its description, so a text cannot make readers' browsers contact other
servers (the Content Security Policy's `img-src 'self' data:` blocks them anyway).
The server stores texts as written and never renders them.

Images are uploaded to `/api/actions/images` or `/api/events/images` and read back
from the same section, which requires an active session and that section's switch
for every upload and every read; an image is never served by the other section.
Uploads are authorized before their body is received and are limited to 10 MiB
plus a 64 KiB envelope; each image is limited to exactly 10 MiB. The server
recognizes PNG, JPEG, GIF and WebP from the bytes (not from the name or the
declared type), reads the dimensions from the header without decoding the
picture, and refuses SVG, HEIC, unknown formats and pictures over 16,384 pixels a
side or 40 megapixels, which could exhaust the memory of the browsers that show
them. For GIFs the size includes the first frame, which browsers make room for
even when it lies outside the declared screen. The size must appear within the
first MiB of the file and a bounded number of segments or blocks, so a crafted
file cannot keep the server scanning. Files are stored under server-generated
names in `UPLOAD_DIR/images` and served `inline` with the recognized type,
`nosniff`, `no-store` and the application's Content Security Policy; upload
identifiers make retries idempotent, and staging and cleanup follow the PDFs'
rules. These checks are not antivirus scanning or complete image validation.

The editors turn photos upright, reduce them to 2,560 pixels a side and encode
them again in the browser before uploading, which removes their metadata
(camera, date, GPS position); GIFs are uploaded unchanged. The server does not
repeat this: it stores the bytes it receives, so an image sent to the API by
other means keeps whatever metadata it has.

Images are shared with every member, like the texts that show them. Removing an
image from a text does not delete it, because earlier versions of the text in the
history may still show it; images have no withdrawal and no history entry of
their own. Their bytes count against the same quotas as the PDFs (see below), and
only administrators can delete one permanently, after which its
address answers `410 image_purged` wherever it appears. A member can paste a
misleading picture, or one showing personal data: treat member images as
untrusted, and ask an administrator to purge an image that must disappear.
Calendar exports copy event descriptions as written, with the community's own
image addresses made absolute; those addresses still require signing in.

### Storage quotas and retention

Withdrawn PDFs stay on disk and remain downloadable from the history, and pasted
images stay stored after they are removed from their text, so storage is bounded
by bytes, not only by the number of active files:

- **Quotas.** Every stored action PDF, active or withdrawn, and every stored
  image counts until it is purged: against its author's quota
  (`ACTION_STORAGE_USER_QUOTA_MB`, 250 MiB by default), administrators included,
  and against the community quota (`ACTION_STORAGE_COMMUNITY_QUOTA_MB`, 2048 MiB
  by default), which also covers what the technical administrator of earlier
  releases uploaded (it has no quota of its own). Withdrawing a PDF or removing an image from
  its text never frees quota, so repeatedly uploading and withdrawing cannot fill
  the disk. Uploads over a quota fail with `409 action_storage_user_quota` or
  `409 action_storage_community_quota`, checked in that order.
- **Serialization.** The quota check and the insert run under a lock shared by
  every upload of PDFs and images (a transaction-level advisory lock on
  PostgreSQL, the single writer on SQLite), so concurrent uploads cannot exceed a
  budget together. A retry with the same upload ID is answered from the stored
  record and never counted twice.
- **Free-disk reserve.** Before an action PDF, an image or a statement import is
  written, the server checks the free space of the uploads volume and keeps
  `MIN_FREE_DISK_MB` (1024 MiB by default) free. It answers
  `507 storage_low_space`, which can be retried later, when the reserve would be
  crossed, when the free space cannot be read, or when the disk fills up while
  writing.
- Rejected uploads leave no file and no history event. The server logs a warning
  whenever the community quota or the reserve refuses an upload. Installations
  already over a quota refuse new uploads until enough is purged.
- **Purge.** Only administrators can purge, through
  `/api/admin/storage` (the **Free up space** page), with the usual Origin and
  anti-CSRF checks; it keeps working while Actions is off. Only withdrawn PDFs
  can be purged (`409 action_attachment_active`). A purge deletes the file but
  keeps the attachment record and adds an `attachment_purged` history event,
  authored by the administrator who purged it, with the file name, size and SHA-256 checksum.
  It frees the quota at once, and later downloads and previews answer
  `410 action_attachment_purged`. It does not change the action's version.
- **Purge failures.** The file is deleted inside the database transaction: if
  the deletion fails, nothing is committed (`503 action_storage_error`), so the
  database never claims a file is gone while it is still on disk. If the commit
  fails after the deletion, the PDF still shows as withdrawn and counted, its
  download reports the source as missing, and repeating the purge completes it.
  Repeating a purge on a purged PDF succeeds unchanged and also deletes a copy
  that a restored uploads backup brought back.
- **Retention.** Purging is irreversible within the application. Backups taken
  before a purge still contain the file until they expire, and comments' earlier
  text is never purged. Migration `0018` refuses to downgrade while purged
  records exist.

## Community events

`/api/events` requires a session of an active account and
the Events switch (off by default) for every read, change and calendar export.
Every member can create, edit and delete any event; versions reject stale
changes, and each change and its history entry share a transaction. Deletion is
logical: deleted events and their history stay readable by members and cannot be
edited or exported. Links to actions, and filtering by action, also require the
Actions switch; while it is off, link information is hidden but kept.

Calendar exports are built on the server. The Google Calendar link uses the fixed
`https://calendar.google.com` prefix with URL-encoded values, and the `.ics` file
is named after the event's integer identifier (`event-<id>.ics`). The input rules
reject carriage returns and unexpected control characters, and the calendar
library escapes line breaks, semicolons and commas, so event text cannot inject
calendar fields. The interface checks an `event=` address parameter as a
positive integer before requesting anything.

## Shared documents

`/api/documents` requires a session of an active account
and the Documents switch (off by default) for every read, upload, preview and
download; chunk uploads are authorized before their body is received. Every
document is **public to all members**: anything uploaded can be listed, previewed
and downloaded by every resident, and the interface says so above the files. It
is meant for documents of common interest, not for private ones.

Every member can create folders and upload files. Renaming, moving, uploading a
new version and deleting follow the administrators' policy (`/admin/features`):
only whoever created the item (the default), only administrators,
or every member; administrators always can. Under the default
policy a member can delete a folder only when they created everything inside
it. The server enforces the policy on every change; the interface only hides
what it would refuse. Changes to the tree are serialized by one lock (an
advisory lock on PostgreSQL), and item versions reject stale renames, moves and
deletions.

The history of each file and folder records who created it, uploaded each
version, renamed, moved, deleted, restored or purged it, and when, with names
and locations as they were; it never records or compares contents. Like the
other histories it is append-only through the application, keeps actor names
after accounts change or are deleted, and is not a tamper-proof audit log.

**Types.** Only the extensions listed in the
[deployment guide](deployment.md#shared-documents) are accepted, and the content
must match the extension once the upload is complete: PDF header and end of
file; image signatures (HEIC/HEIF by their brand); the box structure of
MP4/M4V/MOV videos; the declared main part of Word, Excel and PowerPoint files;
the `mimetype` entry of OpenDocument files; and no NUL bytes in text and CSV
(unless UTF-16). Office files with macros (`vbaProject`, macro-enabled types),
ActiveX controls or embedded objects, and OpenDocument files with `Basic` or
`Scripts` folders, are refused, as are ZIP containers with more than 10,000
entries or ZIP64 records. These checks are not antivirus scanning or complete
validation: a document can still contain links, external references or fields
that ask to update, misleading text, or content that exploits flaws in the
programs that open it. Treat member files as untrusted, open Office files in
protected view and keep office software and browsers up to date.

**Preview.** The eye icon shows PDFs, pictures and videos **inline, on the
application's own origin**, in the portal's viewer (PDFs framed like
[action PDFs](#community-actions-and-retained-pdfs)), with the recognized type
(MOV and M4V videos as `video/mp4`, which browsers can play), `nosniff`,
`no-store` and the application's Content Security Policy, with the same residual
risks: convincing fake documents shown under the community's address, and
flaws in the browser's PDF or media engines. Browsers that cannot display HEIC
say so and offer the download. Other types are only sent as attachments. SVG,
HTML and other active formats are never accepted, so no upload can run script in
the application's origin.

**Search.** Members find folders and files by name, and files by the text inside
them, anywhere in Documents (`GET /api/documents/search`, up to 200 characters,
ignoring capitals and accents). The search only covers what they can already
browse: deleted items stay hidden, only the current version of each file is
searched, and each result shows what the person searching may do with it. The
excerpt shown for a text match comes from a file they can already download.

**Reading the text.** To search them, the server reads the text of PDFs, Office
and OpenDocument files, text and CSV files and pictures itself: OCR runs on the
server with Tesseract, and no document is sent to another service. Each file is
read by a separate child process (`python -m juntia.document_text`) whose
environment is reduced to a few variables, so it never receives `AUTH_SECRET`,
the database URL or other credentials. It runs at a lower priority with at most
2 GiB of address space and 20 minutes of processor time (on Linux), and is
killed together with Tesseract after 15 minutes. Office and OpenDocument XML is
streamed and refused when it declares a DTD or entities, which excludes entity
expansion and external entities, and every reading is bounded: 2 MiB of a text
file, 64 MiB of XML, 500 pages, 100 pages of OCR, pictures of 150 megapixels and
500,000 characters kept. The child still parses untrusted files with complex
libraries (pdfminer, PDFium, Pillow and Tesseract) as the same unprivileged user
as the server, so a flaw exploited in them could reach what the application
itself can: keep the image up to date.

**Downloads.** File names in `Content-Disposition` and in ZIP files come from
the validated names (at most 200 characters, without `/ \ : * ? " < > |` or
control characters, not names reserved by Windows, unique per folder regardless
of case), and ZIP paths are built from the folder tree, so an archive cannot
contain absolute paths or `..`. ZIP files are streamed without compression, up
to 100 selected items, 5000 files and 10 GiB, with at most 4 being built at the
same time.

**Storage and retention.** Files are stored under server-generated names in
`UPLOAD_DIR/documents`, never client paths. Uploads arrive in chunks of at most
4 MiB into a partial file owned by the uploader; an upload ID cannot be reused
by another person, and chunks must continue exactly where the stored data ends.
A file whose type does not match is discarded; after an ambiguous commit the
completed file is moved back to the upload so that a retry can finish it.
Unfinished uploads expire a day after their last chunk, each person keeps at
most 4, and the startup removes expired uploads and orphaned partial files.
Every stored version, current, earlier or deleted, counts against the
uploader's documents quota, administrators included, and the community's (see the
[deployment guide](deployment.md#shared-documents)); quotas are checked under
the lock when an upload starts and when it completes, and every chunk respects
the free-disk reserve. The sizes and quotas are database settings that only
administrators change (`/api/admin/settings/documents`, with
the usual Origin and anti-CSRF checks); the server accepts whole MiB within
fixed bounds (files and videos up to 10 GiB, quotas up to 10 TiB) and applies
them to the next uploads and checks. Deleting hides an item and everything inside it from
members but keeps its files and history; only administrators can
see deleted documents, restore them or purge them. Purging deletes the files
of every version inside the database transaction, keeps names and history, and
cannot be undone except from a backup; earlier versions of a file can also be
purged one by one from the **Free up space** page. Migration `0022` refuses to
downgrade while any document data exists. The text read from the current version
of each file is kept in the database, and so in its backups, until a new version
replaces the file or the file is purged; a deleted file keeps it, so that
restoring the file makes it searchable again.

## Global search

`GET /api/search`, behind the box at the top of every page, and
`GET /api/search/results`, behind the page of results, require a session
of an active account like the portal's other pages; administrators use them like
any member, and they never search the administration's data (statements,
accounts, invitations or deleted items). They return only what that account can
already read through the portal's own APIs: actions, with their comments and the
names of their PDFs, while the Actions switch is on; events while Events is on;
folders and files, by name and by the text read from their current version,
while Documents is on; the accounts the Neighbors directory lists (active,
activated and with a dwelling); contacts; and transactions. Deleted events,
contacts, folders and files, and withdrawn comments and PDFs, are left out, and
the switches are checked on every request, the counts of each kind included.

`q` takes 1 to 200 characters, and only its first 10 distinct words are used.
Words are compared as literal text in the database, folded for capitals and
accents (no wildcards or patterns). The box's list returns at most 5 results of
each kind, 20 in total; the page of results counts every kind and returns at
most 5 of each, or one page of 20 of a single kind (`kind` among the seven
kinds, `page` from 1 to 500). Excerpts are built on the server only for the results
returned, at most 40 characters before the first match and 100 after it, from
texts the account can already read; the Markdown of descriptions and comments is
reduced to plain text with patterns that run in linear time, so a crafted text
cannot hold up the server. Every search and count still scans those tables, so
it is not a substitute for database resource budgets.

The search terms travel in the query string, as in the other searches: keep
access logs off and redact query strings at proxies (see
[Deployment controls](#deployment-controls)). Results stay in the page's memory,
are cleared with the other private queries on sign-out and identity changes, and
are discarded when a feature switch changes. **Hide amounts** applies to them
too. The `file=`, `contact=` and `neighbor=` address parameters that results
open are checked as positive integers before anything is requested, and the
records they name are read through their usual, authorized APIs; the page of
results reads its `kind` and `page` the same way, ignoring anything else.

## Notifications

`/api/notifications` requires a session of an active account and only ever
reads or changes that account's own notifications: another account's id is
404 `notification_not_found`, and each account turns on or off only the kinds
its role and the sections turned on allow (403 `notification_kind_unavailable`
otherwise). The alert of a missing bank statement goes to active administrators,
checked on every round of the notifier: an account that loses the role loses its
alerts and is sent no more. The news of the community goes to the active
accounts that can read its subject anyway: the accounts of a month say which
month, never an amount, a name or an IBAN; actions and events, their title,
status, date and place; comments and PDFs, how many and who sent the latest,
only to the accounts that took part in the action, never what they say. Actions
and events turned off take their news with them, push messages included.

Push notifications (`/api/push`) follow RFC 8030, 8291 and 8292 without a
third-party library: every message is encrypted for the one browser that
subscribed and signed with a VAPID key derived from `AUTH_SECRET`. The address a
browser gives (its push service's) is only accepted, and only ever contacted,
when it is an `https` address on port 443 of the push services of Chrome,
Safari, Firefox or Edge, so a subscription cannot make the server send requests
anywhere else; redirects are not followed, and the logs name the push service,
never the address. A device belongs to the account and the session that
registered it, at most 20 per account: signing out there forgets it, and a new
password, closing every session, disabling or deleting the account forget all
of them. A session that just expires does not, so that a phone keeps receiving
them between visits. Tapping a notification only opens pages of the same
origin. The service worker (`/sw.js`) has no fetch handler and caches nothing.

## Deployment controls

The **Actions** switch defaults to on. When it is off, both navigations hide
Actions, direct pages show its disabled state, and all authenticated
`/api/actions` requests (including downloads and images) return `actions_disabled` with 404.
The server enforces the switch independently of the UI. Anonymous API requests
still require authentication. This retains all action data, audit history and
files for later re-enablement; it is not an erasure or backup policy. Financial
permissions and user/session management are unchanged. The **Events** switch
defaults to off and works the same way for `/api/events` (`events_disabled`),
images of event descriptions included. The **Documents** switch also defaults to
off and works the same way for `/api/documents` (`documents_disabled`), uploads,
previews and ZIP downloads included; administrators keep managing
deleted documents, their storage and the reading of their text while it is off. The storage
page keeps showing and purging images while either switch is off.

**Ownership coefficients** is an administrator-controlled setting, not a
user preference or an authorization role. With it disabled, coefficient values
are masked in dwelling, user and personal-profile responses and coefficient
writes are rejected server-side. Existing values remain stored for later
re-enablement. All existing authentication and administrator checks still apply.

The switches are persisted in the database and managed at `/admin/features`, not
through `.env`. Each switch's PATCH endpoint requires the session of an
administrator, an authorized Origin and the anti-CSRF header. Only the known switches
(`coefficient`, `actions`, `events`, `documents`) and strict boolean values are
accepted. The server reads the current database values
for each relevant request, including rechecking after staging an action upload;
there is no per-process flag cache. Updates do not revoke sessions or alter
financial revisions. The browser refreshes flags every five seconds while
visible and on focus; API enforcement does not wait for that refresh.
`/api/features` exposes only effective booleans, never credentials or the
environment. Google availability remains derived from server-side credentials.
Migration `0013` initializes the coefficient and Actions switches as enabled;
operators upgrading a deployment with previously disabled environment flags must
disable them in administration before reopening access. Backups include these
saved settings.

`PUBLIC_ORIGIN` accepts a single URL as before, or a comma-separated allowlist,
for example `https://juntia.example.com,https://juntia.internal.example.com`.
Whitespace around entries and root slashes are normalized along with scheme,
hostname, and default ports; duplicates are removed in order. Every entry is
validated. Empty entries, wildcards, credentials, non-root paths, queries,
fragments, and invalid URL/port syntax reject the whole configuration without
echoing credentials. Secure cookies require HTTPS for **all** entries.

Host checks accept the exact hostnames in `PUBLIC_ORIGIN` and, on **every**
route, the loopback names `localhost`, `127.0.0.1` and `::1`, which the
container's health check and local access use. Other `Host` values get
`400 invalid_host`. Accepting the loopback names grants nothing by itself:
cookies are host-only, so sessions issued for a configured hostname are not sent
to a loopback name; changes still require an allowed Origin; and Google sign-in
is bound to a configured origin. The host check guards against misrouted
requests and is not an access control: restrict who can reach the published
port. Origin checks compare the complete scheme, hostname, and effective
port, not just a hostname. Missing, `null`, duplicate, and multi-value Origin
headers are rejected; CSV parsing applies only to configuration. These checks
remain separate from session authorization and do not enable permissive CORS.

The server Compose file publishes the application port on `127.0.0.1` by default
(`APP_BIND_ADDRESS`), so only a reverse proxy on the same host can reach it.
Publish it on `0.0.0.0` or a LAN address only when the proxy runs on another host
or container, and then firewall the port so that neither the proxy nor an access
policy in front of it can be bypassed. PostgreSQL is never published. Any access
beyond the server itself requires HTTPS: set `AUTH_COOKIE_SECURE=true` (the
Compose default when the variable is unset; `.env.example` sets `false` for
`http://localhost`), which requires HTTPS origins, so a TLS-terminating reverse
proxy is needed, and responses then carry `Strict-Transport-Security`.

Use HTTPS, restrict trusted proxy IPs, and preserve the Host header.
`TRUSTED_PROXY_IPS` remains independent of the origin allowlist: do not broaden it
to `*` or trust arbitrary `X-Forwarded-Host`/`Forwarded` values to authorize hosts.
List only the address the container sees for your proxy (see
[trusted proxies](deployment.md#trusted-proxies)).
Deploy a validated compatible image before applying CSV configuration, keep a
protected environment backup and recoverable previous image, and recreate only
`api` to apply the environment. Roll back the image and environment together.
The application rejects unexpected hostnames,
sets security headers and no-store responses, and does not expose API docs.
Do not override no-store behavior with an external cache rule.
Production access logging is disabled to avoid recording personal search terms
in URLs. Apply the same query/header redaction policy to external proxy logs.

The **Hide amounts** button (the eye icon) is only a visual privacy aid. It is
enabled explicitly by the user and defaults to showing values; it does not remove
data from the API or DOM and is not a substitute for access control. No service
worker caches banking data for home-screen installation.

## Data handling

Keep PostgreSQL and upload storage private. Original filenames never determine
filesystem paths; downloads resolve a validated document identifier. Uploads
are bounded before multipart processing, and statement imports, action PDFs and
images are refused when they would cross the free-disk reserve (see
[storage quotas and retention](#storage-quotas-and-retention)). Bank statements
are parsed, and the text of shared documents is read, in limited child
processes. Financial data, action and event
descriptions and comments are never a template or executable HTML: texts are
rendered as Markdown into React elements, with raw HTML shown as text.

Mutation bodies have operation-specific byte limits: 16 KiB for account-access
requests, 32 KiB for Google initiation with a return URL, 512 KiB for ordinary
JSON, and 12 MiB for dwelling layouts. Image uploads have a 10 MiB plus 64 KiB
envelope, and each image is limited to exactly 10 MiB. Import confirmations and
PDF multipart requests retain the 20 MiB plus 64 KiB request envelope; each PDF
is still limited to exactly 20 MiB. JSON budgets account for escaped
supplementary Unicode.
Declared excessive lengths are rejected immediately, and bytes are also counted
while receiving, including chunked requests without `Content-Length`.

Administrative, community-action and event mutations check the current session
(and, for the administration, the administrator role)
before receiving their body. The Actions and Events switches are checked then as
well. Existing route authorization and mutation revalidation still run after reception.
Bodies spool to a temporary file above 64 KiB and are replayed in chunks no larger
than 64 KiB, instead of retaining a full upload and another copy in memory.
Temporary files close on success, rejection, disconnect and cancellation; staging
failures are logged without body contents and return an explicit error.

Each API worker admits at most 16 concurrent mutations, four per client address,
and four operations with a large-body budget. Reservations cover reception and
the downstream operation, not just the first chunk, and are released on every
exit. Overload returns `503 request_busy` with `Retry-After: 1`, without queueing
more bodies; GET requests are not subject to this mutation budget. Reception
retains its 30-second deadline. These are per-worker safeguards, not a replacement
for ingress limits, container resource budgets, reliable temporary storage or
distributed denial-of-service protection. Trust proxy client addresses narrowly.

Contact and transaction pages are filtered, counted, ordered and paginated in
SQL before ORM entities are materialized. Notes and tags are loaded only for the
requested contact page. Summaries aggregate financial facts in SQL rather than
loading every transaction. Broad searches and exact counts still require database
work; pagination is not a replacement for database resource budgets or storage
quotas.

Migration `0012` materializes canonical bank ordering in a separate derived
table. Administrative imports/removals rebuild it in the same locked transaction
as the financial change, and cyclic evidence still rejects the whole operation.
Readers do not reconstruct the source graph for each page. Filters retain the
full ledger's canonical tie order. Missing index entries fail explicitly.
The index contains no new authority or editable financial fields and can be
recreated from the retained facts. Keep migrations and the deployed image aligned.

Original parsed fields and transaction identities are immutable through the API.
IBAN checks run before enrichment and again during atomic confirmation.
No mismatch bypass is available. Reconciliation does not prove a PDF's
authenticity or account ownership; administrators must trust its source.

When AI is configured, uploading a statement automatically requests classification
after source-account validation; the first IBAN must still be explicitly
confirmed. The upload screen discloses this behavior. Only server-selected,
sanitized concepts and catalog labels are sent, never the PDF, account header,
amount columns, or balances. Automatic masking cannot reliably remove every
personal name or confidential detail. Review the provider's retention/privacy
policy before uploading, prefer a suitable private endpoint where necessary, or
do not enable AI. Suggestions remain in a preview bound to the session of the
administrator who uploaded the statement until that administrator reviews and
confirms the import.

Do not commit real PDFs, extracted bank data, screenshots containing personal
information, credentials, backups, or private package-feed URLs. The automated
fixtures are synthetic.

## Dependency advisories

The frontend lock resolves `source-map-js` to 1.2.2, outside the vulnerable range
for GHSA-68fv-2mgg-jv7q (CVE-2026-93749). It remains a development/build dependency,
not an additional runtime service. Lockfiles retain public registry URLs and
package-manager integrity hashes.

`scripts/audit_dependencies.py` runs in CI and includes transitive, development
and test entries from both lockfiles. Only public package identifiers and exact
versions are sent to OSV; local project names, private registry entries, code
and secrets are never submitted. An advisory, malformed/incomplete response or
service failure is explicit and fails the check, unless a temporary waiver in
the script accepts that exact advisory for that exact locked version until its
expiry date; waived advisories are listed, as warnings, on every run. Absence of
a known advisory is not proof of safety and does not replace image scanning or
deployment review.

The audit temporarily accepts [GHSA-rr9w-vmjp-9cg9](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9)
only for `pillow` 13.0.0 on PyPI, until 2027-01-05 00:00 UTC. No patched release
was available on 2026-12-22. Juntia does not call the affected `ImageMath`
operations directly. Shared document reading runs in a separate process per file;
an abnormal exit marks the reading as failed. This limits the impact but does not
fix Pillow. Update `uv.lock` and remove the waiver when a fixed release is available.

The frontend lock resolves `picomatch` to 4.0.7, affected by GHSA-fc5q-39xc-vjpf
(a ReDoS through crafted glob patterns), which has no fixed version yet. Only
Vite and Vitest use it, with the project's own patterns, to build and test the
frontend; it is not in the image. The audit waives that advisory for that
version, until the waiver expires on 2026-12-17 (UTC).

## Reporting

Report vulnerabilities privately as described in the [security policy](../SECURITY.md),
never in a public issue, and use only synthetic reproductions: no real bank
records, personal data or credentials.
