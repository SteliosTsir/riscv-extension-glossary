(function () {
  'use strict';
  var D = window.DATA, E = D.exts, I = D.insns;
  var main = document.getElementById('main');
  var nav = document.getElementById('nav');
  var qbox = document.getElementById('q');

  /* ---- implemented-in-BareMetal tracking (saved in localStorage) ---- */
  var KEY = 'rvg-progress', done = {}, storageOk = true, cache = {};
  try {
    JSON.parse(localStorage.getItem(KEY) || '[]').forEach(function (k) { if (typeof k === 'string') done[k] = true; });
  } catch (err) { storageOk = false; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(Object.keys(done))); storageOk = true; } catch (err) { storageOk = false; }
  }
  var TKIDS = {};
  function indexTree(items) {
    items.forEach(function (it) {
      var k = TKIDS[it.id] = TKIDS[it.id] || [];
      (it.ch || []).forEach(function (c) { if (k.indexOf(c.id) < 0) k.push(c.id); });
      indexTree(it.ch || []);
    });
  }
  D.cats.forEach(function (c) { indexTree(c.items); });
  function kids(id) {
    var out = (TKIDS[id] || []).slice();
    (E[id].inc || []).forEach(function (k) { if (E[k] && k !== id && out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  var RK = {};
  function rowKeys(id) {
    if (!RK[id]) {
      var seen = {}, out = [];
      (E[id].rows || []).forEach(function (r) {
        var k = E[id].slug + '|' + r.k;
        if (!seen[k]) { seen[k] = 1; out.push(k); }
      });
      RK[id] = out;
    }
    return RK[id];
  }
  /* An extension with its own instructions is done when all are ticked. One without (B, Zkn, Zce ...) follows
     the extensions it contains. One with neither (Ztso, Zkt ...) has its own tick. */
  function status(id, trail) {
    if (cache[id]) return cache[id];
    trail = trail || {};
    var keys = rowKeys(id), r, n = 0;
    if (keys.length) {
      keys.forEach(function (k) { if (done[k]) n++; });
      r = { kind: 'rows', n: n, t: keys.length };
    } else {
      var ks = kids(id).filter(function (k) { return !trail[k]; }), p = false;
      if (ks.length) {
        trail[id] = 1;
        ks.forEach(function (k) {
          var s2 = status(k, trail);
          if (s2.st === 'done') n++; else if (s2.st === 'part') p = true;
        });
        delete trail[id];
        r = { kind: 'group', n: n, t: ks.length, p: p };
      } else {
        r = { kind: 'leaf', n: done['e|' + E[id].slug] ? 1 : 0, t: 1 };
      }
    }
    r.st = r.n === r.t ? 'done' : (r.n > 0 || r.p) ? 'part' : 'none';
    cache[id] = r;
    return r;
  }
  function setExt(id, val, trail) {
    trail = trail || {};
    var keys = rowKeys(id);
    if (keys.length) {
      keys.forEach(function (k) { if (val) done[k] = true; else delete done[k]; });
      return;
    }
    var ks = kids(id).filter(function (k) { return !trail[k]; });
    if (ks.length) {
      trail[id] = 1;
      ks.forEach(function (k) { setExt(k, val, trail); });
      delete trail[id];
      return;
    }
    var key = 'e|' + E[id].slug;
    if (val) done[key] = true; else delete done[key];
  }
  function progText(id, long) {
    var s = status(id);
    if (s.kind === 'rows') return s.n + ' of ' + s.t + (long ? ' instructions' : '');
    if (s.kind === 'group') return s.n + ' of ' + s.t + (long ? ' included extensions' : ' parts');
    return s.st === 'done' ? 'done' : '';
  }
  function totals() {
    var n = 0, t = 0, x = 0, ids = Object.keys(E);
    ids.forEach(function (id) {
      var ks = rowKeys(id);
      t += ks.length;
      ks.forEach(function (k) { if (done[k]) n++; });
      if (status(id).st === 'done') x++;
    });
    return { n: n, t: t, x: x, xt: ids.length };
  }
  function qa(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function refresh() {
    cache = {};
    qa('input[data-rk]').forEach(function (el) { el.checked = !!done[el.getAttribute('data-rk')]; });
    qa('input[data-ext]').forEach(function (el) {
      var s = status(el.getAttribute('data-ext'));
      el.checked = s.st === 'done'; el.indeterminate = s.st === 'part';
    });
    qa('.prog[data-ext]').forEach(function (el) { el.textContent = progText(el.getAttribute('data-ext'), el.hasAttribute('data-long')); });
    qa('.mk[data-ext]').forEach(function (el) {
      var id = el.getAttribute('data-ext'), s = status(id);
      el.className = 'mk ' + s.st;
      el.textContent = s.st === 'done' ? '✓' : s.st === 'part' ? progText(id).replace(' of ', '/').replace(' parts', '') : '';
    });
    var tp = document.getElementById('top-prog');
    if (tp) { var tt = totals(); tp.textContent = tt.t ? Math.round(100 * tt.n / tt.t) + '%' : ''; }
    var sum = document.getElementById('pg-sum');
    if (sum) {
      var t = totals(), pct = t.t ? Math.round(100 * t.n / t.t) : 0;
      sum.innerHTML = '<strong>' + t.n + ' of ' + t.t + '</strong> instruction entries ticked (' + pct + '%) · <strong>' + t.x + ' of ' + t.xt + '</strong> extensions complete';
      document.getElementById('pg-bar').style.width = pct + '%';
    }
    var bk = document.getElementById('bk');
    if (bk && document.activeElement !== bk) bk.value = JSON.stringify(Object.keys(done));
    var warn = document.getElementById('pg-warn');
    if (warn) warn.hidden = storageOk;
  }
  function ck(attr, label) {
    return '<input type="checkbox" class="ck" ' + attr + ' aria-label="' + esc(label) + '">';
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }

  var OPD = {
    rd: 'destination register', rs1: 'first source register, or the base address register for memory instructions',
    rs2: 'second source register, or the data to store for store instructions', rs3: 'third source register (fused multiply-add)',
    imm: 'immediate value', uimm: 'unsigned immediate value', nzimm: 'non-zero immediate value', nzuimm: 'non-zero unsigned immediate',
    shamt: 'shift amount (immediate)', offset: 'signed byte offset', csr: 'CSR address', rm: 'rounding mode (optional)',
    base: 'register holding the address', bs: 'byte select, 0 to 3', rnum: 'AES round number', index: 'table index',
    reg_list: 'list of registers to save or restore', stack_adj: 'extra stack adjustment', sp: 'stack pointer (x2)',
    r1s: 's-register', r2s: 's-register', imm20: '20-bit immediate (the landing-pad label)',
    vd: 'destination vector register', vs1: 'first source vector register', vs2: 'second source vector register',
    vs3: 'vector register holding the data to store', vm: 'mask: write v0.t to apply the mask in v0, or leave it out to process every element',
    v0: 'mask register v0', vtypei: 'immediate that sets element width and register grouping',
    nf: 'number of fields per segment (2 to 8)', eew: 'element width in bits', nr: 'number of registers (1, 2, 4 or 8)'
  };

  function extLink(id, label) {
    var e = E[id];
    if (e) return '<a class="chip" href="#ext-' + e.slug + '">' + esc(label || id) + '</a>';
    var fam = D.alias[slug(id)];
    if (fam) return '<a class="chip" href="#ext-' + E[fam].slug + '">' + esc(label || id) + '</a>';
    return '<span class="chip">' + esc(label || id) + '</span>';
  }
  function tags(c) {
    return (c || []).map(function (x) {
      var k = /^RV32/.test(x) || x === 'XLEN = 32' ? 'rv32' : /^RV64|^XLEN ≥/.test(x) ? 'rv64' : 'need';
      return '<span class="tag ' + k + '">' + esc(x) + '</span>';
    }).join(' ');
  }
  function ctxPath(path) { return path && path.length ? path.join(' › ') : ''; }

  /* ---- navigation list ---- */
  function renderNav() {
    var h = '';
    D.cats.forEach(function (c) {
      h += '<h2>' + esc(c.name) + '</h2><ul>';
      c.items.forEach(function (it) { h += navItem(it); });
      h += '</ul>';
    });
    nav.innerHTML = h;
  }
  function navItem(it) {
    var e = E[it.id];
    var s = '<li><a href="#ext-' + e.slug + '" data-slug="' + e.slug + '"><span>' + esc(it.id) + '</span><span class="mk" data-ext="' + esc(it.id) + '"></span></a>';
    if (it.ch && it.ch.length) { s += '<ul>' + it.ch.map(navItem).join('') + '</ul>'; }
    return s + '</li>';
  }
  function markNav(slugName) {
    var links = nav.querySelectorAll('a');
    var found = null;
    Array.prototype.forEach.call(links, function (a) {
      if (a.getAttribute('data-slug') === slugName && !found) { a.setAttribute('aria-current', 'page'); found = a; }
      else a.removeAttribute('aria-current');
    });
    if (found) {
      var r = found.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      if (r.top < nr.top || r.bottom > nr.bottom) nav.scrollTop += r.top - nr.top - nr.height / 2;
    }
  }

  /* ---- views ---- */
  function home() {
    var nE = Object.keys(E).length, nI = Object.keys(I).length;
    var h = '<h1>RISC-V extension glossary</h1>' +
      '<p class="lead">Look up the unprivileged RISC-V extensions and the instructions each one defines: what it adds, why it exists, and what each instruction does.</p>' +
      '<p class="stats">' + nE + ' extensions · ' + nI + ' instructions. Pick an extension on the left, or search for a name such as <span class="mono">Zba</span> or a mnemonic such as <span class="mono">SH1ADD</span>.</p>' +
      '<div class="cats">';
    D.cats.forEach(function (c) {
      var ids = [];
      (function collect(items) { items.forEach(function (it) { ids.push(it.id); collect(it.ch || []); }); })(c.items);
      h += '<section class="card cat"><h3>' + esc(c.name) + '</h3><div class="chips">' +
        ids.map(function (i) { return extLink(i); }).join('') + '</div></section>';
    });
    h += '</div><p class="foot">Built from the RISC-V Unprivileged ISA manual (version 20260120) and a hand-checked list of extensions and instructions. The descriptions are short summaries. The manual is the reference for exact behaviour.</p>';
    main.innerHTML = h;
    markNav('');
    document.title = 'RISC-V Extension Glossary';
  }

  function section(title, body) { return body ? '<h2 class="sec">' + title + '</h2>' + body : ''; }
  function list(ids) { return ids.map(function (i) { return extLink(i); }).join(' '); }

  function extView(id) {
    var e = E[id];
    var h = '';
    h += '<h1 class="mono">' + esc(e.id) + '</h1><p class="sub">' + esc(e.name) + '</p>';
    h += '<div class="impl-row"><label class="impl">' + ck('data-ext="' + esc(e.id) + '"', 'Mark ' + e.id + ' as implemented in BareMetal') +
      ' Implemented in BareMetal</label><span class="prog" data-ext="' + esc(e.id) + '" data-long></span></div>';
    var meta = '';
    if (e.parent) meta += '<div><span class="lbl">Part of</span>' + extLink(e.parent) + '</div>';
    var also = (e.partof || []).filter(function (x) { return x !== e.parent; });
    if (also.length) meta += '<div><span class="lbl">Included in</span>' + list(also) + '</div>';
    if (e.req && e.req.length) meta += '<div><span class="lbl">Requires</span>' + list(e.req) + '</div>';
    if (e.inc && e.inc.length) meta += '<div><span class="lbl">Includes</span>' + list(e.inc) + '</div>';
    if (meta) h += '<div class="meta">' + meta + '</div>';
    h += section('What it adds', '<p class="lead">' + esc(e.s) + '</p>');
    h += section('Why it is useful', '<p>' + esc(e.w) + '</p>');
    if (e.sw) h += section('Without it', '<p>' + esc(e.sw) + '</p>');
    if (e.note) h += section('Notes', '<p>' + esc(e.note) + '</p>');
    if (e.csrs) {
      h += section('Registers and CSRs', '<div class="card scroll"><table class="kv">' + e.csrs.map(function (c) {
        return '<tr><td class="mono">' + esc(c[0]) + '</td><td>' + esc(c[1]) + '</td></tr>';
      }).join('') + '</table></div>');
    }
    if (e.family) {
      h += section('Members', '<div class="card scroll"><table class="kv">' + e.family.map(function (f) {
        return '<tr><td class="mono">' + esc(f[0]) + '</td><td>' + esc(f[1]) + '</td></tr>';
      }).join('') + '</table></div>');
    }
    if (e.rows && e.rows.length) h += rowsView(e);
    else if (!e.family && !e.csrs) {
      h += section('Instructions', '<p>This extension defines no instructions of its own.' + (e.inc && e.inc.length ? ' Follow the links above to the extensions it includes.' : '') + '</p>');
    }
    main.innerHTML = h;
    document.title = e.id + ' · RISC-V Extension Glossary';
    markNav(e.slug);
    wireFilter();
  }

  function rowsView(e) {
    var groups = [], idx = {};
    e.rows.forEach(function (r) {
      var key = (r.g || []).join('\u0001');
      if (!(key in idx)) { idx[key] = groups.length; groups.push({ g: r.g || [], rows: [] }); }
      groups[idx[key]].rows.push(r);
    });
    var h = '<div class="tools"><h2>Instructions (' + e.rows.length + ')</h2>' +
      '<input id="flt" type="search" placeholder="Filter this list" aria-label="Filter instructions in this extension" autocomplete="off"></div>';
    var lastTop = null;
    groups.forEach(function (g) {
      h += '<section class="grp">';
      var top = g.g[0] || '';
      if (top && top !== lastTop) h += '<h3>' + esc(top) + '</h3>';
      lastTop = top;
      var sub = g.g.slice(1).join(' › ');
      if (sub) h += '<h4>' + esc(sub) + '</h4>';
      h += '<div class="rows">' + g.rows.map(function (r) { return rowHtml(r, e); }).join('') + '</div></section>';
    });
    h += '<div class="empty" id="none" hidden>No instruction in this extension matches.</div>';
    return h;
  }
  function rowHtml(r, e) {
    var ins = I[r.k];
    var q = (ins.m + ' ' + r.ops + ' ' + ins.d).toLowerCase();
    var note = r.n ? '<div class="nt">' + esc(r.n.charAt(0).toUpperCase() + r.n.slice(1)) + '.</div>' : '';
    var t = tags(r.c);
    return '<div class="row" data-q="' + esc(q) + '"><div class="m">' + ck('data-rk="' + e.slug + '|' + r.k + '"', 'Mark ' + ins.m + ' in ' + e.id + ' as implemented') +
      '<a href="#i-' + r.k + '">' + esc(ins.m) + '</a></div>' +
      '<div class="o">' + esc(r.ops) + '</div><div class="d">' + esc(ins.d) + note + (t ? '<div class="tags">' + t + '</div>' : '') + '</div></div>';
  }
  function wireFilter() {
    var f = document.getElementById('flt');
    if (!f) return;
    f.addEventListener('input', function () {
      var q = f.value.trim().toLowerCase(), any = false;
      Array.prototype.forEach.call(main.querySelectorAll('.grp'), function (g) {
        var vis = 0;
        Array.prototype.forEach.call(g.querySelectorAll('.row'), function (r) {
          var show = !q || r.getAttribute('data-q').indexOf(q) !== -1;
          r.hidden = !show; if (show) vis++;
        });
        g.hidden = vis === 0; if (vis) any = true;
      });
      document.getElementById('none').hidden = any;
    });
  }

  function insView(k) {
    var ins = I[k];
    var h = '<h1 class="mono">' + esc(ins.m) + '</h1>';
    var ids = [];
    ins.o.forEach(function (o) { if (ids.indexOf(o.e) === -1) ids.push(o.e); });
    h += '<div class="meta"><div><span class="lbl">Defined in</span>' + list(ids) + '</div></div>';
    h += section('What it does', '<p class="lead">' + esc(ins.d) + '</p>' + (ins.f ? '<p>Form: ' + esc(ins.f) + '.</p>' : ''));
    h += section('Where it appears', '<div class="card scroll"><table class="kv">' + ins.o.map(function (o) {
      var e = E[o.e];
      var where = ctxPath(o.g);
      var t = tags(o.c);
      return '<tr><td>' + ck('data-rk="' + e.slug + '|' + k + '"', 'Mark ' + ins.m + ' in ' + o.e + ' as implemented') + extLink(o.e) + '<div class="nt" style="color:var(--muted);font-size:13px">' + esc(e.name) + '</div></td>' +
        '<td class="mono">' + esc(ins.m) + (o.ops ? ' ' + esc(o.ops) : '') + '</td>' +
        '<td>' + (where ? esc(where) : '') + (o.n ? (where ? '<br>' : '') + esc(o.n.charAt(0).toUpperCase() + o.n.slice(1)) : '') + (o.ref ? 'Gains 16-bit element support' : '') + (t ? '<div style="margin-top:3px">' + t + '</div>' : '') + '</td></tr>';
    }).join('') + '</table></div>');
    if (ids.some(function (i) { return /^Z[fdh]inx|^Zhinx/.test(i); })) {
      h += '<p class="foot">In Zfinx, Zdinx, Zhinx and Zhinxmin the operands are integer (x) registers, not floating-point (f) registers.</p>';
    }
    var seen = {}, toks = [];
    ins.o.forEach(function (o) {
      (o.ops + ' ' + ins.m).replace(/[a-z][a-z0-9_]*/g, function (t) { if (OPD[t] && !seen[t]) { seen[t] = 1; toks.push(t); } });
    });
    if (toks.length) {
      h += section('Operands', '<dl class="legend">' + toks.map(function (t) { return '<dt>' + esc(t) + '</dt><dd>' + esc(OPD[t]) + '</dd>'; }).join('') + '</dl>');
    }
    main.innerHTML = h;
    document.title = ins.m + ' · RISC-V Extension Glossary';
    markNav('');
  }

  function progressView() {
    var groups = { done: [], part: [], none: [] };
    Object.keys(E).forEach(function (id) { groups[status(id).st].push(id); });
    function list(title, ids, open) {
      if (!ids.length) return '';
      return '<details class="pg"' + (open ? ' open' : '') + '><summary>' + title + ' <span class="n">' + ids.length + '</span></summary><ul class="pl">' +
        ids.map(function (id) { return '<li>' + ck('data-ext="' + esc(id) + '"', 'Mark ' + id + ' as implemented') + extLink(id) +
          '<span class="prog" data-ext="' + esc(id) + '"></span></li>'; }).join('') + '</ul></details>';
    }
    main.innerHTML = '<h1>BareMetal progress</h1>' +
      '<p class="lead">Tick the instructions you have implemented in the <a href="https://github.com/SteliosTsir/BareMetal" target="_blank" rel="noopener">BareMetal SDK</a>. ' +
      'Each instruction has a box on its extension page, and an extension is complete when all of its boxes are ticked. Nothing is hidden: ticked items stay in the glossary.</p>' +
      '<p class="warn" id="pg-warn" hidden>The browser refused to store the ticks, so they will be lost when this page closes. Use the backup below.</p>' +
      '<div class="card"><div id="pg-sum"></div><div class="bar"><div id="pg-bar"></div></div></div>' +
      list('In progress', groups.part, true) + list('Not started', groups.none, true) + list('Complete', groups.done, true) +
      '<h2 class="sec">Backup</h2><p>Ticks are saved in this browser only. Copy the text below to keep them, or paste a saved copy and load it to restore them on another browser.</p>' +
      '<textarea id="bk" rows="3" spellcheck="false" aria-label="Backup text"></textarea>' +
      '<p class="btns"><button type="button" id="bk-load">Load</button> <button type="button" id="bk-clear">Clear all</button> <span id="bk-msg" role="status"></span></p>';
    document.title = 'Progress · RISC-V Extension Glossary';
    markNav('');
    document.getElementById('bk-load').addEventListener('click', function () {
      var msg = document.getElementById('bk-msg');
      try {
        var a = JSON.parse(document.getElementById('bk').value);
        if (!Array.isArray(a)) throw 0;
        done = {};
        a.forEach(function (k) { if (typeof k === 'string') done[k] = true; });
        save(); progressView(); refresh();
        document.getElementById('bk-msg').textContent = 'Loaded.';
      } catch (err) { msg.textContent = 'That is not a valid backup.'; }
    });
    var clr = document.getElementById('bk-clear');
    clr.addEventListener('click', function () {
      if (clr.getAttribute('data-sure') !== '1') { clr.setAttribute('data-sure', '1'); clr.textContent = 'Click again to clear everything'; return; }
      done = {}; save(); progressView(); refresh();
    });
  }

  /* ---- search ---- */
  var SEARCH = Object.keys(I).map(function (k) {
    var ins = I[k], ids = [];
    ins.o.forEach(function (o) { if (ids.indexOf(o.e) === -1) ids.push(o.e); });
    return { k: k, m: ins.m.toLowerCase(), hay: (ins.m + ' ' + ins.d + ' ' + ids.join(' ')).toLowerCase(), ids: ids };
  });
  var ESEARCH = Object.keys(E).map(function (id) {
    var e = E[id], al = '';
    Object.keys(D.alias).forEach(function (a) { if (D.alias[a] === id) al += ' ' + a; });
    return { id: id, idl: id.toLowerCase(), al: al, hay: (id + ' ' + e.name + ' ' + e.s + ' ' + al).toLowerCase() };
  });
  function search(raw) {
    var q = raw.trim().toLowerCase();
    var words = q.split(/\s+/).filter(Boolean);
    var ex = [], ix = [];
    ESEARCH.forEach(function (x) {
      if (!words.every(function (w) { return x.hay.indexOf(w) !== -1; })) return;
      var sc = x.idl === q ? 100 : x.idl.indexOf(q) === 0 ? 80 : x.al.split(' ').indexOf(slug(q)) !== -1 ? 90 : x.idl.indexOf(q) !== -1 ? 50 : x.hay.indexOf(q) !== -1 ? 30 : 10;
      ex.push([sc, x.id]);
    });
    SEARCH.forEach(function (x) {
      if (!words.every(function (w) { return x.hay.indexOf(w) !== -1; })) return;
      var sc = x.m === q ? 100 : x.m.indexOf(q) === 0 ? 80 : x.m.indexOf(q) !== -1 ? 60 : 10;
      ix.push([sc, x.k]);
    });
    var byScore = function (a, b) { return b[0] - a[0] || (a[1] < b[1] ? -1 : 1); };
    ex.sort(byScore); ix.sort(byScore);
    var h = '<h1>Search</h1><p class="sub">' + ex.length + ' extensions and ' + ix.length + ' instructions match “' + esc(raw.trim()) + '”.</p>';
    if (ex.length) {
      h += '<div class="res-h">Extensions</div><div class="rows">' + ex.slice(0, 15).map(function (r) {
        var e = E[r[1]];
        return '<div class="res"><div class="m"><a href="#ext-' + e.slug + '">' + esc(e.id) + '</a></div><div class="d">' + esc(e.name) + '. ' + esc(e.s) + '</div></div>';
      }).join('') + '</div>';
    }
    if (ix.length) {
      var cap = 80;
      h += '<div class="res-h">Instructions' + (ix.length > cap ? ' (first ' + cap + ' of ' + ix.length + ', narrow the search to see others)' : '') + '</div><div class="rows">' +
        ix.slice(0, cap).map(function (r) {
          var ins = I[r[1]], s = SEARCH.filter(function (z) { return z.k === r[1]; })[0];
          return '<div class="res"><div class="m"><a href="#i-' + r[1] + '">' + esc(ins.m) + '</a></div><div class="d">' + esc(ins.d) +
            '<div class="x">' + s.ids.map(function (i) { return extLink(i); }).join('') + '</div></div></div>';
        }).join('') + '</div>';
    }
    if (!ex.length && !ix.length) h += '<p>Nothing matches. Try a shorter word, or an extension name such as Zba.</p>';
    main.innerHTML = h;
    markNav('');
    document.title = 'Search · RISC-V Extension Glossary';
    refresh();
  }

  /* ---- routing ---- */
  var lastHash = '';
  function route() {
    var hash = location.hash.replace(/^#/, '');
    document.body.classList.remove('navopen');
    document.getElementById('menu-btn').setAttribute('aria-expanded', 'false');
    var m;
    if ((m = /^ext-(.+)$/.exec(hash))) {
      var id = null;
      Object.keys(E).forEach(function (k) { if (E[k].slug === m[1]) id = k; });
      if (!id && D.alias[m[1]]) id = D.alias[m[1]];
      if (id) { extView(id); refresh(); window.scrollTo(0, 0); return; }
    } else if ((m = /^i-(.+)$/.exec(hash))) {
      if (I[m[1]]) { insView(m[1]); refresh(); window.scrollTo(0, 0); return; }
    } else if (hash === 'progress') {
      progressView(); refresh(); window.scrollTo(0, 0); return;
    }
    home(); refresh(); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { qbox.value = ''; route(); });

  var timer = null;
  qbox.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (qbox.value.trim()) { search(qbox.value); window.scrollTo(0, 0); } else route();
    }, 120);
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el.classList || !el.classList.contains('ck')) return;
    if (el.hasAttribute('data-rk')) { if (el.checked) done[el.getAttribute('data-rk')] = true; else delete done[el.getAttribute('data-rk')]; }
    else setExt(el.getAttribute('data-ext'), el.checked);
    save(); refresh();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === '/' && document.activeElement !== qbox && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { ev.preventDefault(); qbox.focus(); }
    if (ev.key === 'Escape' && document.activeElement === qbox) { qbox.value = ''; route(); qbox.blur(); }
  });
  document.getElementById('menu-btn').addEventListener('click', function () {
    var open = document.body.classList.toggle('navopen');
    this.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  renderNav();
  route();
})();
