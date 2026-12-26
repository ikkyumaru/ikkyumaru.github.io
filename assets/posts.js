/* お知らせ・釣果を data/*.json から読み込んで表示する */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nl2br(s) { return esc(s).replace(/\r?\n/g, '<br>'); }
  function ymd(d) {
    var m = String(d || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    return m ? m[1] + '.' + ('0' + m[2]).slice(-2) + '.' + ('0' + m[3]).slice(-2) : '';
  }
  function key(d) { return ymd(d).replace(/\./g, ''); }
  // 投稿のリンク：http(s)・サイト内のページ・電話だけを許可（javascript: などは無効化）
  function safeUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u) || /^tel:[0-9+\-]+$/i.test(u)) return u;
    if (/^[a-z0-9][a-z0-9._\-\/]*(\.html)?(#[a-z0-9_\-]+)?$/i.test(u) || /^#[a-z0-9_\-]+$/i.test(u)) return u;
    return '';
  }
  // 写真：サイト内にアップロードした画像だけを表示
  function img(p) {
    p = String(p || '').trim().replace(/^\/+/, '');
    if (!/^assets\/uploads\/[^"'<>?#\\]+\.(jpe?g|png|webp|gif|heic)$/i.test(p) || p.indexOf('..') >= 0) return '';
    try { p = decodeURI(p); } catch (e) {}
    return encodeURI(p);
  }
  function isExternal(u) { return /^https?:\/\//i.test(u || ''); }
  function load(path) {
    return fetch(path + '?v=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
  }

  /* ---------- お知らせ ---------- */
  var BOATKEY = { '1号船': '1', '3号船': '3', '5号船': '5', '渡船': 'ferry' };

  function sortNews(list) {
    return list.filter(function (n) { return n && n.title; }).sort(function (a, b) {
      if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
      return key(b.date).localeCompare(key(a.date));
    });
  }

  function newsRow(n, i, onListPage) {
    n = Object.assign({}, n, { link: safeUrl(n.link) });
    var imp = n.category === '重要' || n.pinned;
    var title = imp ? '<b>' + esc(n.title) + '</b>' : esc(n.title);
    var date = n.pinned ? '—' : ymd(n.date);
    var inner;
    if (n.body && onListPage) {
      var more = n.link ? '<p class="news-link"><a href="' + esc(n.link) + '"' + (isExternal(n.link) ? ' target="_blank" rel="noopener"' : '') + '>詳しくはこちら →</a></p>' : '';
      inner = '<details id="n' + i + '"><summary>' + title + '</summary><div class="news-body">' + nl2br(n.body) + more + '</div></details>';
    } else if (n.body) {
      inner = '<a href="news.html#n' + i + '">' + title + '</a>';
    } else if (n.link) {
      inner = '<a href="' + esc(n.link) + '"' + (isExternal(n.link) ? ' target="_blank" rel="noopener"' : '') + '>' + title + '</a>';
    } else {
      inner = title;
    }
    return '<li data-cat="' + esc(n.category || 'お知らせ') + '"><span class="mono date">' + date + '</span>' +
      '<span class="tag' + (imp ? ' tag-imp' : '') + '">' + esc(n.category || 'お知らせ') + '</span>' +
      '<span class="title">' + inner + '</span></li>';
  }

  function renderNews(el, list) {
    var limit = parseInt(el.getAttribute('data-limit') || '0', 10);
    var onListPage = !limit;
    var items = sortNews(list).slice(0, 300);
    var shown = limit ? items.slice(0, limit) : items;
    el.innerHTML = shown.length ? shown.map(function (n) { return newsRow(n, items.indexOf(n), onListPage); }).join('')
      : '<li class="none">現在お知らせはありません。</li>';

    if (!onListPage) return;

    // カテゴリ絞り込み
    var bar = document.querySelector('[data-news-filter]');
    var empty = document.querySelector('[data-news-empty]');
    if (bar) {
      var cats = ['すべて'];
      items.forEach(function (n) { var c = n.category || 'お知らせ'; if (cats.indexOf(c) < 0) cats.push(c); });
      bar.innerHTML = cats.map(function (c, i) {
        return '<button type="button" class="chip" data-cat="' + esc(c) + '" aria-pressed="' + (i === 0) + '">' + esc(c) + '</button>';
      }).join('');
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('.chip'); if (!b) return;
        var c = b.getAttribute('data-cat'), n = 0;
        el.querySelectorAll('li').forEach(function (li) {
          var s = c === 'すべて' || li.getAttribute('data-cat') === c; li.hidden = !s; if (s) n++;
        });
        bar.querySelectorAll('.chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        if (empty) empty.hidden = n > 0;
      });
    }

    // 月別アーカイブ
    var arc = document.querySelector('[data-news-archive]');
    if (arc) {
      var counts = {}, order = [];
      items.forEach(function (n) {
        if (n.pinned) return;
        var m = String(n.date || '').match(/(\d{4})-(\d{1,2})/); if (!m) return;
        var k = m[1] + '年' + parseInt(m[2], 10) + '月';
        if (!counts[k]) { counts[k] = 0; order.push(k); } counts[k]++;
      });
      arc.innerHTML = order.map(function (k) { return '<li><span>' + k + '</span><span>(' + counts[k] + ')</span></li>'; }).join('') || '<li><span>—</span></li>';
    }

    // #n3 のようなリンクで来たら、その記事を開く
    var h = location.hash && document.querySelector(location.hash);
    if (h && h.tagName === 'DETAILS') { h.open = true; h.scrollIntoView(); }
  }

  /* ---------- 釣果 ---------- */
  function sortReports(list) {
    return list.filter(function (r) { return r && (r.method || r.catch); }).sort(function (a, b) {
      return key(b.date).localeCompare(key(a.date));
    });
  }

  function reportCard(r, blog) {
    var k = BOATKEY[r.boat] || '';
    var alt = esc((r.boat || '') + ' ' + (r.method || '') + 'の釣果');
    var srcs = [r.photo].concat(Array.isArray(r.photos) ? r.photos : []).map(img).filter(Boolean).slice(0, 10);
    var src = srcs[0] || '';
    var tags = srcs.map(function (s, i) { return '<img class="report-photo" src="' + esc(s) + '" alt="' + alt + (srcs.length > 1 ? '（' + (i + 1) + '/' + srcs.length + '）' : '') + '" loading="lazy">'; });
    var photo = tags[0] || '';
    if (srcs.length > 1) {
      var thumbs = srcs.map(function (s, i) {
        return '<button type="button" class="g-thumb' + (i ? '' : ' on') + '" data-i="' + i + '" aria-label="写真' + (i + 1) + 'を表示"><img src="' + esc(s) + '" alt="" loading="lazy"></button>';
      }).join('');
      photo = '<div class="gallery"><div class="g-view"><div class="report-photos" tabindex="0" aria-label="写真' + srcs.length + '枚">' + tags.join('') + '</div>' +
        '<button type="button" class="g-nav g-prev" aria-label="前の写真">‹</button><button type="button" class="g-nav g-next" aria-label="次の写真">›</button>' +
        '<span class="g-count"><b>1</b> / ' + srcs.length + '</span></div><div class="g-thumbs">' + thumbs + '</div></div>';
    }
    var comment = r.comment ? '<span class="catch comment">' + nl2br(r.comment) + '</span>' : '';
    return '<article class="report' + (src ? ' has-photo' : '') + '" data-boat="' + k + '">' + photo +
      '<div class="report-body"><span class="top"><span class="boat-tag">' + esc(r.boat || '') + '</span><span class="mono meta">' + ymd(r.date) + '</span></span>' +
      '<span class="method">' + esc(r.method || '') + '</span>' +
      '<span class="catch">' + nl2br(r.catch || '') + '</span>' + comment + '</div></article>';
  }

  function renderReports(el, list) {
    var limit = parseInt(el.getAttribute('data-limit') || '0', 10);
    var items = sortReports(list).slice(0, 300);
    var shown = limit ? items.slice(0, limit) : items;
    el.innerHTML = shown.map(function (r) { return reportCard(r); }).join('');
    var empty = document.querySelector('[data-report-empty]');
    var count = document.querySelector('[data-report-count]');
    var bar = document.querySelector('[data-report-filter]');
    if (limit) { if (!shown.length) el.innerHTML = '<p class="empty">釣果は準備中です。</p>'; return; }

    function apply(k) {
      var n = 0;
      el.querySelectorAll('.report').forEach(function (c) {
        var s = k === 'all' || c.getAttribute('data-boat') === k; c.hidden = !s; if (s) n++;
      });
      if (bar) bar.querySelectorAll('.chip').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-boat') === k); });
      if (empty) empty.hidden = n > 0;
      if (count) count.textContent = n + '件の釣果';
    }
    if (bar) bar.addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) apply(b.getAttribute('data-boat')); });
    var map = { b1: '1', b3: '3', b5: '5', ferry: 'ferry' };
    apply(map[(location.hash || '').slice(1)] || 'all');
    window.addEventListener('hashchange', function () { var k = map[location.hash.slice(1)]; if (k) apply(k); });
  }

  /* ---------- 起動 ---------- */
  var newsEls = document.querySelectorAll('[data-news-list]');
  if (newsEls.length) {
    load('data/news.json').then(function (list) {
      newsEls.forEach(function (el) { renderNews(el, Array.isArray(list) ? list : []); });
    }).catch(function () {
      newsEls.forEach(function (el) { el.innerHTML = '<li class="none">お知らせを読み込めませんでした。時間をおいて再読み込みしてください。</li>'; });
    });
  }
  var repEls = document.querySelectorAll('[data-report-list]');
  if (repEls.length) {
    load('data/reports.json').then(function (list) {
      repEls.forEach(function (el) { renderReports(el, Array.isArray(list) ? list : []); });
    }).catch(function () {
      repEls.forEach(function (el) { el.innerHTML = '<p class="empty">釣果を読み込めませんでした。時間をおいて再読み込みしてください。</p>'; });
    });
  }

  // 釣果写真が複数あるときのギャラリー（矢印・サムネイル・スワイプ）
  function galIndex(strip) { return Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth)); }
  function galGo(g, i) {
    var strip = g.querySelector('.report-photos'), n = strip.children.length;
    i = (i + n) % n;
    strip.scrollTo({ left: i * strip.clientWidth, behavior: 'smooth' });
    galMark(g, i);
  }
  function galMark(g, i) {
    var b = g.querySelector('.g-count b'); if (b) b.textContent = i + 1;
    Array.prototype.forEach.call(g.querySelectorAll('.g-thumb'), function (t, k) { t.classList.toggle('on', k === i); });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.g-nav, .g-thumb'); if (!t) return;
    var g = t.closest('.gallery'); if (!g) return;
    var strip = g.querySelector('.report-photos'), cur = galIndex(strip);
    if (t.classList.contains('g-thumb')) galGo(g, parseInt(t.getAttribute('data-i'), 10) || 0);
    else galGo(g, cur + (t.classList.contains('g-next') ? 1 : -1));
  });
  document.addEventListener('scroll', function (e) {
    var el = e.target;
    if (el && el.classList && el.classList.contains('report-photos')) galMark(el.closest('.gallery'), galIndex(el));
  }, true);
})();
