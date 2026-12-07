/* CleanWave KC funnel (/apply): 8-step quote form, sticky mobile CTA, scroll reveal.
 *
 * On submit the lead is saved to sessionStorage ('cw_pending_lead') and the visitor goes straight to the
 * booking page, which posts it once to the GHL inbound webhook below (WF1 - New Lead Intake).
 * Field names sent to GHL must not change: the WF1 "Create/Update Contact" step is mapped to them.
 */
var GHL_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/JgqazA9K8zxUtR2rZezR/webhook-trigger/d50bf8da-8275-4fed-9d60-32f199e4148f';
var BOOKING_PAGE = 'book.html';
var META_PIXEL_ID = '2167395890811356';

(function () {
  var form = document.getElementById('qf');
  if (!form) return;
  var TOTAL = 8;
  var STEP_NAMES = { 1: 'facility', 2: 'frequency', 3: 'square_footage', 4: 'current_cleaner', 5: 'start_timeline', 6: 'postal_code', 7: 'role', 8: 'contact' };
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
    if (current === '1' && answers.facility === 'Residential home') return go('res');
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
      history = [];
      go(1, true);
    });
  });

  // ZIP step
  function zipNext() {
    var zip = form.postal_code.value.trim();
    if (!/^\d{5}$/.test(zip)) { form.postal_code.focus(); return showErr('Enter your 5-digit ZIP code.'); }
    answers.postal_code = zip;
    next();
  }
  form.querySelectorAll('[data-zip-next]').forEach(function (b) { b.addEventListener('click', zipNext); });
  form.postal_code.addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 5); hideErr(); });
  stepEl('8').querySelectorAll('input').forEach(function (inp) { inp.addEventListener('input', hideErr); });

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
    if (current === '6') return zipNext();   // Enter pressed in the ZIP box
    if (current !== '8') return;
    var need = ['first_name', 'company_name', 'phone', 'email'].filter(function (n) { return !f[n].value.trim(); });
    if (need.length) { f[need[0]].focus(); return showErr('Please fill in all four fields so Justin can send your price.'); }
    if (f.phone.value.replace(/\D/g, '').length < 10) { f.phone.focus(); return showErr('Enter a 10-digit mobile number.'); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) { f.email.focus(); return showErr('Enter a valid email address.'); }

    var data = {
      first_name: f.first_name.value.trim(),
      last_name: '',
      company_name: f.company_name.value.trim(),
      email: f.email.value.trim(),
      phone: f.phone.value.trim(),
      role: answers.role || '',
      postal_code: f.postal_code.value.trim(),
      sms_consent: f.sms_consent.checked ? 'yes' : 'no',
      source: 'Walkthrough Funnel'
    };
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
