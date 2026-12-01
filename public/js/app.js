(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  var csrfMeta = $('meta[name="csrf-token"]');

  var root = document.documentElement;
  var store = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  // Mobile menu
  var toggle = $('.nav-toggle');
  var nav = $('#cat-nav');
  if (toggle && nav) toggle.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // "Produits" mega menu (all categories)
  var megaBtn = $('.mega-toggle');
  var mega = $('#mega-menu');
  if (megaBtn && mega) {
    var setMega = function (open) {
      mega.hidden = !open;
      megaBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    megaBtn.addEventListener('click', function (e) { e.stopPropagation(); setMega(mega.hidden); });
    document.addEventListener('click', function (e) { if (!mega.hidden && !mega.contains(e.target)) setMega(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !mega.hidden) { setMega(false); megaBtn.focus(); } });
  }

  // Light / dark theme
  $$('.theme-toggle').forEach(function (b) {
    b.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      store('bmg-theme', next);
    });
  });

  // Prices with or without VAT
  var taxButtons = $$('.tax-toggle [data-tax]');
  var setTax = function (mode) {
    root.setAttribute('data-tax', mode);
    taxButtons.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tax === mode ? 'true' : 'false'); });
  };
  taxButtons.forEach(function (b) {
    b.addEventListener('click', function () { setTax(b.dataset.tax); store('bmg-tax', b.dataset.tax); });
  });
  setTax(root.getAttribute('data-tax') || 'ttc');

  // Scroll reveal animations
  var revealed = $$('.reveal, .reveal-stagger');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealed.forEach(function (el) { io.observe(el); });
  } else {
    revealed.forEach(function (el) { el.classList.add('in'); });
  }

  // Cookie notice (stored in localStorage, not in a cookie)
  var notice = $('#cookie-notice');
  if (notice) {
    try { if (!localStorage.getItem('bmg-cookie-notice')) notice.hidden = false; } catch (e) { notice.hidden = false; }
    $('#cookie-ok').addEventListener('click', function () {
      try { localStorage.setItem('bmg-cookie-notice', '1'); } catch (e) { /* ignore */ }
      notice.hidden = true;
    });
  }

  // Auto refresh (order waiting for payment confirmation)
  var refresh = $('meta[name="auto-refresh"]');
  if (refresh) setTimeout(function () { location.reload(); }, Number(refresh.content) * 1000);

  // Invoice print
  var printBtn = $('#print-btn');
  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });

  // ---------- Configurator ----------
  var form = $('#config-form');
  if (form) {
    var statusBox = $('#quote-status');
    var resultBox = $('#quote-result');
    var btn = $('#quote-btn');
    var pollTimer = null;
    var countdown = null;

    var collect = function () {
      var vars = {};
      $$('[name]', form).forEach(function (el) {
        var field = el.closest('.field');
        if (field && field.hidden) return;
        if (el.type === 'checkbox') vars[el.name] = el.checked ? el.value : '0';
        else vars[el.name] = el.value;
      });
      var q = $('[data-quantity]', form);
      return { slug: form.dataset.slug, variables: vars, quantity: q ? q.value : undefined };
    };

    var showStatus = function (html) { statusBox.innerHTML = html; statusBox.hidden = false; };
    var clearMsgs = function () { $$('.field-msg', form).forEach(function (m) { m.hidden = true; m.textContent = ''; m.className = 'field-msg'; }); };
    var fieldMsg = function (id, text, cls) {
      var f = form.querySelector('[data-var="' + id + '"] .field-msg');
      if (!f) return false;
      f.textContent = text; f.hidden = false; if (cls) f.classList.add(cls);
      return true;
    };

    var applyResult = function (r) {
      // Hide options that do not apply to this configuration, refresh available values.
      Object.keys(r.shown_variables || {}).forEach(function (id) {
        var f = form.querySelector('[data-var="' + id + '"]');
        if (f) f.hidden = r.shown_variables[id] === false;
      });
      Object.keys(r.variable_values || {}).forEach(function (id) {
        var sel = form.querySelector('select[name="' + id + '"]');
        if (!sel) return;
        var current = sel.value;
        var values = r.variable_values[id];
        sel.innerHTML = '';
        Object.keys(values).forEach(function (k) {
          var o = document.createElement('option');
          o.value = k; o.textContent = values[k];
          if (k === current) o.selected = true;
          sel.appendChild(o);
        });
      });
      Object.keys(r.alerts || {}).forEach(function (id) { fieldMsg(id, r.alerts[id]); });
      Object.keys(r.infos || {}).forEach(function (id) { fieldMsg(id, r.infos[id], 'info'); });
    };

    var done = function (q) {
      clearInterval(countdown);
      btn.disabled = false;
      btn.textContent = 'Recalculer mon prix';
      if (q.status === 'error') { showStatus('<div class="alert alert-error">Le calcul du prix a échoué. Merci de réessayer.</div>'); return; }
      var r = q.result;
      applyResult(r);
      if (!r.ok) {
        showStatus('<div class="alert alert-error"></div>');
        $('.alert', statusBox).textContent = (r.error || 'Configuration impossible.').replace(/^Erreur lors de la [^:]+: /, '') + ' Modifiez vos options ou contactez-nous pour un devis.';
        return;
      }
      statusBox.hidden = true;
      var put = function (id, v) { var el = $(id); if (el) el.textContent = euro.format(v); };
      put('#q-ht', r.retail_ht); put('#q-ht2', r.retail_ht);
      put('#q-ttc', r.retail_ttc); put('#q-ttc2', r.retail_ttc); put('#q-vat', r.retail_vat);
      $('#q-fab').textContent = r.delai_fab + ' jour' + (r.delai_fab > 1 ? 's' : '') + ' ouvré' + (r.delai_fab > 1 ? 's' : '') + (r.delai ? ' (' + r.delai + ')' : '');
      $('#q-liv').textContent = r.delai_liv + ' jour' + (r.delai_liv > 1 ? 's' : '') + ' ouvré' + (r.delai_liv > 1 ? 's' : '');
      $('#q-details').textContent = r.details;
      var files = $('#q-files');
      files.innerHTML = '';
      if (r.files && r.files.length) {
        var h = document.createElement('p'); h.className = 'file-spec';
        h.textContent = 'Fichiers à fournir : ' + r.files.map(function (f) { return f.type + ' (' + f.width + ' x ' + f.height + ' cm, ' + String(f.ext).toUpperCase() + ')'; }).join(' ; ') + '. Le gabarit sera disponible dans votre panier.';
        files.appendChild(h);
      }
      $('#q-id').value = q.id;
      resultBox.hidden = false;
      resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    var poll = function (id) {
      fetch('/api/quotes/' + id, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (q) {
          if (q.status === 'done' || q.status === 'error') return done(q);
          pollTimer = setTimeout(function () { poll(id); }, 1500);
        })
        .catch(function () { pollTimer = setTimeout(function () { poll(id); }, 3000); });
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearTimeout(pollTimer); clearInterval(countdown); clearMsgs();
      resultBox.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Calcul en cours…';
      fetch('/api/quotes', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrfMeta ? csrfMeta.content : '' },
        body: JSON.stringify(collect())
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j.error || 'Erreur');
          var wait = Math.max(1, res.j.wait || 1);
          var render = function () {
            showStatus('<div class="spinner"></div><strong>Nous calculons votre prix…</strong><br><span class="small muted">' +
              (wait > 3 ? 'Temps d\'attente estimé : ' + wait + ' s. Merci de patienter, ne quittez pas la page.' : 'Quelques secondes…') + '</span>');
          };
          render();
          countdown = setInterval(function () { if (wait > 1) { wait--; render(); } }, 1000);
          poll(res.j.id);
        })
        .catch(function (err) {
          btn.disabled = false; btn.textContent = 'Calculer mon prix';
          showStatus('<div class="alert alert-error"></div>');
          $('.alert', statusBox).textContent = err.message;
        });
    });

    // Any change invalidates the displayed price.
    form.addEventListener('change', function () {
      if (!resultBox.hidden) { resultBox.hidden = true; btn.textContent = 'Recalculer mon prix'; }
    });
  }

  // ---------- File upload with progress ----------
  $$('.upload-form').forEach(function (f) {
    var input = $('.file-input', f);
    var bar = $('progress', f);
    var msg = $('.upload-msg', f);
    input.addEventListener('change', function () {
      if (!input.files.length) return;
      var data = new FormData();
      data.append('file', input.files[0]);
      var xhr = new XMLHttpRequest();
      xhr.open('POST', f.action);
      xhr.setRequestHeader('Accept', 'application/json');
      bar.hidden = false; bar.value = 0; msg.textContent = 'Envoi…'; msg.className = 'upload-msg small';
      xhr.upload.onprogress = function (e) { if (e.lengthComputable) bar.value = Math.round(e.loaded / e.total * 100); };
      xhr.onload = function () {
        var res = {};
        try { res = JSON.parse(xhr.responseText); } catch (e) { /* ignore */ }
        if (xhr.status === 200) { msg.textContent = 'Fichier reçu ✔'; location.reload(); }
        else { bar.hidden = true; msg.textContent = res.error || 'Échec de l\'envoi.'; msg.className = 'upload-msg small error'; input.value = ''; }
      };
      xhr.onerror = function () { bar.hidden = true; msg.textContent = 'Erreur réseau, merci de réessayer.'; msg.className = 'upload-msg small error'; };
      xhr.send(data);
    });
  });

  // ---------- Checkout toggles ----------
  var ship = $('.shipping-fields');
  if (ship) {
    var updateShip = function () {
      var other = $('input[name="shipping_same"][value="0"]').checked;
      ship.classList.toggle('open', other);
    };
    $$('input[name="shipping_same"]').forEach(function (r) { r.addEventListener('change', updateShip); });
    updateShip();
  }
  var pro = $('.pro-only');
  if (pro) {
    var updatePro = function () { pro.classList.toggle('open', $('input[name="type"][value="pro"]').checked); };
    $$('input[name="type"]').forEach(function (r) { r.addEventListener('change', updatePro); });
    updatePro();
  }
})();
