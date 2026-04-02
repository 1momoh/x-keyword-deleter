/* popup.js */

const $ = id => document.getElementById(id);
const ui = {
  handle:  $('handle'),
  keyword: $('keyword'),
  start:   $('btn-start'),
  stop:    $('btn-stop'),
  dot:     $('dot'),
  status:  $('status-text'),
  log:     $('log'),
  deleted: $('count-deleted'),
  scanned: $('count-scanned'),
  skipped: $('count-skipped'),
};

let _xTabId  = null;
let _deleted = 0, _scanned = 0, _skipped = 0;
let _logPollTimer = null;

/* ── Logging ───────────────────────────────────────────────── */
function addLog(msg, type = '') {
  const d  = document.createElement('div');
  d.className = `entry ${type}`;
  const ts = new Date().toLocaleTimeString('en-US', { hour12:false, hour:'2-digit', minute:'2-digit', second:'2-digit' });
  d.textContent = `[${ts}] ${msg}`;
  ui.log.appendChild(d);
  ui.log.scrollTop = ui.log.scrollHeight;
}

function setStatus(t, cls = '') { ui.status.textContent = t; ui.dot.className = `dot ${cls}`; }
function resetStats() {
  _deleted = _scanned = _skipped = 0;
  ['deleted','scanned','skipped'].forEach(k => ui[k].textContent = '0');
}
function setButtonState(on) {
  ui.start.disabled = ui.handle.disabled = ui.keyword.disabled = on;
  ui.stop.disabled = !on;
}

ui.handle.addEventListener('input', () => {
  ui.handle.value = ui.handle.value.replace(/^@+/, '').replace(/\s/g, '');
});
ui.handle.addEventListener('blur', () => {
  const h = ui.handle.value.trim();
  if (h) chrome.storage.local.set({ savedHandle: h });
});

/* ── Log polling from injected __xkdLogs array ─────────────── */
function startLogPoll(tabId) {
  let idx = 0;
  _logPollTimer = setInterval(async () => {
    try {
      const res = await chrome.scripting.executeScript({
        target: { tabId },
        func: (i) => (window.__xkdLogs || []).slice(i),
        args: [idx]
      });
      const entries = res?.[0]?.result || [];
      for (const e of entries) {
        idx++;
        const m = e.msg, t = e.type || '';
        addLog(m, t);

        if      (m.startsWith('🗑')) { ui.deleted.textContent = ++_deleted; }
        else if (m.startsWith('↩') || m.startsWith('⚠')) { ui.skipped.textContent = ++_skipped; }

        if      (m.startsWith('🚀')) setStatus('Running…', 'active');
        else if (m.startsWith('⏸')) setStatus('Anti-bot pause…', 'paused');
        else if (m.startsWith('✅')) { setStatus('Done! 🌵', 'done');  setButtonState(false); stopLogPoll(); }
        else if (m.startsWith('⏹')) { setStatus('Stopped.', '');       setButtonState(false); stopLogPoll(); }
        else if (m.startsWith('❌')) { setStatus('Error', 'error');      setButtonState(false); stopLogPoll(); }
      }
    } catch (_) {}
  }, 800);
}

function stopLogPoll() {
  if (_logPollTimer) { clearInterval(_logPollTimer); _logPollTimer = null; }
}

/* ── THE INJECTED DELETER ──────────────────────────────────── */
function xkdDeleter(keyword, handle) {
  if (window.__xkdRunning) { window.__xkdStop = true; return; }
  window.__xkdRunning = true;
  window.__xkdStop    = false;
  window.__xkdLogs    = [];

  function jitter(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
  function sleep(ms)     { return new Promise(r => setTimeout(r, ms)); }

  function log(msg, type) {
    console.log('[XKD]', msg);
    window.__xkdLogs.push({ msg, type: type || '' });
  }

  /* Wait until at least one article appears — up to `ms` timeout */
  function waitForArticles(ms = 15000) {
    return new Promise(resolve => {
      const sel = 'article[data-testid="tweet"]';
      if (document.querySelector(sel)) return resolve(true);
      const ob = new MutationObserver(() => {
        if (document.querySelector(sel)) { ob.disconnect(); resolve(true); }
      });
      ob.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(() => { ob.disconnect(); resolve(false); }, ms);
    });
  }

  /* Wait for a specific selector to appear */
  function waitFor(sel, ms = 5000) {
    return new Promise(resolve => {
      const el = document.querySelector(sel);
      if (el) return resolve(el);
      const ob = new MutationObserver(() => {
        const f = document.querySelector(sel);
        if (f) { ob.disconnect(); resolve(f); }
      });
      ob.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(() => { ob.disconnect(); resolve(null); }, ms);
    });
  }

  async function tryDelete(article) {
    article.scrollIntoView({ block: 'center' });
    await sleep(jitter(300, 600));

    article.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await sleep(jitter(400, 800));

    const caret =
      article.querySelector('[data-testid="caret"]') ||
      article.querySelector('[aria-label="More"]')   ||
      article.querySelector('[aria-label="More options"]');

    if (!caret) {
      log('⚠ No ··· button', 'warn');
      return false;
    }

    caret.click();
    await sleep(jitter(700, 1300));

    /* Find Delete among ALL [role="menuitem"] in document */
    let deleteBtn = null;
    for (const el of document.querySelectorAll('[role="menuitem"]')) {
      if ((el.textContent || '').trim().toLowerCase() === 'delete') {
        deleteBtn = el;
        break;
      }
    }

    if (!deleteBtn) {
      log('↩ No Delete option', 'warn');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(300);
      return false;
    }

    deleteBtn.click();
    log('👆 Clicked Delete');
    await sleep(jitter(500, 900));

    const confirm = await waitFor('[data-testid="confirmationSheetConfirm"]', 4000);
    if (!confirm) {
      log('⚠ Confirm dialog missing', 'warn');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return false;
    }

    confirm.click();
    return true;
  }

  async function run() {
    log(`🚀 @${handle} · "${keyword}"`);

    /* ── Wait for tweets to actually render ─────────────────── */
    log('⏳ Waiting for tweets to load…');
    const appeared = await waitForArticles(15000);
    if (!appeared) {
      log('❌ No tweets appeared after 15s. Is the search page fully loaded?', 'err');
      window.__xkdRunning = false;
      return;
    }
    await sleep(jitter(800, 1500)); // brief extra settle after first article appears

    let total   = 0;
    let empty   = 0;
    let breakAt = jitter(5, 9);

    /* Track processed articles by their DOM node to avoid re-scanning */
    const done = new WeakSet();

    while (!window.__xkdStop) {
      const arts = [...document.querySelectorAll('article[data-testid="tweet"]')]
        .filter(a => !done.has(a));

      log(`📋 ${arts.length} unprocessed tweets`);

      if (!arts.length) {
        /* Scroll down and wait for new content */
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        await sleep(jitter(2000, 3500));

        const fresh = [...document.querySelectorAll('article[data-testid="tweet"]')]
          .filter(a => !done.has(a));

        if (!fresh.length) {
          if (++empty >= 3) {
            log(`✅ Done. Total deleted: ${total}`, 'del');
            break;
          }
          log(`↕ Empty scroll ${empty}/3`);
          continue;
        }
        /* New tweets loaded — reset empty counter and loop */
        empty = 0;
        continue;
      }

      empty = 0; // we have articles to process

      for (const art of arts) {
        if (window.__xkdStop) break;
        done.add(art); // mark before attempt so we never retry

        /* Anti-bot long pause */
        if (total > 0 && total % breakAt === 0) {
          const p = jitter(9000, 18000);
          log(`⏸ Pause ${Math.round(p / 1000)}s`, 'warn');
          await sleep(p);
          breakAt = jitter(5, 9);
          if (window.__xkdStop) break;
        }

        const ok = await tryDelete(art);
        if (ok) {
          total++;
          log(`🗑 Deleted #${total}`, 'del');
          await sleep(jitter(2000, 5000));
        } else {
          await sleep(jitter(200, 500));
        }
      }
    }

    if (window.__xkdStop) log('⏹ Stopped', 'warn');
    window.__xkdRunning = false;
  }

  run().catch(e => {
    log(`❌ ${e.message}`, 'err');
    window.__xkdRunning = false;
  });
}

/* ── Start ─────────────────────────────────────────────────── */
ui.start.addEventListener('click', async () => {
  const handle  = ui.handle.value.trim().replace(/^@+/, '');
  const keyword = ui.keyword.value.trim();
  if (!handle)  { addLog('⚠ Enter your X handle.', 'warn'); return; }
  if (!keyword) { addLog('⚠ Enter a keyword.',      'warn'); return; }

  chrome.storage.local.set({ savedHandle: handle });
  resetStats();
  setButtonState(true);
  stopLogPoll();
  setStatus('Navigating…', 'active');
  addLog(`🔍 @${handle} · "${keyword}"`);

  const q   = `from:${handle} ${keyword}`;
  const url = `https://x.com/search?q=${encodeURIComponent(q)}&src=typed_query&f=live`;

  const [existing] = await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] });
  if (existing) {
    _xTabId = existing.id;
    await chrome.tabs.update(_xTabId, { url, active: true });
  } else {
    const t = await chrome.tabs.create({ url });
    _xTabId = t.id;
  }

  addLog('⏳ Waiting for page load…');
  await new Promise(resolve => {
    function check(tabId, info) {
      if (tabId === _xTabId && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(check);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(check);
    setTimeout(resolve, 10000);
  });
  await new Promise(r => setTimeout(r, 1500));

  addLog('💉 Injecting…');
  try {
    await chrome.scripting.executeScript({
      target: { tabId: _xTabId },
      func: xkdDeleter,
      args: [keyword, handle]
    });
    addLog('✓ Injected — waiting for tweets to appear…');
    setStatus('Waiting for tweets…', 'active');
    startLogPoll(_xTabId);
  } catch (err) {
    addLog(`❌ ${err.message}`, 'err');
    setStatus('Error', 'error');
    setButtonState(false);
  }
});

/* ── Stop ──────────────────────────────────────────────────── */
ui.stop.addEventListener('click', async () => {
  setButtonState(false);
  setStatus('Stopping…', '');
  addLog('⏹ Stop requested…', 'warn');
  stopLogPoll();
  if (_xTabId) {
    chrome.scripting.executeScript({
      target: { tabId: _xTabId },
      func: () => { window.__xkdStop = true; }
    }).catch(() => {});
  }
});

/* ── Init ──────────────────────────────────────────────────── */
(async () => {
  const { savedHandle } = await chrome.storage.local.get(['savedHandle']);
  if (savedHandle) ui.handle.value = savedHandle;
  addLog('Ready — enter handle + keyword then Start.');
})();
