/* Terra & Kiln first-party analytics. Records page views, carts and purchases. */
(function () {
  'use strict';

  var ENDPOINT = '/api/collect';
  var lastPath = window.location.pathname + window.location.search;

  function send(type, payload) {
    try {
      var body = JSON.stringify({
        type: type,
        payload: payload || {},
        path: window.location.pathname,
        ts: Date.now(),
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
      } else {
        fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body,
          keepalive: true,
        }).catch(function () {});
      }
    } catch (error) {
      /* analytics must never break the storefront */
    }
  }

  function pageView(source) {
    send('page_view', {
      source: source || 'init',
      title: document.title,
      referrer: document.referrer || '',
      viewport: window.innerWidth + 'x' + window.innerHeight,
    });
  }

  window.__tkAnalytics = {
    track: send,
    pageView: pageView,
  };

  pageView('load');

  var originalPushState = window.history.pushState;
  window.history.pushState = function () {
    var result = originalPushState.apply(this, arguments);
    var nextPath = window.location.pathname + window.location.search;
    if (nextPath !== lastPath) {
      lastPath = nextPath;
      pageView('spa');
    }
    return result;
  };

  window.addEventListener('popstate', function () {
    var nextPath = window.location.pathname + window.location.search;
    if (nextPath !== lastPath) {
      lastPath = nextPath;
      pageView('pop');
    }
  });
})();
