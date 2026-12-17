# Gitanushilanam Admin Website Files

Copy these files into your existing website while keeping your current folder structure:

```text
/
├── index.html
├── registration.html
├── admin-login.html       <- new
├── admin.html             <- new
├── css/
│   └── admin.css          <- new
└── js/
    ├── admin-login.js     <- new
    ├── admin-read-cache.js
    └── admin.js           <- new
```

Your existing `index.html`, `registration.html`, registration CSS and registration JS do not need to be replaced by this package.

Production admin URLs:

```text
https://gitanushilanam.net/admin-login.html
https://gitanushilanam.net/admin.html
```

After successful login the browser redirects to `admin.html`. If the session is missing or expired, `admin.html` redirects back to `admin-login.html`.

The dashboard shows 30 records per page and supports search, competition, country and state filtering.


## Dashboard reads and submission review

The dashboard keeps summaries, filter options and registration pages in tab memory
for 45 seconds, up to 20 snapshots. Different filters/pages have separate entries;
identical requests already loading share one fetch. Expiration does not poll the
API: a subsequent read fetches fresh data. **Refresh dashboard data** bypasses
snapshots and reloads the summary, filter options and current registration page.
The summary and registration list each show their original fetch time in IST.
Opening the dashboard automatically loads its summary, filters and first page.
Admin-account and audit panels load independently, so their failure cannot prevent
registration records from appearing. The prominent blue Refresh button is optional.

Authentication checks, individual-record operations, email actions and other API
routes always go to the server. Writes clear the read snapshots before and after
the request; logout, permission failures and leaving the page clear them as well.
School-list and school-export POST requests are reads: they remain uncached and
do not clear dashboard snapshots or interrupt the initial load.
In-flight stale reads cannot repopulate the cache. No participant data is stored in
localStorage or sessionStorage; sessionStorage holds the existing login token only.

Super Admins use **Competition Management** for Shloka/Gita Reel submissions and
history. The duplicate Submissions section/navigation stays hidden and makes no
submission-list request for Super Admins. Regular admins retain the read-only
Submissions viewer, loaded after their session is confirmed. Backend permissions,
participant submission pages and stored submissions are unchanged.

Focused verification:

```bash
node --test tests/admin-read-cache.test.cjs
EXAM_PLAYWRIGHT_MODULE=/path/to/playwright-core node tests/admin-dashboard.browser.cjs
```

The browser check uses synthetic mocked APIs and never accesses a real database.
Set `CHROME_PATH` if Chrome is not at `/usr/bin/google-chrome`.
