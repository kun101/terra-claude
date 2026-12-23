/* Terra & Kiln studio concierge chat widget. */
(function () {
  'use strict';

  function build() {
    if (document.querySelector('[data-testid="chat-launcher"]')) return;

    var wrap = document.createElement('div');
    wrap.setAttribute('data-tk-chat', 'root');
    wrap.style.cssText =
      'position:fixed;right:18px;bottom:18px;z-index:60;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';

    var panel = document.createElement('div');
    panel.setAttribute('data-testid', 'chat-panel');
    panel.style.cssText =
      'display:none;position:absolute;right:0;bottom:64px;width:280px;background:#fffdf8;border:1px solid #ded3c2;border-radius:14px;box-shadow:0 18px 40px rgba(35,28,22,.22);overflow:hidden;';

    panel.innerHTML =
      '<div style="background:#2f2a25;color:#f7f1e6;padding:12px 14px;font-size:13px;letter-spacing:.02em;">' +
      '<strong style="display:block;font-size:14px;">Studio concierge</strong>' +
      '<span style="opacity:.7;">Usually replies in a few minutes</span>' +
      '</div>' +
      '<div style="padding:14px;font-size:13px;line-height:1.5;color:#4a4139;">' +
      'Hi! Ask us about glazes, lead times, or pairing a set. Every piece is made in small batches.' +
      '</div>' +
      '<form data-testid="chat-form" style="display:flex;gap:6px;padding:0 12px 12px;">' +
      '<input data-testid="chat-input" aria-label="Chat message" placeholder="Write a message" style="flex:1;min-width:0;border:1px solid #ded3c2;border-radius:8px;padding:8px 9px;font-size:13px;background:#fff;" />' +
      '<button type="submit" style="border:0;border-radius:8px;background:#b4552d;color:#fff;padding:8px 11px;font-size:13px;cursor:pointer;">Send</button>' +
      '</form>';

    var launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.setAttribute('data-testid', 'chat-launcher');
    launcher.setAttribute('aria-label', 'Open studio chat');
    launcher.style.cssText =
      'display:flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:12px 18px;background:#2f2a25;color:#f7f1e6;font-size:13px;letter-spacing:.02em;box-shadow:0 10px 26px rgba(35,28,22,.28);cursor:pointer;';
    launcher.innerHTML = '<span aria-hidden="true">✳</span><span>Chat with the studio</span>';

    launcher.addEventListener('click', function () {
      panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
    });

    panel.querySelector('form').addEventListener('submit', function (event) {
      event.preventDefault();
      var input = panel.querySelector('[data-testid="chat-input"]');
      if (!input.value.trim()) return;
      input.value = '';
      panel.querySelector('div:nth-child(2)').textContent =
        'Thanks! A studio assistant will get back to you shortly.';
    });

    wrap.appendChild(panel);
    wrap.appendChild(launcher);
    document.body.appendChild(wrap);
  }

  if (document.readyState === 'complete') {
    build();
  } else {
    window.addEventListener('load', build, { once: true });
  }
})();
