/* CleanWave KC funnel (/apply): 8-step quote form, sticky mobile CTA, scroll reveal.
 *
 * Two webhooks go to GoHighLevel:
 *  1. GHL_PARTIAL_WEBHOOK_URL ("WF0 - Funnel Partial Lead"): fires the moment step 1 (name, company, phone,
 *     email) is completed, whether or not the visitor finishes the form. lead_stage = "partial".
 *  2. GHL_WEBHOOK_URL ("WF1 - New Lead Intake"): the full form. On submit the lead is saved to sessionStorage
 *     ('cw_pending_lead') and the visitor goes straight to the booking page, which posts it once.
 *     lead_stage = "complete".
 * Field names sent to GHL must not change: the workflows' "Create/Update Contact" steps are mapped to them.
 */
var GHL_PARTIAL_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/JgqazA9K8zxUtR2rZezR/webhook-trigger/9120a2ed-97e5-4b4f-a3e8-ec400e287a1d';
var GHL_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/JgqazA9K8zxUtR2rZezR/webhook-trigger/d50bf8da-8275-4fed-9d60-32f199e4148f';
var BOOKING_PAGE = 'book.html';
var META_PIXEL_ID = '2167395890811356';

(function () {
  var form = document.getElementById('qf');
  if (!form) return;
  var TOTAL = 8;
  var STEP_NAMES = { 1: 'contact', 2: 'facility', 3: 'frequency', 4: 'square_footage', 5: 'current_cleaner', 6: 'start_timeline', 7: 'role', 8: 'postal_code' };
  var answers = {};
  var current = '1';
  var history = [];
  var autoTimer;
  var reported = {};

  function stepEl(id) { return form.querySelector('[data-step="' + id + '"]'); }
  function errEl() { return stepEl(current).querySelector('.err'); }
  function showErr(msg) { var e = errEl(); if (e) { e.textContent = msg; e.hidden = false; } }
  function hideErr() { var e = errEl(); if (e) e.hidden = true; }

  function setProgress() {
    var progress = document.getElementById('qf-progress');
    progress.hidden = current === 'res';
    if (current === 'res') return;
    var n = parseInt(current, 10);
    document.getElementById('qf-steplabel').textContent = 'Step ' + n + ' of ' + TOTAL;
    document.getElementById('qf-bar').style.width = (n / TOTAL * 100) + '%';
  }

  // Meta Pixel custom event per completed step, to see where people drop off (first completion only).
  function stepDone(n) {
    if (reported[n]) return;
    reported[n] = true;
    if (typeof window.fbq === 'function') window.fbq('trackCustom', 'FormStep', { step: n, step_name: STEP_NAMES[n] });
  }

  function go(id, isBack) {
    clearTimeout(autoTimer);
    hideErr();
    if (!isBack) history.push(current);
    stepEl(current).hidden = true;
    current = String(id);
    var el = stepEl(current);
    el.hidden = false;
    el.classList.remove('stepin'); void el.offsetWidth; el.classList.add('stepin');
    setProgress();
    var input = el.querySelector('input:not([type=checkbox])');
    if (input && window.matchMedia('(pointer: fine)').matches) setTimeout(function () { input.focus(); }, 300);
    // keep the top of the card in view when a step is taller/shorter than the last one
    var card = document.getElementById('quote');
    var top = card.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.5) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function next() {
    var n = parseInt(current, 10);
    stepDone(n);
    if (current === '2' && answers.facility === 'Residential home') return go('res');
    if (n < TOTAL) go(n + 1);
  }

  // Tap questions: tap = save + move on automatically
  form.querySelectorAll('[data-group]').forEach(function (group) {
    var key = group.getAttribute('data-group');
    group.querySelectorAll('button').forEach(function (btn) {
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', function () {
        group.querySelectorAll('button').forEach(function (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
        btn.classList.add('on');
        btn.setAttribute('aria-pressed', 'true');
        answers[key] = btn.getAttribute('data-v') || btn.textContent.trim();
        var at = current;
        clearTimeout(autoTimer);
        autoTimer = setTimeout(function () { if (current === at) next(); }, 280);
      });
    });
  });

  form.querySelectorAll('[data-back]').forEach(function (b) {
    b.addEventListener('click', function () { if (history.length) go(history.pop(), true); });
  });

  // Residential screen: start over
  form.querySelectorAll('[data-reset-res]').forEach(function (b) {
    b.addEventListener('click', function () {
      delete answers.facility;
      form.querySelectorAll('[data-group="facility"] button').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
      history = ['1'];
      go(2, true);
    });
  });

  // Step 1: contact details. Valid details are sent to GHL right away (webhook 1), then the questions start.
  var sentPartial = '';
  function contactValid() {
    var f = form;
    var need = ['first_name', 'company_name', 'phone', 'email'].filter(function (n) { return !f[n].value.trim(); });
    if (need.length) { f[need[0]].focus(); showErr('Please fill in all four fields so Justin can send your price.'); return false; }
    if (f.phone.value.replace(/\D/g, '').length < 10) { f.phone.focus(); showErr('Enter a 10-digit mobile number.'); return false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) { f.email.focus(); showErr('Enter a valid email address.'); return false; }
    return true;
  }
  function contactData() {
    var f = form;
    return {
      first_name: f.first_name.value.trim(),
      last_name: '',
      company_name: f.company_name.value.trim(),
      email: f.email.value.trim(),
      phone: f.phone.value.trim(),
      sms_consent: f.sms_consent.checked ? 'yes' : 'no',
      source: 'Walkthrough Funnel'
    };
  }
  function sendPartial() {
    if (!GHL_PARTIAL_WEBHOOK_URL) return;
    var data = contactData();
    var key = JSON.stringify(data);
    if (key === sentPartial) return;            // already sent these exact details
    sentPartial = key;
    data.lead_stage = 'partial';
    var attr = attribution();
    Object.keys(attr).forEach(function (k) { if (k !== 'v') data[k] = attr[k]; });
    data.ad_variant = attr.v || 'default';
    data.landing_page = window.location.pathname;
    try {
      fetch(GHL_PARTIAL_WEBHOOK_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(function () {});
    } catch (e) {}
  }
  function contactNext() {
    if (!contactValid()) return;
    sendPartial();
    next();
  }
  form.querySelectorAll('[data-contact-next]').forEach(function (b) { b.addEventListener('click', contactNext); });
  stepEl('1').querySelectorAll('input').forEach(function (inp) { inp.addEventListener('input', hideErr); });

  // Final step: ZIP
  form.postal_code.addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 5); hideErr(); });

  setProgress();

  // Ad attribution: this page's URL first, then anything the website stored earlier in the visit (same domain).
  function attribution() {
    var page = new URLSearchParams(window.location.search), stored = {};
    try { stored = JSON.parse(sessionStorage.getItem('cw_attr') || '{}') || {}; } catch (e) {}
    var out = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'v'].forEach(function (k) {
      var val = page.get(k) || stored[k];
      if (val) out[k] = String(val).slice(0, 200);
    });
    return out;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form;
    if (current === '1') return contactNext();   // Enter pressed on the contact step
    if (current !== '8') return;
    var zip = f.postal_code.value.trim();
    if (!/^\d{5}$/.test(zip)) { f.postal_code.focus(); return showErr('Enter your 5-digit ZIP code.'); }
    answers.postal_code = zip;

    var data = contactData();
    data.role = answers.role || '';
    data.postal_code = zip;
    data.lead_stage = 'complete';
    Object.keys(answers).forEach(function (k) { data[k] = answers[k]; });
    var attr = attribution();
    Object.keys(attr).forEach(function (k) { if (k !== 'v') data[k] = attr[k]; });
    data.ad_variant = attr.v || 'default';
    data.landing_page = window.location.pathname;

    // Contact details are passed to the booking widget so they're pre-filled.
    var q = new URLSearchParams({ first_name: data.first_name, email: data.email, phone: data.phone, company_name: data.company_name });
    var dest = BOOKING_PAGE + '?' + q.toString();

    // Meta Pixel: Lead fires the moment the button is clicked. The same event_id goes to GHL so a
    // server-side (Conversions API) Lead can be de-duplicated against this one later.
    var eventId = 'lead_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
    data.event_id = eventId;
    stepDone(8);
    if (typeof window.fbq === 'function') {
      // Advanced matching: the Pixel hashes these in the browser before sending them to Meta.
      var digits = data.phone.replace(/\D/g, '');
      if (digits.length === 10) digits = '1' + digits;
      window.fbq('init', META_PIXEL_ID, {
        em: data.email.toLowerCase(), ph: digits,
        fn: data.first_name.toLowerCase(),
        zp: data.postal_code, country: 'us'
      });
      window.fbq('track', 'Lead', {
        content_name: 'Walkthrough Funnel',
        content_category: data.facility || 'Commercial cleaning'
      }, { eventID: eventId });
    }

    // Hand the lead to the booking page (it posts it to GHL) and go there immediately.
    try { sessionStorage.setItem('cw_pending_lead', JSON.stringify({ url: GHL_WEBHOOK_URL, data: data })); }
    catch (err) {
      if (GHL_WEBHOOK_URL) fetch(GHL_WEBHOOK_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(function () {});
    }
    window.location.href = dest;
  });
})();

// Every "Get My Price" button scrolls to the form; the sticky phone bar hides while the form is on screen.
(function () {
  var card = document.getElementById('quote');
  var bar = document.getElementById('sticky');
  if (!card) return;
  document.querySelectorAll('[data-cta]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  if (!bar || !('IntersectionObserver' in window)) return;
  var links = bar.querySelectorAll('a');
  new IntersectionObserver(function (entries) {
    var visible = entries[0].isIntersecting;
    bar.classList.toggle('show', !visible);
    bar.setAttribute('aria-hidden', visible ? 'true' : 'false');
    links.forEach(function (l) { l.tabIndex = visible ? -1 : 0; });
  }, { threshold: 0.05 }).observe(card);
})();

// Fade sections in as they scroll into view
(function () {
  var els = document.querySelectorAll('.rv');
  if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('in'); }); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
  }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });
  els.forEach(function (el) { io.observe(el); });
})();

// 3D parallax: the decorations (building, bubbles, spray bottle) drift with the mouse.
// The form card itself stays still so clicks always land where people aim.
(function () {
  var wrap = document.getElementById('quote');
  if (!wrap || !window.matchMedia) return;
  if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var scene = wrap.querySelector('.scene');
  var art = wrap.querySelector('.cf-head-art');
  var raf;
  wrap.addEventListener('mousemove', function (e) {
    var r = wrap.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width - 0.5;
    var y = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      if (scene) scene.style.transform = 'translate3d(' + (x * -14).toFixed(1) + 'px,' + (y * -10).toFixed(1) + 'px,0)';
      if (art) art.style.transform = 'translate3d(' + (x * 10).toFixed(1) + 'px,' + (y * 6).toFixed(1) + 'px,0) rotateY(' + (x * 14).toFixed(1) + 'deg)';
    });
  });
  wrap.addEventListener('mouseleave', function () {
    cancelAnimationFrame(raf);
    if (scene) scene.style.transform = '';
    if (art) art.style.transform = '';
  });
})();

// 3D review carousel: rotating ring of Google reviews (desktop); swipeable row on phones
(function () {
  var ring = document.getElementById('ring');
  if (!ring) return;
  var cards = ring.querySelectorAll('.rcard');
  var n = cards.length, step = 360 / n, idx = 0, timer;
  var dotsWrap = document.getElementById('ring-dots');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var dots = [];
  for (var i = 0; i < n; i++) {
    (function (k) {
      var d = document.createElement('button');
      d.type = 'button'; d.className = 'ring-dot';
      d.setAttribute('aria-label', 'Show review ' + (k + 1) + ' of ' + n);
      d.addEventListener('click', function () { show(k); restart(); });
      dotsWrap.appendChild(d); dots.push(d);
    })(i);
  }
  var turns = 0; // keep rotating in one direction without unwinding
  function show(k) {
    var prev = idx;
    idx = (k + n) % n;
    var delta = idx - prev;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    turns += delta;
    ring.style.setProperty('--rot', (-turns * step) + 'deg');
    cards.forEach(function (c, j) { c.classList.toggle('is-front', j === idx); c.setAttribute('aria-hidden', j === idx ? 'false' : 'true'); });
    dots.forEach(function (d, j) { d.classList.toggle('on', j === idx); });
  }
  function restart() {
    clearInterval(timer);
    if (!reduce) timer = setInterval(function () { show(idx + 1); }, 4500);
  }
  document.getElementById('ring-prev').addEventListener('click', function () { show(idx - 1); restart(); });
  document.getElementById('ring-next').addEventListener('click', function () { show(idx + 1); restart(); });
  var stage = document.getElementById('ring-stage');
  stage.addEventListener('mouseenter', function () { clearInterval(timer); });
  stage.addEventListener('mouseleave', restart);
  // swipe on touch devices with the 3D ring
  var sx = null;
  stage.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 40 && window.innerWidth > 760) { show(idx + (dx < 0 ? 1 : -1)); restart(); }
  });
  show(0);
  if (window.innerWidth > 760) restart();
  else cards.forEach(function (c) { c.removeAttribute('aria-hidden'); });
})();

// Industries: glass cards flip in on scroll, tilt in 3D toward the cursor, light follows the mouse
(function () {
  var cards = document.querySelectorAll('.gcard');
  if (!cards.length) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) { cards.forEach(function (c) { c.classList.add('in'); c.style.opacity = 1; }); }
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.2 });
    cards.forEach(function (c) { io.observe(c); });
  }
  if (reduce || !window.matchMedia('(pointer: fine)').matches) return;
  cards.forEach(function (c) {
    var raf;
    c.addEventListener('mousemove', function (e) {
      var r = c.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        c.style.animation = 'none'; c.style.opacity = 1;
        c.style.transform = 'rotateY(' + ((x - 0.5) * 14).toFixed(2) + 'deg) rotateX(' + ((0.5 - y) * 12).toFixed(2) + 'deg) translateZ(10px)';
        c.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      });
    });
    c.addEventListener('mouseleave', function () { cancelAnimationFrame(raf); c.style.transform = 'none'; });
  });
})();
