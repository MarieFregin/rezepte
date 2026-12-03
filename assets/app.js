// Recipe page behaviour: tick-off lists, servings scaling (+ Bring link), cooking timers, keep-screen-on, print.
(function () {
  'use strict';
  var key = 'rezepte:' + location.pathname;
  function load() { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(key, JSON.stringify(st)); } catch (e) {} }
  var st = load(); st.i = st.i || []; st.s = st.s || [];

  // --- ingredients tick-off ---
  var boxes = document.querySelectorAll('ul.check input');
  boxes.forEach(function (b, i) {
    b.checked = st.i.indexOf(i) > -1;
    b.addEventListener('change', function () {
      st.i = []; boxes.forEach(function (x, j) { if (x.checked) st.i.push(j); }); save();
    });
  });

  // --- steps tick-off, first open step is highlighted ---
  var steps = document.querySelectorAll('ol.steps li');
  function mark() {
    var cur = false;
    steps.forEach(function (li, i) {
      var d = st.s.indexOf(i) > -1;
      li.classList.toggle('done', d);
      li.classList.toggle('current', !d && !cur);
      if (!d && !cur) cur = true;
      li.setAttribute('aria-checked', d);
    });
  }
  steps.forEach(function (li, i) {
    li.setAttribute('role', 'checkbox'); li.tabIndex = 0;
    function t() { var k = st.s.indexOf(i); if (k > -1) st.s.splice(k, 1); else st.s.push(i); save(); mark(); }
    li.addEventListener('click', function (e) { if (e.target.closest('a,button')) return; t(); });
    li.addEventListener('keydown', function (e) { if (e.target !== li) return; if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); t(); } });
  });
  mark();
  var reset = document.getElementById('reset');
  if (reset) reset.addEventListener('click', function () {
    st.i = []; st.s = []; save(); boxes.forEach(function (b) { b.checked = false; }); mark();
  });

  // --- servings ---
  var out = document.getElementById('servings');
  var bring = document.getElementById('bring');
  var note = document.querySelector('.scaled-note');
  if (out) {
    var base = +out.dataset.base, n = st.n || base;
    var qtys = document.querySelectorAll('.qty[data-a]');
    var FR = [[.25, '¼'], [.5, '½'], [.75, '¾']];
    var num = function (v, unit) {
      var u = unit.split(' ')[0];
      if (u === 'g' || u === 'ml') {
        if (v >= 1000) return String(Math.round(v / 50) * 50);
        if (v >= 100) return String(Math.round(v / 10) * 10);
        if (v >= 20) return String(Math.round(v / 5) * 5);
        return String(Math.round(v));
      }
      if (!u && v >= 1) return String(Math.round(v));
      if (u === 'l' || u === 'kg') return String(Math.round(v * 10) / 10).replace('.', ',');
      var w = Math.floor(v), f = v - w, q = Math.round(f * 4) / 4;
      if (q === 1) { w++; q = 0; }
      var fr = ''; FR.forEach(function (p) { if (p[0] === q) fr = p[1]; });
      if (!w && !fr) return '¼';
      return (w ? String(w) : '') + fr;
    };
    function render() {
      out.textContent = n;
      var k = n / base;
      qtys.forEach(function (q) {
        if (!q.dataset.o) q.dataset.o = q.textContent;
        if (k === 1) { q.textContent = q.dataset.o; return; }
        var d = q.dataset, a = +d.a * k, s = d.pre + num(a, d.unit);
        if (d.b) s += '–' + num(+d.b * k, d.unit);
        q.textContent = s + (d.unit ? ' ' + d.unit : '');
      });
      if (bring) bring.href = 'https://api.getbring.com/rest/bringrecipes/deeplink?url=' + encodeURIComponent(bring.dataset.page) +
        '&source=web&baseQuantity=' + base + '&requestedQuantity=' + n;
      if (note) { note.hidden = n === base; note.querySelector('.sn').textContent = n; }
    }
    document.querySelector('.stepper .dec').addEventListener('click', function () { if (n > 1) { n--; st.n = n; save(); render(); } });
    document.querySelector('.stepper .inc').addEventListener('click', function () { if (n < 24) { n++; st.n = n; save(); render(); } });
    render();
  }

  // --- timers ---
  var bar = document.getElementById('timerbar'), timers = [], audio;
  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, .35, .7].forEach(function (t) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(.0001, audio.currentTime + t);
        g.gain.exponentialRampToValueAtTime(.4, audio.currentTime + t + .02);
        g.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + t + .3);
        o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .32);
      });
    } catch (e) {}
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
  }
  function fmt(s) { s = Math.max(0, Math.round(s)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
  function draw() {
    bar.hidden = !timers.length; document.body.classList.toggle('has-timers', !!timers.length);
    bar.innerHTML = '';
    timers.forEach(function (t) {
      var left = (t.end - Date.now()) / 1000, el = document.createElement('div');
      el.className = 't' + (left <= 0 ? ' ring' : '');
      el.innerHTML = '<span>' + (left > 0 ? fmt(left) : 'Fertig!') + '</span><small></small>';
      el.querySelector('small').textContent = 'Schritt ' + t.step;
      if (left > 0) { var p = document.createElement('button'); p.textContent = '+1'; p.setAttribute('aria-label', 'Eine Minute mehr');
        p.onclick = function () { t.end += 60000; draw(); }; el.appendChild(p); }
      var x = document.createElement('button'); x.textContent = left > 0 ? '✕' : 'OK'; x.setAttribute('aria-label', 'Timer beenden');
      x.onclick = function () { stop(t); }; el.appendChild(x);
      bar.appendChild(el);
    });
  }
  function stop(t) { timers.splice(timers.indexOf(t), 1); t.btn.classList.remove('running'); draw(); }
  setInterval(function () {
    if (!timers.length) return;
    timers.forEach(function (t) { if (!t.rang && t.end <= Date.now()) { t.rang = true; beep(); } else if (t.rang && (Date.now() - t.end) % 10000 < 1000) beep(); });
    draw();
  }, 1000);
  document.querySelectorAll('button.timer').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var running = timers.filter(function (t) { return t.btn === btn; })[0];
      if (running) { stop(running); return; }
      try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (er) {}
      var li = btn.closest('li'), step = Array.prototype.indexOf.call(steps, li) + 1;
      timers.push({ btn: btn, step: step, end: Date.now() + btn.dataset.min * 60000 });
      btn.classList.add('running'); draw();
    });
  });

  // --- keep screen on ---
  var w = document.getElementById('wake'), lock = null;
  async function grab() { try { lock = await navigator.wakeLock.request('screen'); w.setAttribute('aria-pressed', 'true');
    lock.addEventListener('release', function () { lock = null; if (document.visibilityState === 'visible') w.setAttribute('aria-pressed', 'false'); }); } catch (e) {} }
  if (w && 'wakeLock' in navigator) {
    w.hidden = false;
    w.addEventListener('click', function () { if (lock) { lock.release(); lock = null; w.setAttribute('aria-pressed', 'false'); } else grab(); });
    document.addEventListener('visibilitychange', function () {
      if (w.getAttribute('aria-pressed') === 'true' && !lock && document.visibilityState === 'visible') grab();
    });
  }

  // --- print, video (load YouTube only when opened) ---
  var p = document.getElementById('print'); if (p) p.addEventListener('click', function () { window.print(); });
  var v = document.querySelector('.video-wrap');
  if (v) v.addEventListener('toggle', function () { var f = v.querySelector('iframe'); if (v.open && !f.src) f.src = f.dataset.src; });
})();
