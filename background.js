/* background.js — relays log messages from injected page script to popup */
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'xkd_log') {
    chrome.runtime.sendMessage(msg).catch(() => {});
  }
});
