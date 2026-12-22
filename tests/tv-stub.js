// Giả lập API của tivi để chạy thử bản build tivi trên máy tính (không có hình thật).
window.calls = [];
window.failHosts = [];
(function () {
  var L = {}, url = '', timer;
  var log = function (n) { return function () { window.calls.push([n].concat([].slice.call(arguments).filter(function (a) { return typeof a !== 'function' && typeof a !== 'object'; }))); }; };
  window.tizen = { tvinputdevice: { registerKey: log('key') }, application: { getCurrentApplication: function () { return { exit: log('exit') }; } } };
  window.webapis = {
    network: { NetworkActiveConnectionType: { DISCONNECTED: 0 }, getActiveConnectionType: function () { return 1; } },
    appcommon: { AppCommonScreenSaverState: { SCREEN_SAVER_OFF: 0 }, setScreenSaver: log('screensaver') },
    avplay: {
      open: function (u) { url = u; log('open')(u); }, setListener: function (l) { L = l; },
      setDisplayRect: log('rect'), setDisplayMethod: log('method'), setStreamingProperty: log('prop'),
      prepareAsync: function (ok, err) { var bad = window.failHosts.some(function (h) { return url.indexOf(h) >= 0; }); timer = setTimeout(function () { bad ? err({ name: 'PLAYER_ERROR_CONNECTION_FAILED' }) : ok(); }, 100); },
      play: function () { log('play')(); setTimeout(function () { L.oncurrentplaytime(100); }, 100); },
      getCurrentStreamInfo: function () { return [{ type: 'VIDEO', extra_info: '{"Width":"1920","Height":"1080"}' }]; },
      stop: function () { clearTimeout(timer); }, close: log('close')
    }
  };
})();
