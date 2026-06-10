# Playwright Approval Automation

This project has two steps:

1. Open the website so you can log in manually.
2. Reuse that saved login session to run the steps before approval.
3. Run the script to approve.

## Setup

Install dependencies:

```powershell
npm install
npx playwright install chromium
```

Copy `.env.example` to `.env` and edit the values:

```powershell
Copy-Item .env.example .env
```

Required values:

- `APPROVE_URL`: the page that contains the approval button.
- `APPROVE_BUTTON_SELECTOR`: selector for the approve button.
- `CONFIRM_BUTTON_SELECTOR`: optional selector for a confirmation button after approve.
- `FLOW_FILE`: JSON file containing the long steps before approval.
- `MAX_APPROVALS`: maximum approvals per run. Use `0` for no limit.
- `DIRECT_DATA_URL`: optional direct filtered FASIH data URL. If set, the script opens it first.
- `DATA_PAGE`: table page to start from. The current FASIH URL uses `page=1`.
- `TIMEOUT_MS`: timeout for slow pages, default `120000` milliseconds.
- `DEBUG_KEEP_OPEN`: use `true` to keep the browser open after the run or an error.
- `HEADLESS`: use `false` while testing so you can see the browser.

## Login

```powershell
npm run login
```

The browser will open. Log in normally, then return to the terminal and press Enter. This saves your login session to `auth-state.json`.

## Approve

```powershell
npm run approve
```

The approve script loads `auth-state.json`, opens the FASIH Pencacahan survey list, filters to `SUBMITTED BY Pencacah`, opens the first submitted row, clicks `Review`, approves in the popup, closes the popup, then repeats with the next submitted row.

While testing, set a small limit in `.env`:

```env
MAX_APPROVALS=1
```

After the flow works correctly, use:

```env
MAX_APPROVALS=0
```

## Long Steps Before Approve

Edit `flow.json` to describe the actions before the approve button. Example:

```json
[
  {
    "name": "Open menu",
    "action": "click",
    "selector": "button:has-text(\"Menu\")"
  },
  {
    "name": "Open approval list",
    "action": "click",
    "selector": "a:has-text(\"Approval\")"
  },
  {
    "name": "Search document",
    "action": "fill",
    "selector": "input[placeholder=\"Search\"]",
    "value": "document name"
  },
  {
    "name": "Submit search",
    "action": "press",
    "selector": "input[placeholder=\"Search\"]",
    "key": "Enter"
  }
]
```

Supported actions:

- `goto`: needs `url`
- `click`: needs `selector`
- `fill`: needs `selector` and `value`
- `press`: needs `selector` and `key`
- `select`: needs `selector` and `value`
- `check`: needs `selector`
- `waitForSelector`: needs `selector`
- `waitForURL`: needs `url`
- `wait`: needs `ms`

To manually explore the site with your saved login:

```powershell
npm run whereami
```

Navigate in the browser until you reach the page before approval, then press Enter. It will print the current page URL and title.
