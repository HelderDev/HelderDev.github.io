/* Radio Helder FM: mini-player powered by the free Radio Browser API (radio-browser.info) */
(function () {
  var MIRRORS = ['de1', 'de2', 'fi1', 'nl1', 'at1'].map(function (s) { return 'https://' + s + '.api.radio-browser.info'; });
  var TAGS = ['synthwave', 'retrowave', '80s', 'lofi'];
  var PER_TAG = 4;
  var st = [], cur = 0, base = null, ready = null, fails = 0, playing = false;
  var audio = new Audio();
  audio.preload = 'none';
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  audio.volume = Math.max(0, Math.min(1, parseFloat(ls.get('radio-vol')) || 0.4));

  function api(path) {
    var order = base ? [base].concat(MIRRORS.filter(function (m) { return m !== base; })) : MIRRORS.slice().sort(function () { return Math.random() - 0.5; });
    return order.reduce(function (p, m) {
      return p.catch(function () {
        var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 6000);
        return fetch(m + path, { signal: c.signal }).then(function (r) {
          clearTimeout(t);
          if (!r.ok) throw 0;
          base = m;
          return r.json();
        });
      });
    }, Promise.reject());
  }

  function loadStations() {
    if (ready) return ready;
    var seen = {};
    ready = TAGS.reduce(function (p, tag) {
      return p.then(function () {
        return api('/json/stations/search?tag=' + tag + '&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=20').then(function (list) {
          var n = 0;
          list.forEach(function (x) {
            var u = x.url_resolved || x.url, name = (x.name || '').trim();
            if (n >= PER_TAG || !u || u.indexOf('https://') !== 0 || !name || seen[x.stationuuid]) return;
            seen[x.stationuuid] = 1; n++;
            st.push({ id: x.stationuuid, n: name, u: u });
          });
        }).catch(function () {});
      });
    }, Promise.resolve()).then(function () {
      var last = ls.get('radio-station');
      st.forEach(function (s, i) { if (s.id === last) cur = i; });
      ui();
    });
    return ready;
  }

  function play() {
    return loadStations().then(function () {
      if (!st.length) { ui(); return; }
      var s = st[cur];
      audio.src = s.u;
      ls.set('radio-station', s.id);
      ls.set('radio-off', '0');
      return audio.play().then(function () {
        playing = true; fails = 0; ui();
        api('/json/url/' + s.id).catch(function () {}); // counts a listen, as the API asks
      }).catch(function () { playing = false; ui(); });
    });
  }
  function pause() { audio.pause(); playing = false; ls.set('radio-off', '1'); ui(); }
  function toggle() { playing ? pause() : play(); }
  function step(d) {
    if (!st.length) { play(); return; }
    cur = (cur + d + st.length) % st.length;
    play();
  }
  audio.addEventListener('error', function () {
    if (!playing || ++fails > st.length) { playing = false; ui(); return; }
    step(1); // dead stream: skip to the next one
  });

  var css = '#rd{position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:30;display:flex;align-items:center;gap:8px;max-width:min(330px,calc(100vw - 28px));padding:7px 10px;background:rgba(21,10,48,.88);border:2px solid #ff2e88;border-radius:8px;box-shadow:0 0 16px rgba(45,226,230,.35);color:#fff1dc;font:13px/1.2 "DM Sans",system-ui,sans-serif;backdrop-filter:blur(6px)}' +
    '#rd button{all:unset;cursor:pointer;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:14px;color:#fff1dc;background:#2e1763;flex:none}' +
    '#rd button:hover{background:#ff2e88}#rd button:focus-visible{outline:3px solid #2de2e6}#rd #rp{background:#ff2e88;width:34px;height:34px}' +
    '#rd .i{min-width:0;flex:1}#rd b{display:block;font:11px "Bowlby One",Impact,sans-serif;color:#2de2e6;white-space:nowrap}' +
    '#rd .n{display:block;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#c9b8e8}' +
    '#rd input{width:56px;accent-color:#ff2e88}' +
    '#rd .eq{display:flex;gap:2px;align-items:flex-end;height:16px;flex:none}#rd .eq i{width:3px;height:4px;background:#ff8a3d;border-radius:1px}' +
    '#rd.on .eq i{animation:eq .8s ease-in-out infinite alternate}#rd.on .eq i:nth-child(2){animation-delay:-.3s}#rd.on .eq i:nth-child(3){animation-delay:-.6s}' +
    '@keyframes eq{to{height:16px}}' +
    '@media(pointer:coarse){#rd input{display:none}body.rg #rd{bottom:auto;top:calc(150px + env(safe-area-inset-top,0px))}}' +
    '@media(max-width:520px){#rd .n{max-width:80px}}' +
    '@media(prefers-reduced-motion:reduce){#rd.on .eq i{animation:none;height:10px}}';

  var box;
  function ui() {
    if (!box) return;
    var s = st[cur];
    box.className = playing ? 'on' : '';
    box.querySelector('.n').textContent = !st.length && ready ? 'No station available right now' : (s ? s.n : 'Press play');
    box.querySelector('#rp').textContent = playing ? '❚❚' : '▶';
    box.querySelector('#rp').setAttribute('aria-label', playing ? 'Pause radio' : 'Play radio');
  }
  function build() {
    var style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
    if (document.getElementById('map')) document.body.classList.add('rg');
    box = document.createElement('div'); box.id = 'rd'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Radio Helder FM');
    box.innerHTML = '<div class="eq" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="i"><b>Radio Helder FM</b><span class="n">Press play</span></div>' +
      '<button id="rb" aria-label="Previous station">⏮</button><button id="rp" aria-label="Play radio">▶</button><button id="rn" aria-label="Next station">⏭</button>' +
      '<input id="rv" type="range" min="0" max="1" step="0.05" aria-label="Radio volume" value="' + audio.volume + '">';
    document.body.appendChild(box);
    box.querySelector('#rp').onclick = function (e) { toggle(); e.currentTarget.blur(); };
    box.querySelector('#rb').onclick = function (e) { step(-1); e.currentTarget.blur(); };
    box.querySelector('#rn').onclick = function (e) { step(1); e.currentTarget.blur(); };
    box.querySelector('#rv').oninput = function (e) { audio.volume = +e.target.value; ls.set('radio-vol', e.target.value); };
    box.title = 'Stations from radio-browser.info';
    addEventListener('keydown', function (e) { if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) toggle(); });
    loadStations();
  }

  // The browser only allows sound after a click, so pages call Radio.auto() from a user gesture.
  window.Radio = { play: play, pause: pause, toggle: toggle, auto: function () { if (ls.get('radio-off') !== '1') play(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
