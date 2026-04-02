# 𝕏 Keyword Post Deleter

A Chrome extension that searches your own X posts by keyword and bulk-deletes every match. Built for people who want to clean up old takes without doing it one tweet at a time.

Built by [.87 🌵](https://x.com/ofalamin) · [t.me/Labs87](https://t.me/Labs87) · [github.com/1momoh](https://github.com/1momoh)

---

![Extension popup preview](icons/icon128.png)

---

## What it does

You type a keyword. The extension searches `from:yourusername keyword` on X, then works through every result — opening the `···` menu on each post, clicking Delete, confirming — with randomized delays between each action so X doesn't flag it as bot activity.

It handles scrolling automatically. When it reaches the bottom of the results, it loads more and keeps going until there's nothing left.

---

## Install

This is a Chrome extension loaded manually (unpacked). It takes about 30 seconds.

**Step 1 — Download the extension files**

Clone the repo or download the ZIP and unzip it. You should have a folder called `x-keyword-deleter` containing `manifest.json`, `popup.js`, `popup.html`, `background.js`, and an `icons/` folder.

```bash
git clone https://github.com/1momoh/x-keyword-deleter.git
```

**Step 2 — Open Chrome Extensions**

Go to `chrome://extensions` in your address bar. You can also get there via: Menu (⋮) → Extensions → Manage Extensions.

**Step 3 — Enable Developer Mode**

Top-right corner of the Extensions page — toggle **Developer mode** ON. You'll see three new buttons appear.

**Step 4 — Load the folder**

Click **Load unpacked**, then navigate to and select the `x-keyword-deleter` folder. Not the ZIP — the actual folder containing `manifest.json`.

The extension will appear in your list with the broom icon.

**Step 5 — Pin it**

Click the puzzle piece icon (🧩) in your Chrome toolbar → find **𝕏 Keyword Post Deleter** → click the pin icon. This keeps it visible in the toolbar.

---

## How to use it

1. Go to [x.com](https://x.com) and make sure you're logged in
2. Click the broom icon in your Chrome toolbar
3. In the **Your X Handle** field, type your username without the `@` (e.g. `ofalamin`)
4. In the **Target Keyword** field, type the word or phrase you want to delete posts containing (e.g. `irys_xyz`)
5. Click **▶ START**

The extension will:
- Open the search page for `from:yourusername keyword`
- Wait for results to load
- Start deleting every matching post one by one
- Log each action in the Activity Log panel
- Scroll down and continue until no results remain

To stop at any point, click **■ STOP**.

---

## Anti-bot behavior

X detects and rate-limits accounts that perform repetitive actions too fast. The extension handles this with:

- **Randomized delays** between every action — no two clicks fire at the same interval
- **Long human-style pauses** (9–18 seconds) every 5–9 deletions, with the threshold itself randomized each cycle
- **Scroll pacing** — waits 2–3 seconds after each scroll before processing new results
- **MutationObserver-based loading** — waits for tweets to actually appear in the DOM before interacting, instead of assuming a fixed load time

The deletion speed is intentionally slow. That's by design.

---

## Permissions explained

The extension requests four permissions:

| Permission | Why |
|---|---|
| `activeTab` | To interact with the X tab that's currently open |
| `scripting` | To inject the deletion script into the page |
| `storage` | To save your handle so you don't retype it every time |
| `tabs` | To open/navigate to the X search URL |

No data leaves your browser. No external servers. Everything runs locally.

---

## Notes

- **Only deletes your own posts.** The extension clicks the `···` menu on each tweet and looks for a "Delete" option. If there's no Delete option (because it's someone else's tweet appearing in replies), it skips it.
- **Works on replies too.** If your reply to someone contains the keyword, it'll delete that reply.
- **X search has limits.** Not all old posts surface in search results. If you have tweets from several years back that aren't showing up, that's an X search limitation — not a bug in the extension.
- **Don't switch away from the X tab** while the extension is running. The script runs in the page context; navigating away kills it.
- **Chrome only.** Built for Manifest V3. Works on any Chromium-based browser (Edge, Brave, Arc) using the same load unpacked steps.

---

## File structure

```
x-keyword-deleter/
├── manifest.json      # Extension config, permissions, MV3 declaration
├── popup.html         # The UI panel that opens when you click the icon
├── popup.js           # UI logic, tab navigation, script injection
├── background.js      # Service worker — relays log messages to popup
├── content.js         # Placeholder (core logic is injected directly)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## How it works (technical)

When you click Start, `popup.js` navigates an X tab to the search URL, waits for `tabs.onUpdated` to fire `complete`, then calls `chrome.scripting.executeScript` to inject the `xkdDeleter` function directly into the page with your keyword and handle as arguments.

The injected function runs in the page's own JavaScript context — same environment X uses — so it has direct DOM access with no cross-context friction. It uses `MutationObserver` to wait for tweet articles to appear before starting the deletion loop, and a `WeakSet` to track which articles have already been processed so it never double-attempts or miscount empty rounds.

Logs write to `window.__xkdLogs[]`. The popup polls this array every 800ms via another `executeScript` call and renders each entry to the Activity Log.

---

## License

MIT. Do whatever you want with it.

---

*built by .87 🌵 — [x.com/ofalamin](https://x.com/ofalamin) · [t.me/Labs87](https://t.me/Labs87)*
