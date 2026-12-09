/* 共通：スマホメニューの開閉、動きを減らす設定への対応 */
(function () {
  'use strict';
  var btn = document.querySelector('.menu-btn'), nav = document.getElementById('gnav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var o = document.body.classList.toggle('menu-open');
      btn.setAttribute('aria-expanded', o);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) { document.body.classList.remove('menu-open'); btn.setAttribute('aria-expanded', 'false'); }
    });
  }
  // トップ動画：自動再生が止められた端末でも、読み込み後や画面に触れた時に再生を試みる
  var v = document.querySelector('.hero-bg');
  if (v) {
    v.muted = true; v.defaultMuted = true; v.playsInline = true;
    var tryPlay = function () { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } };
    tryPlay();
    v.addEventListener('canplay', tryPlay);
    window.addEventListener('load', tryPlay);
    ['touchstart', 'click', 'scroll'].forEach(function (ev) {
      window.addEventListener(ev, tryPlay, { passive: true });
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tryPlay(); });
  }
})();
