/*!
 * courtpack letter_gen.js — renders a free formal demand letter (EN/ES) as a PDF.
 * Runs in BOTH node (tests) and browser (lead-magnet wizard). Zero deps beyond pdf-lib.
 *
 * Letter anatomy:
 *   - header block (creditor name + contact lines, letter date)
 *   - recipient block (debtor name + address)
 *   - titled subject line
 *   - demand paragraphs (intro, facts, itemization, deadline, consequences, payment)
 *   - itemized amount box (principal + late fees -> total demanded)
 *   - consequences paragraph (small claims court = the natural bridge to the $39 packet)
 *   - closing + signature block
 *
 * Honest positioning: prepared at the user's direction, "not legal advice" footer.
 * No invented fees - court costs are referenced, never quoted.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.CourtPackLetter = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LIMIT_SMALL_CLAIMS = 20000;   // TX justice court small claims ceiling
  var DEFAULT_GRACE_DAYS = 30;
  var MAX_GRACE_DAYS = 365;
  var ORIGINS = ["loan", "service", "goods_damage", "security_deposit"];
  var TONES = ["firm", "final"];

  var MONTHS_EN = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];
  var MONTHS_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  /* ------------------------------------------------------------------ text */

  var EN = {
    title: "FORMAL DEMAND FOR PAYMENT",
    subject: "Re: Unpaid balance of {total}",
    subjectOrigin: {
      loan: " - unpaid loan",
      service: " - unpaid services",
      goods_damage: " - damage to my property",
      security_deposit: " - unreturned security deposit"
    },
    intro: "This is a formal demand for payment. I, {creditor}, am writing to you to demand payment of {total} that you owe me for {originNoun}.",
    salutation: "Dear {debtor},",
    salutationEs: "Estimado/a {debtor}:",
    originNoun: {
      loan: "a loan I made to you",
      service: "services I provided to you",
      goods_damage: "damage you caused to my property",
      security_deposit: "a security deposit that I am holding for you"
    },
    originFact: {
      loan: "On {date}, I lent you money under an agreement that you would repay it. You have not repaid any part of it.",
      service: "On {date}, I provided services to you and you did not pay the agreed price. The work was completed but remains unpaid.",
      goods_damage: "On {date}, you damaged my personal property. I have not been reimbursed for the damage or for the cost of repair or replacement.",
      security_deposit: "On {date}, you paid me a security deposit. That deposit has not been returned to you."
    },
    itemizeIntro: "The amount you owe breaks down as follows:",
    rowPrincipal: "Amount owed (principal)",
    rowLateFee: "Late fees and other costs",
    rowTotal: "TOTAL DEMANDED",
    due: "Payment of {total} is due in full no later than {deadline}, which is {grace} days after the date of the breach described above.",
    dueNoGrace: "Payment of {total} is due in full no later than {deadline}.",
    consequencesFirm: "If payment is not received by {deadline}, I intend to file a claim against you in the Justice Court of Harris County, Texas, where small claims cases of up to $20,000 are heard. If a judgment is entered against you, you may be responsible for the amount awarded plus court costs. The court, not this letter, decides any dispute.",
    consequencesFinal: "This is my final demand. If payment is not received by {deadline}, I will file a claim against you in the Justice Court of Harris County, Texas, where small claims cases of up to $20,000 are heard. If a judgment is entered against you, you may be responsible for the amount awarded plus court costs, and I will ask the court for every cost it is permitted to award. The court, not this letter, decides any dispute.",
    pay: "Payment can be made to me at {contact}. If you believe this amount is wrong, contact me in writing before the deadline above and I will review the claim. If I do not hear from you, I will proceed as described above.",
    closingFirm: "I expect payment by the date stated above.",
    closingFinal: "I have given you every opportunity to resolve this without going to court.",
    sincerely: "Sincerely,",
    signatureLabel: "Signature",
    dateLabel: "Date",
    footer1: "Prepared with Courtpack | free demand letter generator. Not legal advice.",
    footer2: "Need the court petition filled for you? Courtpack court packet | $39 | nolas-shadow.github.io/courtpack"
  };

  var ES = {
    title: "DEMANDA FORMAL DE PAGO",
    subject: "Asunto: Saldo impagado de {total}",
    subjectOrigin: {
      loan: " - préstamo impagado",
      service: " - servicios impagados",
      goods_damage: " - daños a mis bienes",
      security_deposit: " - depósito de seguridad no devuelto"
    },
    intro: "Esta es una demanda formal de pago. Yo, {creditor}, le escribo para exigir el pago de {total} que usted me debe por {originNoun}.",
    salutation: "Estimado/a {debtor}:",
    originNoun: {
      loan: "un préstamo que le hice",
      service: "servicios que le presté",
      goods_damage: "daños que usted causó a mis bienes",
      security_deposit: "un depósito de seguridad que le tengo"
    },
    originFact: {
      loan: "El {date}, le presté dinero bajo un acuerdo para que me lo devolviera. No ha devuelto ninguna parte.",
      service: "El {date}, le presté servicios y usted no pagó el precio acordado. El trabajo se completó y sigue sin pagarse.",
      goods_damage: "El {date}, usted causó daños a mis bienes personales. No he sido reembolsado por los daños ni por el costo de reparación o reemplazo.",
      security_deposit: "El {date}, usted me pagó un depósito de seguridad. Ese depósito no le ha sido devuelto."
    },
    itemizeIntro: "El monto que me debe se desglosa así:",
    rowPrincipal: "Monto adeudado (principal)",
    rowLateFee: "Intereses y otros cargos",
    rowTotal: "TOTAL DEMANDADO",
    due: "El pago de {total} debe recibirse a más tardar el {deadline}, que es {grace} días después de la fecha del incumplimiento descrita arriba.",
    dueNoGrace: "El pago de {total} debe recibirse a más tardar el {deadline}.",
    consequencesFirm: "Si no recibo el pago antes del {deadline}, voy a presentar una demanda en la Corte de Justicia de Paz del Condado de Harris, Texas, donde se hearán casos de pequeñas demandas de hasta $20,000. Si se dicta un juicio en su contra, podría ser responsable del monto concedido más los costos del tribunal. El tribunal, no esta carta, decide cualquier disputa.",
    consequencesFinal: "Esta es mi demanda final. Si no recibo el pago antes del {deadline}, voy a presentar una demanda en la Corte de Justicia de Paz del Condado de Harris, Texas, donde se hearán casos de pequeñas demandas de hasta $20,000. Si se dicta un juicio en su contra, podría ser responsable del monto concedido más los costos del tribunal, y le pediré al tribunal todos los costos que pueda conceder. El tribunal, no esta carta, decide cualquier disputa.",
    pay: "Puede hacerme el pago en {contact}. Si considera que el monto es incorrecto, comuníquese conmigo por escrito antes de la fecha indicada y revisaré la reclamación. Si no me contacto, procederé como se describe arriba.",
    closingFirm: "Confío en recibir su pago antes de la fecha indicada.",
    closingFinal: "Le he dado toda la oportunidad de resolver esto sin acudir al tribunal.",
    sincerely: "Atentamente,",
    signatureLabel: "Firma",
    dateLabel: "Fecha",
    footer1: "Preparado con Courtpack | generador gratuito de cartas de demanda. No es consejo legal.",
    footer2: "¿Necesita la petición del tribunal ya llenada? Paquete Courtpack | $39 | nolas-shadow.github.io/courtpack"
  };

  /* --------------------------------------------------------------- helpers */

  function esc(s) { return String(s == null ? "" : s); }

  /** Keep only characters the PDF standard fonts (WinAnsi) can encode. */
  var SMART = {
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
    "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u00a0": " "
  };
  function winAnsi(s) {
    return esc(s)
      .replace(/[\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u00a0]/g, function (c) { return SMART[c]; })
      .replace(/[^\u0020-\u00ff]/g, "?");
  }

  /** Parse a money string ("$12,500.75", "850", "1250.5") to a Number, or NaN. */
  function parseAmount(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    var s = esc(v).replace(/[$,\s]/g, "");
    if (!s || !/^-?\d*(\.\d+)?$/.test(s)) return NaN;
    var n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }

  function money(n) {
    var neg = n < 0;
    var s = (Math.round(Math.abs(n) * 100) / 100).toFixed(2);
    var p = s.split(".");
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-$" : "$") + p[0] + "." + p[1];
  }

  /** Parse a date string into {y,m,d} (ISO or M/D/Y). Returns null when invalid. */
  function parseDateParts(s) {
    s = esc(s).trim();
    var m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return mk(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/))) {
      var y = +m[3];
      if (y < 100) y += 2000;
      return mk(y, +m[1], +m[2]);
    }
    return null;
    function mk(y, mo, d) {
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      var dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      if (d > dim) return null;
      return { y: y, m: mo, d: d };
    }
  }

  function todayParts() {
    var n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }

  function addDays(p, n) {
    var t = Date.UTC(p.y, p.m - 1, p.d) + n * 86400000;
    var dt = new Date(t);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }

  function formatDateEN(p) { return MONTHS_EN[p.m - 1] + " " + p.d + ", " + p.y; }
  function formatDateES(p) { return p.d + " de " + MONTHS_ES[p.m - 1] + " de " + p.y; }

  /** Grace days: blank -> default 30. Returns NaN for garbage. */
  function graceDaysOf(d) {
    var raw = esc(d.graceDays).trim();
    if (!raw) return DEFAULT_GRACE_DAYS;
    if (!/^\d+$/.test(raw)) return NaN;
    return parseInt(raw, 10);
  }

  function contactLines(d) {
    var out = [];
    if (esc(d.creditorEmail).trim()) out.push(esc(d.creditorEmail).trim());
    if (esc(d.creditorPhone).trim()) out.push(esc(d.creditorPhone).trim());
    if (esc(d.creditorAddress).trim()) out.push(esc(d.creditorAddress).trim());
    return out;
  }

  function contactText(d) {
    var l = contactLines(d);
    return l.length ? l.join(", ") : "the contact information above";
  }

  function fill(tpl, vars) {
    return String(tpl).replace(/\{(\w+)\}/g, function (_, k) {
      return vars[k] == null ? "" : String(vars[k]);
    });
  }

  /* ------------------------------------------------------------- validation */

  /** Validate letter inputs. Returns {ok, errors[]} */
  function validate(d) {
    d = d || {};
    var errs = [];
    function need(v, msg) { if (!esc(v).trim()) errs.push(msg); }

    need(d.creditorName, "Your name (creditor) is required");
    if (!contactLines(d).length)
      errs.push("Your contact is required (email, phone, or address)");
    need(d.debtorName, "The other party's name (debtor) is required");
    need(d.debtorAddress, "The other party's address is required");

    var principal = NaN;
    if (!esc(d.amount).trim()) {
      errs.push("Amount owed is required");
    } else {
      principal = parseAmount(d.amount);
      if (!isFinite(principal)) errs.push("Amount must be a number");
      else if (principal <= 0) errs.push("Amount must be greater than 0");
      else if (principal > LIMIT_SMALL_CLAIMS)
        errs.push("Small claims limit is $" + LIMIT_SMALL_CLAIMS);
    }

    var lateFee = 0;
    if (esc(d.lateFee).trim()) {
      lateFee = parseAmount(d.lateFee);
      if (!isFinite(lateFee)) errs.push("Late fees must be a number");
      else if (lateFee < 0) errs.push("Late fees cannot be negative");
      else if (isFinite(principal) && principal + lateFee > LIMIT_SMALL_CLAIMS)
        errs.push("Total demanded exceeds the $" + LIMIT_SMALL_CLAIMS + " small claims limit");
    }

    if (!esc(d.origin).trim()) errs.push("What the money is for is required");
    else if (ORIGINS.indexOf(String(d.origin)) < 0) errs.push("Unknown origin: " + d.origin);

    if (!esc(d.breachDate).trim()) errs.push("Date of the breach is required");
    else if (!parseDateParts(d.breachDate)) errs.push("Date of the breach is not a valid date");

    var g = graceDaysOf(d);
    if (!isFinite(g)) errs.push("Grace days must be a whole number");
    else if (g < 0) errs.push("Grace days cannot be negative");
    else if (g > MAX_GRACE_DAYS) errs.push("Grace days cannot exceed " + MAX_GRACE_DAYS);

    if (esc(d.tone).trim() && TONES.indexOf(String(d.tone)) < 0)
      errs.push("Unknown tone: " + d.tone);

    return { ok: errs.length === 0, errors: errs };
  }

  /* -------------------------------------------------------------- composing */

  /**
   * composeLetter(fields, lang) -> plain-text model of the letter.
   * Single source of truth shared by the PDF renderer and the tests.
   */
  function composeLetter(d, lang) {
    d = d || {};
    var L = lang === "es" ? ES : EN;
    var es = lang === "es";

    var principal = parseAmount(d.amount);
    if (!isFinite(principal)) principal = 0;
    var lateFee = esc(d.lateFee).trim() ? parseAmount(d.lateFee) : 0;
    if (!isFinite(lateFee) || lateFee < 0) lateFee = 0;
    var total = principal + lateFee;

    var grace = graceDaysOf(d);
    if (!isFinite(grace) || grace < 0) grace = DEFAULT_GRACE_DAYS;
    var breach = parseDateParts(d.breachDate) || todayParts();
    var deadlineParts = addDays(breach, grace);
    var deadline = es ? formatDateES(deadlineParts) : formatDateEN(deadlineParts);
    var breachLong = es ? formatDateES(breach) : formatDateEN(breach);

    var tone = TONES.indexOf(String(d.tone)) < 0 ? "firm" : String(d.tone);
    var origin = ORIGINS.indexOf(String(d.origin)) < 0 ? "loan" : String(d.origin);

    var vars = {
      creditor: esc(d.creditorName),
      total: money(total),
      grace: grace,
      deadline: deadline,
      date: breachLong,
      contact: contactText(d),
      debtor: esc(d.debtorName),
      originNoun: L.originNoun[origin]
    };

    var rows = [{ label: L.rowPrincipal, value: money(principal) }];
    if (lateFee > 0) rows.push({ label: L.rowLateFee, value: money(lateFee) });
    rows.push({ label: L.rowTotal, value: money(total) });

    return {
      lang: es ? "es" : "en",
      tone: tone,
      origin: origin,
      title: L.title,
      letterDate: es ? formatDateES(todayParts()) : formatDateEN(todayParts()),
      subject: fill(L.subject, vars) + (L.subjectOrigin[origin] || ""),
      creditorName: esc(d.creditorName),
      creditorLines: contactLines(d),
      debtorName: esc(d.debtorName),
      salutation: fill(L.salutation, vars),
      debtorLines: esc(d.debtorAddress).split(/\r?\n+/).map(function (s) { return s.trim(); }).filter(Boolean),
      paragraphs: [
        fill(L.intro, vars),
        fill(L.originFact[origin], vars),
        L.itemizeIntro,
        fill(grace > 0 ? L.due : L.dueNoGrace, vars),
        fill(tone === "final" ? L.consequencesFinal : L.consequencesFirm, vars),
        fill(L.pay, vars),
        tone === "final" ? L.closingFinal : L.closingFirm
      ],
      amountRows: rows,
      total: total,
      principal: principal,
      lateFee: lateFee,
      grace: grace,
      deadline: deadline,
      sincerely: L.sincerely,
      signatureLabel: L.signatureLabel,
      dateLabel: L.dateLabel,
      footer: [L.footer1, L.footer2]
    };
  }

  /* --------------------------------------------------------------- renderer */

  /** Greedy wrap using real font metrics so nothing overflows the text column. */
  function wrapText(text, font, size, maxWidth) {
    var words = String(text).split(/\s+/).filter(Boolean);
    var lines = [], cur = "";
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!cur.length) { cur = w; continue; }
      var probe = cur + " " + w;
      if (font.widthOfTextAtSize(probe, size) <= maxWidth) cur = probe;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }

  /**
   * buildLetter(fields, lang, refs) -> Promise<Uint8Array>
   * refs: {PDFDocument, StandardFonts, rgb}
   */
  function buildLetter(d, lang, refs) {
    var v = validate(d);
    if (!v.ok) return Promise.reject(new Error(v.errors.join("; ")));
    var PDFDocument = refs.PDFDocument, StandardFonts = refs.StandardFonts, rgb = refs.rgb;
    var model = composeLetter(d, lang);
    var black = rgb(0, 0, 0), grey = rgb(0.38, 0.38, 0.38), acc = rgb(0.18, 0.63, 0.26);

    async function render() {
      var pdf = await PDFDocument.create();
      var font = await pdf.embedFont(StandardFonts.Helvetica);
      var bold = await pdf.embedFont(StandardFonts.HelveticaBold);

      var pg = null, y = 0;

      /* text column: 48pt margins on US Letter (612pt wide) */
      var M = 48, COLW = 612 - 2 * M, RIGHT = 612 - M;

      function newPage() {
        pg = pdf.addPage([612, 792]);
        y = 748;
      }
      function need(h) { if (y - h < 94) newPage(); }
      function txt(s, x, yy, size, f, color) {
        pg.drawText(winAnsi(s), { x: x, y: yy, size: size || 11, font: f || font, color: color || black });
      }
      function rtxt(s, xRight, yy, size, f, color) {
        var s2 = winAnsi(s);
        var w = (f || font).widthOfTextAtSize(s2, size || 11);
        txt(s2, xRight - w, yy, size, f, color);
      }
      function hline(x1, yy, x2, color, thickness) {
        pg.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: thickness || 0.8, color: color || black });
      }
      function para(text, size, f, color) {
        var s = size || 10.5;
        var lines = wrapText(text, f || font, s, COLW);
        for (var i = 0; i < lines.length; i++) {
          need(s * 1.5);
          txt(lines[i], M, y, s, f, color);
          y -= s * 1.38;
        }
        y -= 9;
      }

      newPage();

      /* ---------------- header block ---------------- */
      var headerTop = y;
      txt(model.creditorName, M, headerTop, 12, bold);
      rtxt(model.letterDate, RIGHT, headerTop, 10, font, black);
      y -= 15;
      for (var i = 0; i < model.creditorLines.length; i++) {
        txt(model.creditorLines[i], M, y, 9, font, grey);
        y -= 11.5;
      }
      hline(M, y - 2, RIGHT);
      y -= 21;

      /* ---------------- recipient block ---------------- */
      txt(model.debtorName, M, y, 10.5, bold);
      y -= 13;
      for (var j = 0; j < model.debtorLines.length; j++) {
        txt(model.debtorLines[j], M, y, 9.5, font, grey);
        y -= 12;
      }
      y -= 10;

      /* ---------------- title + subject ---------------- */
      need(66);
      var t = winAnsi(model.title);
      var tw = bold.widthOfTextAtSize(t, 12.5);
      txt(t, M + (COLW - tw) / 2, y, 12.5, bold);
      y -= 21;
      para(model.subject, 10.5, bold, acc);
      y -= 3;
      txt(model.salutation, M, y, 10.5, font, black);
      y -= 18;

      /* ---------------- body + itemized amount box ---------------- */
      for (var p = 0; p < model.paragraphs.length; p++) {
        if (p === 2) {
          /* the itemization line, then the boxed breakdown */
          para(model.paragraphs[p], 10.5, font, black);
          var rows = model.amountRows;
          var h = 15 + rows.length * 19 + 5;
          need(h + 14);
          var top = y - 2, bottom = top - h;
          pg.drawRectangle({ x: M, y: bottom, width: COLW, height: h, borderWidth: 1, borderColor: black });
          var ry = top - 15;
          for (var r = 0; r < rows.length; r++) {
            var last = r === rows.length - 1;
            txt(rows[r].label, M + 12, ry, 10, last ? bold : font, black);
            rtxt(rows[r].value, RIGHT - 12, ry, last ? 11 : 10, last ? bold : font, black);
            if (!last) hline(M + 10, ry - 6.5, RIGHT - 10, grey, 0.5);
            ry -= 19;
          }
          y = bottom - 14;
          continue;
        }
        para(model.paragraphs[p], 10.5, font, black);
      }

      /* ---------------- closing + signature block ---------------- */
      need(92);
      y -= 4;
      txt(model.sincerely, M, y, 10.5, font);
      y -= 34;
      var sigY = y;                       /* baseline of the signature line */
      hline(M, sigY, M + 240);
      txt(model.creditorName, M, sigY - 13, 10, bold);
      var sigSub = model.creditorLines.slice(0, 2);
      for (var k = 0; k < sigSub.length; k++) {
        txt(sigSub[k], M, sigY - 25 - k * 11, 8.5, font, grey);
      }
      txt(model.dateLabel + ":", M + 272, sigY + 4, 10, font);
      hline(M + 326, sigY, RIGHT);

      /* ---------------- footer on every page ---------------- */
      var pages = pdf.getPages();
      for (var q = 0; q < pages.length; q++) {
        pages[q].drawLine({ start: { x: M, y: 58 }, end: { x: RIGHT, y: 58 }, thickness: 0.5, color: grey });
        pages[q].drawText(winAnsi(model.footer[0]), { x: M, y: 46, size: 7.5, font: font, color: grey });
        pages[q].drawText(winAnsi(model.footer[1]), { x: M, y: 35, size: 7.5, font: font, color: grey });
      }

      return pdf.save();
    }

    return render();
  }

  return {
    validate: validate,
    composeLetter: composeLetter,
    buildLetter: buildLetter,
    parseAmount: parseAmount,
    parseDateParts: parseDateParts,
    money: money,
    ORIGINS: ORIGINS,
    TONES: TONES,
    LIMIT_SMALL_CLAIMS: LIMIT_SMALL_CLAIMS,
    DEFAULT_GRACE_DAYS: DEFAULT_GRACE_DAYS
  };
});
