// Home page: search by name or ingredient, filter by tag. State lives in the URL (?q=…&tag=…) so links can be shared.
(function () {
  'use strict';
  var q = document.getElementById('q'), cards = [].slice.call(document.querySelectorAll('#cards li')),
      chips = [].slice.call(document.querySelectorAll('.chip')), count = document.getElementById('count'),
      empty = document.getElementById('empty'), active = [];
  var norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss'); };
  cards.forEach(function (li) { li._s = norm(li.dataset.search); li._t = li.dataset.tags.split('|'); });

  var params = new URLSearchParams(location.search);
  q.value = params.get('q') || '';
  active = params.getAll('tag');

  function apply(push) {
    var words = norm(q.value).split(/\s+/).filter(Boolean), shown = 0;
    cards.forEach(function (li) {
      var ok = words.every(function (w) { return li._s.indexOf(w) > -1; }) &&
               active.every(function (t) { return li._t.indexOf(t) > -1; });
      li.hidden = !ok; if (ok) shown++;
    });
    chips.forEach(function (c) { c.setAttribute('aria-pressed', active.indexOf(c.dataset.tag) > -1); });
    count.textContent = shown === cards.length ? cards.length + ' Rezepte' : shown + ' von ' + cards.length + ' Rezepten';
    empty.hidden = shown > 0 || !cards.length;
    if (push) {
      var p = new URLSearchParams(); if (q.value.trim()) p.set('q', q.value.trim()); active.forEach(function (t) { p.append('tag', t); });
      history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : ''));
    }
  }
  q.addEventListener('input', function () { apply(true); });
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var i = active.indexOf(c.dataset.tag);
      if (i > -1) active.splice(i, 1); else active.push(c.dataset.tag);
      apply(true);
    });
  });
  document.getElementById('clear').addEventListener('click', function () { q.value = ''; active = []; apply(true); q.focus(); });
  apply(false);
})();
