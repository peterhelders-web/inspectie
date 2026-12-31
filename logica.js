/* Inspectie - logica zonder scherm (ook te testen in Node). Versie 178. */
(function (root) {
  'use strict';
  var STRAAL = 2.5;
  var PUNTEN = [
    { sleutel: 'ext_schoon', groep: 'Exterieur', label: 'Reinheid buitenkant', opties: [['ok', 'Schoon'], ['vuil', 'Vuil']], ok: 'ok' },
    { sleutel: 'ext_schade', groep: 'Exterieur', label: 'Nieuwe schade', opties: [['geen', 'Geen'], ['ja', 'Schade']], ok: 'geen' },
    { sleutel: 'voorruit', groep: 'Voorruit', label: 'Voorruit', opties: [['ok', 'Intact'], ['steenslag', 'Steenslag'], ['scheur', 'Scheur']], ok: 'ok' },
    { sleutel: 'int_borstel', groep: 'Interieur', label: 'Uitgeborsteld', opties: [['ok', 'Ja'], ['niet', 'Niet']], ok: 'ok' },
    { sleutel: 'int_afval', groep: 'Interieur', label: 'Afval achtergebleven', opties: [['geen', 'Geen'], ['ja', 'Afval']], ok: 'geen' },
    { sleutel: 'olie', groep: 'Mechanisch', label: 'Olie', opties: [['ok', 'OK'], ['laag', 'Laag']], ok: 'ok', alleenDiesel: true },
    { sleutel: 'koelwater', groep: 'Mechanisch', label: 'Koelwater', opties: [['ok', 'OK'], ['laag', 'Laag']], ok: 'ok' },
    { sleutel: 'lekkage', groep: 'Mechanisch', label: 'Lekkage', opties: [['geen', 'Geen'], ['ja', 'Lek']], ok: 'geen', alleenDiesel: true },
    { sleutel: 'band_vl', groep: 'Techniek', label: 'Band voor links', opties: [['ok', 'OK'], ['laag', 'Zacht'], ['beschadigd', 'Beschadigd']], ok: 'ok' },
    { sleutel: 'band_vr', groep: 'Techniek', label: 'Band voor rechts', opties: [['ok', 'OK'], ['laag', 'Zacht'], ['beschadigd', 'Beschadigd']], ok: 'ok' },
    { sleutel: 'band_ml', groep: 'Techniek', label: 'Band midden links (gelede bus)', opties: [['ok', 'OK'], ['laag', 'Zacht'], ['beschadigd', 'Beschadigd']], ok: 'ok', alleenGelede: true },
    { sleutel: 'band_mr', groep: 'Techniek', label: 'Band midden rechts (gelede bus)', opties: [['ok', 'OK'], ['laag', 'Zacht'], ['beschadigd', 'Beschadigd']], ok: 'ok', alleenGelede: true },
    { sleutel: 'band_al', groep: 'Techniek', label: 'Band achter links', opties: [['ok', 'OK'], ['laag', 'Zacht'], ['beschadigd', 'Beschadigd']], ok: 'ok' },
    { sleutel: 'band_ar', groep: 'Techniek', label: 'Band achter rechts', opties: [['ok', 'OK'], ['laag', 'Zacht'], ['beschadigd', 'Beschadigd']], ok: 'ok' },
    { sleutel: 'estoring', groep: 'Techniek', label: 'Elektronische storing', opties: [['geen', 'Geen'], ['ja', 'Storing']], ok: 'geen', alleenElek: true }
  ];
  var ZONES = [['links', 'Links (bestuurder)'], ['midden', 'Midden'], ['rechts', 'Rechts']];

  function puntenVoor(bus) {
    return PUNTEN.filter(function (p) { return !(p.alleenDiesel && bus && bus.elek) && !(p.alleenElek && !(bus && bus.elek)) && !(p.alleenGelede && !(bus && bus.gelede)); });
  }
  function nieuweBus(plaat) {
    return { plaat: plaat, punten: {}, schade: { omschrijving: '', kruisen: [] }, voorruit_zone: null, opmerking: '', lading: '', estoring_tekst: '', fotos: [], tijd: null, overgeslagen: false, techniek: [] };
  }
  function alleInOrde(b, bus) {
    puntenVoor(bus).forEach(function (p) { if (!b.punten[p.sleutel]) b.punten[p.sleutel] = p.ok; });
    b.overgeslagen = false;
  }
  function afwijkend(b, bus) {
    return puntenVoor(bus).some(function (p) { return b.punten[p.sleutel] && b.punten[p.sleutel] !== p.ok; }) || !!(b.opmerking && b.opmerking.trim()) || !!(b.techniek && b.techniek.length);          /* versie 213: voorvalsoorten */
  }
  /* niet | bezig | ok | afwijking | overgeslagen */
  function status(b, bus) {
    if (!b) return 'niet';
    if (b.overgeslagen) return 'overgeslagen';
    var ps = puntenVoor(bus), gezet = ps.filter(function (p) { return b.punten[p.sleutel]; }).length;
    if (gezet === 0 && !(b.opmerking && b.opmerking.trim()) && !(b.lading && String(b.lading).trim()) && !(b.techniek && b.techniek.length)) return 'niet';
    if (gezet < ps.length) return 'bezig';
    return afwijkend(b, bus) ? 'afwijking' : 'ok';
  }
  function voortgang(state, bussenInVolgorde, infoVan) {
    var klaar = 0, afw = 0, over = 0;
    bussenInVolgorde.forEach(function (pl) {
      var s = status(state.bussen[pl], infoVan(pl));
      if (s === 'ok') klaar++; else if (s === 'afwijking') { klaar++; afw++; } else if (s === 'overgeslagen') over++;
    });
    return { klaar: klaar, afwijking: afw, overgeslagen: over, totaal: bussenInVolgorde.length };
  }
  function ladingWaarde(b, info) {              /* versie 209: lading in % (0-100), alleen e-bussen; anders null */
    if (!info || !info.elek) return null;
    var n = parseInt(String(b.lading == null ? '' : b.lading).replace(/[^0-9]/g, ''), 10);
    return (n >= 0 && n <= 100) ? n : null;
  }
  function paneelOp(panelen, x, y) {
    for (var i = 0; i < panelen.length; i++) {
      var p = panelen[i];
      if (p.x0 <= x && x <= p.x1 && p.y0 <= y && y <= p.y1) return p;
    }
    return null;
  }
  function positie(panelen, k) {
    for (var i = 0; i < panelen.length; i++) {
      var p = panelen[i];
      if (p.code === k[0]) return [p.x0 + k[1] * (p.x1 - p.x0), p.y0 + k[2] * (p.y1 - p.y0)];
    }
    return null;
  }
  /* zelfde regels als schade_kaart.schakel_kruis in Busplanning */
  function schakelKruis(kruisen, panelen, x, y) {
    var nieuw = kruisen.slice(), beste = -1, dmin = null;
    nieuw.forEach(function (k, i) {
      var pos = positie(panelen, k);
      if (!pos) return;
      var d = Math.sqrt(Math.pow(pos[0] - x, 2) + Math.pow(pos[1] - y, 2));
      if (d <= STRAAL && (dmin === null || d < dmin)) { beste = i; dmin = d; }
    });
    if (beste >= 0) { nieuw.splice(beste, 1); return nieuw; }
    var p = paneelOp(panelen, x, y);
    if (!p) return nieuw;
    var fx = Math.min(1, Math.max(0, (x - p.x0) / (p.x1 - p.x0)));
    var fy = Math.min(1, Math.max(0, (y - p.y0) / (p.y1 - p.y0)));
    nieuw.push([p.code, Math.round(fx * 1000) / 1000, Math.round(fy * 1000) / 1000]);
    return nieuw;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function vandaagISO(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function tijdTekst(d) { d = d || new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function datumNL(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || ''); }
  function uuid() {
    try { if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID(); } catch (e) { /* oud toestel */ }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  }
  function nieuweInspectie(stelplaats, d) {
    return { id: uuid(), datum: vandaagISO(d), stelplaats: stelplaats, gestart: (d || new Date()).toISOString(), verzonden: false, bussen: {} };
  }
  /* Samenvoegen van de lokale volgorde met wat Busplanning nu kent: nieuwe bussen achteraan, verdwenen bussen weg, verborgen blijven verborgen. */
  function voegVolgordeSamen(lokaal, configVolgorde, bekend) {
    var vol = (lokaal && lokaal.volgorde ? lokaal.volgorde : []).filter(function (p) { return bekend.indexOf(p) >= 0; });
    var verb = (lokaal && lokaal.verborgen ? lokaal.verborgen : []).filter(function (p) { return bekend.indexOf(p) >= 0; });
    configVolgorde.forEach(function (p) { if (vol.indexOf(p) < 0 && verb.indexOf(p) < 0 && bekend.indexOf(p) >= 0) vol.push(p); });
    return { volgorde: vol, verborgen: verb };
  }
  /* Het verslag dat Busplanning inleest (schema inspectie-1). fotoData: {fotoId: 'data:image/jpeg;base64,...'} */
  function maakRapport(state, volgorde, infoVan, fotoData, opties) {
    opties = opties || {};
    var bussen = [], niet = [], fotos = {};
    volgorde.forEach(function (pl) {
      var b = state.bussen[pl], info = infoVan(pl), s = status(b, info);
      if (s === 'niet') { niet.push(pl); return; }
      var punten = {};
      puntenVoor(info).forEach(function (p) { if (b.punten[p.sleutel]) punten[p.sleutel] = b.punten[p.sleutel]; });
      var fl = (b.fotos || []).filter(function (f) { return fotoData && fotoData[f.id]; });
      fl.forEach(function (f) { fotos[f.id] = fotoData[f.id]; });
      bussen.push({
        plaat: pl, status: s, tijd: b.tijd || null, punten: punten,
        schade: { omschrijving: (b.schade && b.schade.omschrijving || '').trim(), kruisen: (b.schade && b.schade.kruisen) || [] },
        voorruit_zone: b.voorruit_zone || null, opmerking: (b.opmerking || '').trim(),
        lading: ladingWaarde(b, info), estoring_tekst: (punten.estoring === 'ja' ? String(b.estoring_tekst || '').trim() : ''),
        fotos: fl.map(function (f) { return { id: f.id, soort: f.soort }; })
      });
      var tl = techniekLijst(b, opties.techniek);            /* versie 213: aangevinkte voorvalsoorten uit Technisch, Elektrisch en Schade */
      if (tl.length) bussen[bussen.length - 1].techniek = tl;
    });
    return {
      schema: 'inspectie-1', id: state.id, datum: state.datum, gestart: state.gestart, klaar: (opties.nu || new Date()).toISOString(),
      inspecteur: opties.inspecteur || '', stelplaats: state.stelplaats, volgorde: volgorde.slice(), bussen: bussen, niet_gedaan: niet, fotos: fotos
    };
  }
  function techniekLijst(b, lijst) {            /* versie 213: [{code, naam, ernst}] van de aangevinkte soorten, in de volgorde van de lijst */
    var gekozen = (b && b.techniek) || [], uit = [];
    (lijst || []).forEach(function (x) { if (gekozen.indexOf(x.c) >= 0) uit.push({ code: x.c, naam: x.n, ernst: x.ernst || 'midden' }); });
    gekozen.forEach(function (c) { if (!uit.some(function (u) { return u.code === c; })) uit.push({ code: c, naam: c, ernst: 'midden' }); });
    return uit;
  }
  function techniekWissel(b, code) {
    b.techniek = b.techniek || [];
    var i = b.techniek.indexOf(code);
    if (i >= 0) b.techniek.splice(i, 1); else b.techniek.push(code);
    return i < 0;
  }
  function b64url(s) {                          // versie 204: UTF-8 -> base64url
    var b = (typeof Buffer !== 'undefined') ? Buffer.from(s, 'utf8').toString('base64') : btoa(unescape(encodeURIComponent(s)));
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function maakMail(config, r) {                // mailto zonder foto's: {aan, onderwerp, body, url}
    var kaal = JSON.parse(JSON.stringify(r)); kaal.fotos = {}; kaal.bussen.forEach(function (b) { b.fotos = []; });
    var afw = r.bussen.filter(function (b) { return b.status === 'afwijking'; }).length;
    var onderwerp = 'Inspectie ' + r.datum + ' ' + String(r.id || '').slice(0, 8);
    var body = 'Inspectie ' + datumNL(r.datum) + ', stelplaats ' + (r.stelplaats || '') + ': ' + r.bussen.length + ' bussen, ' + afw + ' met afwijking (zonder foto\'s).\r\n\r\n--- Niet wijzigen: dit bericht wordt automatisch verwerkt ---\r\nINS1:' + b64url(JSON.stringify(kaal)) + ':END\r\n';
    var aan = (config && config.mail) || '';
    return { aan: aan, onderwerp: onderwerp, body: body, url: 'mailto:' + encodeURIComponent(aan) + '?subject=' + encodeURIComponent(onderwerp) + '&body=' + encodeURIComponent(body) };
  }
  var API = { techniekLijst: techniekLijst, techniekWissel: techniekWissel, ladingWaarde: ladingWaarde, b64url: b64url, maakMail: maakMail, PUNTEN: PUNTEN, ZONES: ZONES, STRAAL: STRAAL, puntenVoor: puntenVoor, nieuweBus: nieuweBus, alleInOrde: alleInOrde, afwijkend: afwijkend, status: status, voortgang: voortgang,
    paneelOp: paneelOp, positie: positie, schakelKruis: schakelKruis, vandaagISO: vandaagISO, tijdTekst: tijdTekst, datumNL: datumNL, uuid: uuid, nieuweInspectie: nieuweInspectie,
    voegVolgordeSamen: voegVolgordeSamen, maakRapport: maakRapport };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.InspectieLogica = API;
})(typeof window !== 'undefined' ? window : globalThis);
// patch 204 toegepast (versie 204)
/* patch 209 toegepast (versie 209) */
/* patch 211 toegepast (versie 211) */
/* patch 213 toegepast (versie 213) */
