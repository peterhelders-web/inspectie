/* Dagverslag voor chauffeurs (versie 188). Geen persoonlijke gegevens in de link: alleen een willekeurige sleutel (#g=<guid>). Wie, welke dag, bus en dienst zoekt Busplanning zelf op.
   Versturen = een mail naar de planner (mailto), zodat er geen server nodig is en het op Android en iPhone werkt. De pure functies onderaan worden ook getest met node. */
(function (root) {
  'use strict';
  var SCHEMA = 'dagverslag-dv-1';
  var GUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

  function parseHash(h) {                       // '#g=<guid>' -> guid of null
    var m = /[#&?]g=([^&]+)/.exec(h || '');
    return m && GUID.test(decodeURIComponent(m[1])) ? decodeURIComponent(m[1]).toLowerCase() : null;
  }
  function parseDag(h) {                        // versie 199: '#g=..&d=2027-01-04' -> '2027-01-04' of null (oudere links hebben geen datum: dan beslist alleen Busplanning)
    var m = /[#&?]d=(\d{4}-\d{2}-\d{2})/.exec(h || ''); return m ? m[1] : null;
  }
  function dagTot(dag, n) { return datum(new Date(parseInt(dag.slice(0, 4), 10), parseInt(dag.slice(5, 7), 10) - 1, parseInt(dag.slice(8, 10), 10) + n)); }
  function dagStatus(dag, nu, n) {               // versie 200: 'vroeg' (voor de dag), 'ok' (de dag zelf tot en met n dagen erna, standaard 5), 'laat'; zonder datum in de link altijd 'ok'
    if (!dag) return 'ok';
    var v = datum(nu || new Date());
    if (v < dag) return 'vroeg';
    return v > dagTot(dag, n == null ? 5 : n) ? 'laat' : 'ok';
  }
  function dagOk(dag, nu, n) { return dagStatus(dag, nu, n) === 'ok'; }
  function parseRitten(h) {                     // versie 190: '#g=..&r=<loop>:<lijn>.<rit>.<min>_..~<loop>:..' -> [{loop, ritten:[{lijn, rit, min}]}]; [] als er niets (geldigs) staat
    var m = /[#&?]r=([^&]*)/.exec(h || ''), uit = [];
    if (!m) return uit;
    var tekst; try { tekst = decodeURIComponent(m[1]); } catch (e) { return uit; }
    tekst.split('~').forEach(function (deel) {
      var i = deel.indexOf(':'); if (i < 0) return;
      var ritten = [];
      deel.slice(i + 1).split('_').forEach(function (e) {
        var p = e.split('.');
        if (p.length === 3 && /^\d{1,5}$/.test(p[0]) && /^\d{1,4}$/.test(p[1])) ritten.push({ lijn: p[0], rit: p[1], min: /^\d{1,4}$/.test(p[2]) ? parseInt(p[2], 10) : null });
      });
      if (ritten.length) uit.push({ loop: deel.slice(0, i).replace(/[^0-9A-Za-z-]/g, ''), ritten: ritten });
    });
    return uit;
  }
  function parsePlaatsen(j) {                   // versie 193: plaatsen.json = { '4160': { g: [gemeenten], h: ['Gemeente - halte', ...] } }; rommel wordt genegeerd
    var uit = {};
    if (!j || typeof j !== 'object' || Array.isArray(j)) return uit;
    Object.keys(j).forEach(function (l) {
      var x = j[l]; if (!/^\d{3,5}$/.test(l) || !x || typeof x !== 'object') return;
      var f = function (a) { return Array.isArray(a) ? a.filter(function (s) { return typeof s === 'string' && s.trim(); }).slice(0, 200) : []; };
      var g = f(x.g), h = f(x.h); if (g.length || h.length) uit[l] = { g: g, h: h };
    });
    return uit;
  }
  function plaatsGroepen(pl, lijn, huidig) {    // [{label, items}] voor de keuzelijst Plaats: eerst wat op deze lijn ligt, daarna de vaste lijst; een al gekozen/getypte waarde blijft altijd zichtbaar
    var l = String(lijn || '').replace(/\D/g, ''), x = pl && pl[l], uit = [], gezien = {};
    function neem(lijst) { return lijst.filter(function (s) { if (gezien[s]) return false; gezien[s] = true; return true; }); }
    if (x) { var g = neem(x.g), h = neem(x.h); if (g.length) uit.push({ label: 'Gemeenten op lijn ' + l, items: g }); if (h.length) uit.push({ label: 'Haltes op lijn ' + l, items: h }); }
    var rest = neem((root.CONFIG && root.CONFIG.plaatsen) || []);
    if (rest.length) uit.push({ label: x ? 'Overige plaatsen' : 'Plaatsen', items: rest });
    if (huidig && !gezien[huidig]) uit.unshift({ label: 'Gekozen', items: [huidig] });
    return uit;
  }
  function platteRitten(groepen) {              // alle ritten achter elkaar, in de volgorde van de lopen
    var uit = []; (groepen || []).forEach(function (g) { g.ritten.forEach(function (r) { uit.push({ loop: g.loop, lijn: r.lijn, rit: r.rit, min: r.min }); }); }); return uit;
  }
  function ritTekst(r) {                        // '4160 - rit 12 (06:12)'
    return r.lijn + ' - rit ' + r.rit + (r.min == null ? '' : ' (' + pad(Math.floor(r.min / 60) % 24) + ':' + pad(r.min % 60) + ')');
  }
  function sorteerOpRitten(rijen, vlak) {       // rijen in de volgorde van de ritten van de dienst; zelf getypte (onbekende) ritten achteraan, in hun eigen volgorde
    var idx = {}; (vlak || []).forEach(function (r, i) { if (!(r.lijn + '|' + r.rit in idx)) idx[r.lijn + '|' + r.rit] = i; });
    return rijen.map(function (r, i) { var k = String(r.lijn || '').trim() + '|' + String(r.rit || '').trim(); return { r: r, a: k in idx ? idx[k] : 100000, i: i }; })
      .sort(function (x, y) { return x.a - y.a || x.i - y.i; }).map(function (x) { return x.r; });
  }
  function b64url(str) {                        // UTF-8 -> base64url
    var bytes = typeof Buffer !== 'undefined' ? Buffer.from(str, 'utf8').toString('base64') : btoa(unescape(encodeURIComponent(str)));
    return bytes.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    return typeof Buffer !== 'undefined' ? Buffer.from(s, 'base64').toString('utf8') : decodeURIComponent(escape(atob(s)));
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function datum(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function tijdstip(d) { return datum(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function nl(d) { return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); }

  function leegState() {
    return { retibo: [], radio: '', defect_opm: '', vertraging_ja: false, vertraging: [], einde_dienst: '', overbezetting: [], afgeschaft: [], aansluitingen: [], panne: '', vervangbus: '', opmerking: '' };
  }
  function schoon(rijen, velden) {              // lege rijen weg, tekst getrimd
    return (rijen || []).map(function (r) { var o = {}, leeg = true; velden.forEach(function (v) { o[v] = String(r[v] == null ? '' : r[v]).trim(); if (o[v]) leeg = false; }); return leeg ? null : o; }).filter(Boolean);
  }
  var KOLOM = {
    vertraging: ['lijn', 'rit', 'min_v', 'min_a', 'plaats', 'reden'], overbezetting: ['lijn', 'rit', 'in_ab', 'laten_staan', 'plaats', 'reden'],
    afgeschaft: ['lijn', 'rit', 'van', 'tot', 'plaats', 'reden'], aansluitingen: ['lijn', 'rit', 'om', 'met_lijn', 'plaats', 'reden']
  };
  function isOk(s) {                            // niets ingevuld = alles OK
    var p = bouwInhoud(s);
    return !p.retibo.length && !p.radio && !p.defect_opm && !p.vertraging.length && !p.einde_dienst && !p.overbezetting.length && !p.afgeschaft.length && !p.aansluitingen.length && !p.panne && !p.opmerking;
  }
  function bouwInhoud(s) {
    return {
      retibo: Array.isArray(s.retibo) ? s.retibo.slice() : (s.retibo ? [s.retibo] : []), radio: s.radio || '', defect_opm: String(s.defect_opm || '').trim(),
      vertraging: s.vertraging_ja === false ? [] : schoon(s.vertraging, KOLOM.vertraging), einde_dienst: s.vertraging_ja === false ? '' : String(s.einde_dienst || '').trim(),
      overbezetting: schoon(s.overbezetting, KOLOM.overbezetting), afgeschaft: schoon(s.afgeschaft, KOLOM.afgeschaft), aansluitingen: schoon(s.aansluitingen, KOLOM.aansluitingen),
      panne: String(s.panne || '').trim(), vervangbus: String(s.vervangbus || '').trim(), opmerking: String(s.opmerking || '').trim()
    };
  }
  function bouwPayload(guid, type, s, nu) {     // type: 'ok' | 'rapport' | 'intrekking'
    var p = { v: 1, schema: SCHEMA, g: guid, t: type, verzonden: tijdstip(nu || new Date()) };
    if (type === 'rapport') { var i = bouwInhoud(s); for (var k in i) p[k] = i[k]; }
    return p;
  }
  function regels(rijen, velden, namen) {
    return rijen.map(function (r) { return '  - ' + velden.map(function (v, i) { return r[v] ? namen[i] + ' ' + r[v] : ''; }).filter(Boolean).join(', '); });
  }
  function samenvatting(p) {                    // leesbare tekst bovenaan de mail
    if (p.t === 'ok') return ['Dagverslag: alles OK, geen bijzonderheden.'];
    if (p.t === 'intrekking') return ['Dagverslag: eerdere melding INGETROKKEN door de chauffeur.'];
    var t = ['Dagverslag met meldingen.'];
    if (p.retibo && p.retibo.length) t.push('ReTiBo: ' + (Array.isArray(p.retibo) ? p.retibo.join(', ') : p.retibo));
    if (p.radio) t.push('Radio: ' + p.radio);
    if (p.defect_opm) t.push('Opmerking defecten: ' + p.defect_opm);
    if (p.vertraging && p.vertraging.length) { t.push('Vertragingen:'); t = t.concat(regels(p.vertraging, KOLOM.vertraging, ['lijn', 'rit', 'min bij vertrek', 'min bij aankomst', 'plaats', 'reden'])); }
    if (p.einde_dienst) t.push('Vertraging bij einde dienst: ' + p.einde_dienst);
    if (p.overbezetting && p.overbezetting.length) { t.push('Overbezetting:'); t = t.concat(regels(p.overbezetting, KOLOM.overbezetting, ['lijn', 'rit', 'reizigers in AB', 'laten staan', 'plaats', 'reden'])); }
    if (p.afgeschaft && p.afgeschaft.length) { t.push('Afgeschafte rit:'); t = t.concat(regels(p.afgeschaft, KOLOM.afgeschaft, ['lijn', 'rit', 'van', 'tot', 'plaats', 'reden'])); }
    if (p.aansluitingen && p.aansluitingen.length) { t.push('Niet verzekerde aansluitingen:'); t = t.concat(regels(p.aansluitingen, KOLOM.aansluitingen, ['lijn', 'rit', 'om', 'met lijn', 'plaats', 'reden'])); }
    if (p.panne) t.push('Panne voertuig: ' + p.panne + (p.vervangbus ? ' (vervangbus ' + p.vervangbus + ')' : ''));
    if (p.opmerking) t.push('Opmerkingen: ' + p.opmerking);
    return t;
  }
  function maakMail(config, p) {                // geeft {aan, onderwerp, body, url}
    var woord = p.t === 'ok' ? 'OK' : (p.t === 'intrekking' ? 'intrekking' : 'melding');
    var onderwerp = 'Dagverslag ' + woord + ' ' + p.g;
    var body = samenvatting(p).join('\r\n') + '\r\n\r\n--- Niet wijzigen: dit bericht wordt automatisch verwerkt ---\r\nDV1:' + b64url(JSON.stringify(p)) + ':END\r\n';
    return { aan: config.mail, onderwerp: onderwerp, body: body, url: 'mailto:' + encodeURIComponent(config.mail || '') + '?subject=' + encodeURIComponent(onderwerp) + '&body=' + encodeURIComponent(body) };
  }
  function leesPayload(body) {                  // omgekeerd (zoals Busplanning het doet); null als er niets staat
    var m = /DV1:([\s\S]*?):END/.exec(body || ''); if (!m) return null;
    try { return JSON.parse(unb64url(m[1].replace(/\s+/g, ''))); } catch (e) { return null; }
  }
  function magOngedaan(verzondenIso, nu) {      // alleen op de dag zelf (de datum van het toestel)
    return !!verzondenIso && String(verzondenIso).slice(0, 10) === datum(nu || new Date());
  }

  var api = { parseHash: parseHash, b64url: b64url, unb64url: unb64url, leegState: leegState, isOk: isOk, bouwInhoud: bouwInhoud, bouwPayload: bouwPayload, samenvatting: samenvatting, maakMail: maakMail,
              leesPayload: leesPayload, magOngedaan: magOngedaan, parsePlaatsen: parsePlaatsen, plaatsGroepen: plaatsGroepen, parseRitten: parseRitten, parseDag: parseDag, dagOk: dagOk, dagStatus: dagStatus, dagTot: dagTot, platteRitten: platteRitten, ritTekst: ritTekst, sorteerOpRitten: sorteerOpRitten, datum: datum, tijdstip: tijdstip, nl: nl, KOLOM: KOLOM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DV = api;

  /* ------------------------------------------------------------------ scherm (alleen in de browser) */
  if (typeof document === 'undefined') return;
  var C = root.CONFIG || { mail: '', retibo: [], radio: [], redenen: [], plaatsen: [] };
  var guid = parseHash(location.hash);
  var DAG = parseDag(location.hash);                                                      // versie 199
  var DAGENNA = (C.dagen_na != null && !isNaN(parseInt(C.dagen_na, 10))) ? parseInt(C.dagen_na, 10) : 5;      // versie 200: zelfde venster als Busplanning (config.js)
  var PL = {};                                                                           // versie 193: plaatsen per lijn (plaatsen.json, gemaakt door Busplanning uit De Lijn Kern Open Data)
  try { if (typeof fetch === 'function') fetch('plaatsen.json').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { PL = parsePlaatsen(j); }).catch(function () {}); } catch (e) {}
  function vulPlaats(sel, lijn, huidig) {
    while (sel.firstChild) sel.removeChild(sel.firstChild);
    sel.appendChild(el('option', { value: '', tekst: '(kies)' }));
    plaatsGroepen(PL, lijn, huidig).forEach(function (g) {
      var og = el('optgroup', { label: g.label });
      g.items.forEach(function (s) { og.appendChild(el('option', { value: s, tekst: s })); });
      sel.appendChild(og);
    });
    sel.value = huidig || '';
  }
  var RITGROEPEN = parseRitten(location.hash), RITTEN = platteRitten(RITGROEPEN);      // versie 190: de ritten van jouw dienst (zitten in de link)
  var app = document.getElementById('app'), sub = document.getElementById('sub');
  var SLEUTEL = 'dagverslag:' + (guid || 'geen');
  function laad() { try { return JSON.parse(localStorage.getItem(SLEUTEL) || '{}'); } catch (e) { return {}; } }
  function bewaar(o) { try { localStorage.setItem(SLEUTEL, JSON.stringify(o)); } catch (e) {} }
  var st = laad(); if (!st.s) st.s = leegState();
  if (!Array.isArray(st.s.retibo)) st.s.retibo = st.s.retibo ? [st.s.retibo] : [];                       // versie 200: een bewaard concept met een enkele keuze
  function el(tag, att, kinderen) {
    var e = document.createElement(tag); att = att || {};
    Object.keys(att).forEach(function (k) { if (k === 'tekst') e.textContent = att[k]; else if (k === 'klik') e.addEventListener('click', att[k]); else if (k === 'input') e.addEventListener('input', att[k]); else if (k === 'change') e.addEventListener('change', att[k]); else e.setAttribute(k, att[k]); });
    (kinderen || []).forEach(function (c) { if (c) e.appendChild(c); }); return e;
  }
  function wis() { while (app.firstChild) app.removeChild(app.firstChild); }
  function toon(k) { wis(); (Array.isArray(k) ? k : [k]).forEach(function (c) { if (c) app.appendChild(c); }); window.scrollTo(0, 0); }
  function knop(tekst, klas, f) { return el('button', { class: 'knop ' + (klas || ''), tekst: tekst, klik: f, type: 'button' }); }
  function melding(tekst, soort) { return el('div', { class: 'melding ' + (soort || 'info'), tekst: tekst }); }
  function opties(lijst, leegTekst) { var o = [el('option', { value: '', tekst: leegTekst || '' })]; lijst.forEach(function (x) { o.push(el('option', { value: x, tekst: x })); }); return o; }

  function startScherm() {
    sub.textContent = nl(new Date());
    if (!guid) return toon([melding('Open deze pagina via de link in je agenda (de afspraak van je dienst). Zonder die link weet ik niet voor welke dienst het dagverslag is.', 'let')]);
    if (st.verstuurd && st.verstuurd.t !== 'intrekking') return klaarScherm();
    var ds_ = dagStatus(DAG, new Date(), DAGENNA);                                       // versie 200
    if (ds_ !== 'ok') {
      var dd_ = DAG.slice(8, 10) + '/' + DAG.slice(5, 7) + '/' + DAG.slice(0, 4), tot_ = dagTot(DAG, DAGENNA);
      return toon([melding(ds_ === 'vroeg' ? 'Dit dagverslag is voor ' + dd_ + '. Je kan het pas vanaf die dag invullen.' : 'Dit dagverslag was voor ' + dd_ + '. Indienen kon tot en met ' + tot_.slice(8, 10) + '/' + tot_.slice(5, 7) + '/' + tot_.slice(0, 4) + '; het is nu te laat. Verwittig de planner.', 'let')]);
    }
    toon([
      el('div', { class: 'kaart' }, [el('h2', { tekst: DAG && DAG !== datum(new Date()) ? 'Dagverslag van ' + DAG.slice(8, 10) + '/' + DAG.slice(5, 7) : 'Dagverslag van vandaag' }), el('p', { class: 'grijs', tekst: 'Reed je zonder problemen of vertraging? Druk dan op de groene knop.' })]),
      knop('ALLES OK', 'ok', function () { verstuur('ok'); }),
      knop('Ik heb iets te melden', 'licht', formScherm)
    ]);
  }
  function keuzeBlok(titel, lijst, waarde, zet) {
    var naam = 'k' + Math.random().toString(36).slice(2), rijen = [];
    [''].concat(lijst).forEach(function (x) {
      var i = el('input', { type: 'radio', name: naam, change: function () { zet(x); } }); if ((waarde || '') === x) i.checked = true;
      rijen.push(el('label', {}, [i, document.createTextNode(x || 'Geen probleem')]));
    });
    return el('div', { class: 'kaart keuze' }, [el('h2', { tekst: titel })].concat(rijen));
  }
  function vinkBlok(titel, lijst, waarden, zet) {   // versie 200: vinkjes, meerdere tegelijk; niets aangevinkt = geen probleem
    var gekozen = (waarden || []).slice(), rijen = [];
    lijst.forEach(function (x) {
      var i = el('input', { type: 'checkbox', change: function () {
        gekozen = gekozen.filter(function (g) { return g !== x; });
        if (i.checked) gekozen.push(x);
        zet(lijst.filter(function (l) { return gekozen.indexOf(l) >= 0; }));
      } });
      if (gekozen.indexOf(x) >= 0) i.checked = true;
      rijen.push(el('label', {}, [i, document.createTextNode(x)]));
    });
    return el('div', { class: 'kaart keuze' }, [el('h2', { tekst: titel }), el('p', { class: 'grijs', tekst: 'Niets aangevinkt = geen probleem. Vink alles aan wat van toepassing is.' })].concat(rijen));
  }
  function rijenBlok(titel, sleutel, velden, kopjes, soorten) {
    var s = st.s, doos = el('div', { class: 'kaart' }, [el('h2', { tekst: titel })]), lijst = el('div');
    function teken() {
      while (lijst.firstChild) lijst.removeChild(lijst.firstChild);
      s[sleutel].forEach(function (r, i) {
        var rij = el('div', { class: 'rij' }), twee = el('div', { class: 'twee' }), plaatsSel = null;
        velden.forEach(function (v, j) {
          var inv;
          if (soorten[j] === 'plaats') { inv = el('select', { change: function () { r[v] = inv.value; bewaar(st); } }); plaatsSel = inv; vulPlaats(inv, r.lijn, r[v]); }
          else if (soorten[j] === 'reden') { inv = el('select', { change: function () { r[v] = inv.value; bewaar(st); } }, opties(C.redenen, '(kies)')); }
          else { inv = el('input', { type: 'text', inputmode: soorten[j] === 'getal' ? 'numeric' : 'text', input: function () { r[v] = inv.value; bewaar(st); if (v === 'lijn' && plaatsSel) vulPlaats(plaatsSel, inv.value, r.plaats); } }); }
          if (soorten[j] !== 'plaats') inv.value = r[v] || '';
          var veld = el('div', {}, [el('label', { tekst: kopjes[j] }), inv]);
          if (soorten[j] === 'plaats' || soorten[j] === 'reden') rij.appendChild(veld); else twee.appendChild(veld);
        });
        rij.insertBefore(twee, rij.firstChild);
        rij.appendChild(knop('Rij verwijderen', 'klein licht', function () { s[sleutel].splice(i, 1); bewaar(st); teken(); }));
        lijst.appendChild(rij);
      });
    }
    teken(); doos.appendChild(lijst);
    if (RITTEN.length) {                        // versie 190: kies een rit uit je dienst (in de volgorde van de lopen) in plaats van lijn en rit te typen
      var kies = el('select', { change: function () {
        if (kies.value === '') return;
        var x = RITTEN[parseInt(kies.value, 10)];
        if (x && !s[sleutel].some(function (r) { return String(r.lijn).trim() === x.lijn && String(r.rit).trim() === x.rit; })) {
          var r = {}; velden.forEach(function (v) { r[v] = ''; }); r.lijn = x.lijn; r.rit = x.rit;
          s[sleutel].push(r); s[sleutel] = sorteerOpRitten(s[sleutel], RITTEN); bewaar(st); teken();
        }
        kies.value = '';
      } }, [el('option', { value: '', tekst: '+ Rit uit mijn dienst kiezen' })]);
      var n = 0;
      RITGROEPEN.forEach(function (g) {
        var og = el('optgroup', { label: g.loop ? 'Loop ' + g.loop : 'Ritten' });
        g.ritten.forEach(function (r) { og.appendChild(el('option', { value: String(n), tekst: ritTekst(r) })); n++; });
        kies.appendChild(og);
      });
      doos.appendChild(el('div', {}, [kies]));
    }
    doos.appendChild(knop('+ Rij toevoegen', 'klein licht', function () { var r = {}; velden.forEach(function (v) { r[v] = ''; }); s[sleutel].push(r); bewaar(st); teken(); }));
    return doos;
  }
  function tekstVeld(titel, sleutel, groot) {
    var inv = groot ? el('textarea', { rows: '4', input: function () { st.s[sleutel] = inv.value; bewaar(st); } }) : el('input', { type: 'text', input: function () { st.s[sleutel] = inv.value; bewaar(st); } });
    inv.value = st.s[sleutel] || ''; return el('div', {}, [el('label', { tekst: titel }), inv]);
  }
  function formScherm() {
    var s = st.s; sub.textContent = nl(new Date()) + ' - melding';
    var jn = el('select', { change: function () { s.vertraging_ja = jn.value === 'ja'; bewaar(st); formScherm(); } }, [el('option', { value: 'nee', tekst: 'Nee, geen vertraging' }), el('option', { value: 'ja', tekst: 'Ja, er was vertraging' })]);
    jn.value = s.vertraging_ja ? 'ja' : 'nee';
    var delen = [
      vinkBlok('ReTiBo', C.retibo, s.retibo, function (lijst) { s.retibo = lijst; bewaar(st); }),
      keuzeBlok('Radio', C.radio, s.radio, function (x) { s.radio = x; bewaar(st); }),
      el('div', { class: 'kaart' }, [tekstVeld('Opmerking over de apparatuur', 'defect_opm', false)]),
      el('div', { class: 'kaart' }, [el('h2', { tekst: 'Vertragingen' }), jn])
    ];
    if (s.vertraging_ja) {
      delen.push(rijenBlok('Welke ritten?', 'vertraging', KOLOM.vertraging, ['Lijnnr.', 'Ritnr', 'Min. bij vertrek', 'Min. bij aankomst', 'Plaats waar de vertraging begon', 'Reden'], ['getal', 'getal', 'getal', 'getal', 'plaats', 'reden']));
      delen.push(el('div', { class: 'kaart' }, [tekstVeld('Vertraging bij einde dienst (minuten)', 'einde_dienst', false)]));
    }
    delen.push(rijenBlok('Overbezetting', 'overbezetting', KOLOM.overbezetting, ['Lijnnr.', 'Ritnr', 'Reizigers in AB', 'Reizigers laten staan', 'Vanaf (plaats)', 'Reden'], ['getal', 'getal', 'getal', 'getal', 'plaats', 'reden']));
    delen.push(rijenBlok('Afgeschafte rit', 'afgeschaft', KOLOM.afgeschaft, ['Lijnnr.', 'Ritnr', 'Van', 'Tot', 'Vanaf (plaats)', 'Reden'], ['getal', 'getal', 'tekst', 'tekst', 'plaats', 'reden']));
    delen.push(rijenBlok('Niet verzekerde aansluitingen', 'aansluitingen', KOLOM.aansluitingen, ['Lijnnr.', 'Ritnr', 'Om', 'Met lijn', 'Plaats', 'Reden'], ['getal', 'getal', 'tekst', 'getal', 'plaats', 'reden']));
    delen.push(el('div', { class: 'kaart' }, [el('h2', { tekst: 'Panne voertuig' }), tekstVeld('Wat is er gebeurd?', 'panne', true), tekstVeld('Vervangbus (kenteken, als je een andere bus kreeg)', 'vervangbus', false)]));
    delen.push(el('div', { class: 'kaart' }, [tekstVeld('Diverse opmerkingen', 'opmerking', true)]));
    delen.push(knop('Verstuur dagverslag', '', function () {
      verstuur(isOk(s) ? 'ok' : 'rapport');
    }));
    delen.push(knop('Terug', 'licht', startScherm));
    toon(delen);
  }
  function verstuur(type) {
    if (!dagOk(DAG, new Date(), DAGENNA)) return startScherm();                       // versie 200
    var p = bouwPayload(guid, type, st.s, new Date()), m = maakMail(C, p);
    if (!C.mail) return toon([melding('Er is nog geen mailadres ingesteld in deze pagina. Verwittig de planner.', 'let')]);
    st.wacht = { t: type, p: p }; bewaar(st);
    toon([
      melding(type === 'ok' ? 'Je mailprogramma opent nu. Druk daar op VERSTUUR.' : (type === 'intrekking' ? 'Je mailprogramma opent nu. Druk daar op VERSTUUR om de melding in te trekken.' : 'Je mailprogramma opent nu met je dagverslag. Druk daar op VERSTUUR.'), 'info'),
      el('a', { class: 'knop', href: m.url, tekst: 'Mail openen', style: 'text-decoration:none;text-align:center' }),
      knop('Ja, ik heb het verstuurd', 'ok', function () { st.verstuurd = { t: type, tijd: p.verzonden }; if (type === 'intrekking') { st.verstuurd = null; st.s = leegState(); } delete st.wacht; bewaar(st); startScherm(); }),
      knop('Nee, terug', 'licht', function () { delete st.wacht; bewaar(st); startScherm(); })
    ]);
    setTimeout(function () { location.href = m.url; }, 300);
  }
  function klaarScherm() {
    var v = st.verstuurd, kan = magOngedaan(v.tijd, new Date()), delen = [melding('Verstuurd op ' + v.tijd.slice(8, 10) + '/' + v.tijd.slice(5, 7) + ' om ' + v.tijd.slice(11, 16) + ' (' + (v.t === 'ok' ? 'alles OK' : 'met meldingen') + '). Dank je!', 'goed')];
    sub.textContent = nl(new Date());
    if (kan) delen.push(el('div', { class: 'kaart' }, [el('p', { class: 'grijs', tekst: 'Fout gedaan? Je kan dit alleen vandaag nog ongedaan maken (denk aan een gebroken dienst).' })]), knop('Ongedaan maken', 'rood', function () { if (confirm('Dagverslag intrekken?')) verstuur('intrekking'); }));
    else delen.push(melding('Ongedaan maken kan alleen op de dag zelf.', 'info'));
    toon(delen);
  }
  startScherm();
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
/* patch 199 toegepast (versie 199) */

/* patch 200 toegepast (versie 200) */
