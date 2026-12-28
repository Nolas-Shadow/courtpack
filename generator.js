/*!
 * courtpack generator.js — renders a filled TX Justice Court petition packet.
 * Runs in BOTH node (tests) and browser (wizard). Zero deps beyond pdf-lib.
 *
 * Packet contents:
 *   p1    Filled Small Claims / Eviction Petition (Harris County JP caption style)
 *   p2    Step-by-step Filing Guide (EN or ES) + case snapshot + official links
 * Honest positioning: auto-filled at customer's direction; official-links guidance;
 * "not legal advice" notice. No invented fees — clerk/fee confirmation pointers instead.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.CourtPackGen = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LIMIT_SMALL_CLAIMS = 20000;

  var PRECINCTS = [
    { num: 1, url: "https://jp.hctx.net/1-1/", name: "Precinct 1" },
    { num: 2, url: "https://jp.hctx.net/2-1/", name: "Precinct 2" },
    { num: 3, url: "https://jp.hctx.net/3-1/", name: "Precinct 3" },
    { num: 4, url: "https://jp.hctx.net/4-1/", name: "Precinct 4" },
    { num: 5, url: "https://jp.hctx.net/5-1/", name: "Precinct 5" },
    { num: 6, url: "https://jp.hctx.net/6-1/", name: "Precinct 6" },
    { num: 7, url: "https://jp.hctx.net/7-1/", name: "Precinct 7" },
    { num: 8, url: "https://jp.hctx.net/8-1/", name: "Precinct 8" },
  ];

  var OFFICIAL_LINKS = {
    efiling: "https://efiletexas.gov",
    countySite: "https://jp.hctx.net",
    rules: "https://www.txcourts.gov/rules-forms/rules-standards/",
  };

  var ES = {
    guideTitle: "Gu\u00eda para presentar tu demanda (Condado de Harris, Texas)",
    guideIntro: "Este paquete incluye tu petici\u00f3n ya llenada con tus datos. Solo falta imprimirla y presentarla.",
    steps: [
      "1. Confirma el precinto correcto (usa el enlace del condado abajo).",
      "2. Imprime la petici\u00f3n (2 copias: una para el tribunal, una para ti).",
      "3. Paga la cuota de presentaci\u00f3n en la oficina del juez de paz (llama primero para confirmar el monto exacto) o presenta en l\u00ednea por eFileTexas.gov.",
      "4. El tribunal notificar\u00e1 al demandado (servicio). La oficina te explicar\u00e1 las opciones y costos.",
      "5. Ve a tu audiencia con tus pruebas: contratos, mensajes, recibos, fotos.",
    ],
    linksLine: "Enlaces oficiales:",
    disclaimer: "Preparado seg\u00fan tu direcci\u00f3n. No es consejo legal. Confirma cuotas con la oficina.",
  };

  var EN = {
    guideTitle: "How to file your case (Harris County, Texas)",
    guideIntro: "This packet contains your petition, already filled with your answers. Print it and file it.",
    steps: [
      "1. Confirm your precinct (use the county link below).",
      "2. Print the petition (2 copies: one for the court, one for you).",
      "3. Pay the filing fee at the Justice of the Peace office (call first to confirm the exact amount) or file online at eFileTexas.gov.",
      "4. The court will notify the defendant (service of process). The clerk explains options and costs.",
      "5. Attend your hearing and bring your evidence: contracts, texts, receipts, photos.",
    ],
    linksLine: "Official links:",
    disclaimer: "Prepared at your direction. Not legal advice. Verify fees with the clerk.",
  };

  function esc(s) { return String(s == null ? "" : s); }

  /** Validate wizard inputs. Returns {ok, errors[]} */
  function validate(d) {
    d = d || {};
    var errs = [];
    function need(v, msg) { if (!esc(v).trim()) errs.push(msg); }
    if (d.mode === "eviction") {
      need(d.plaintiff, "Plaintiff name required");
      need(d.defendant, "Defendant name required");
      need(d.propertyAddress, "Property address required");
      need(d.rent, "Monthly rent required");
    } else {
      need(d.plaintiff, "Plaintiff name required");
      need(d.defendant, "Defendant name required");
      need(d.defendantAddress, "Defendant address required");
      var hasAmount = !!esc(d.amount).trim();
      if (!hasAmount) {
        errs.push("Amount required");
      } else {
        var amt = parseFloat(String(d.amount).replace(/[$,]/g, ""));
        if (!(amt > 0)) errs.push("Amount must be greater than 0");
        else if (amt > LIMIT_SMALL_CLAIMS) errs.push("Small claims limit is $" + LIMIT_SMALL_CLAIMS);
      }
    }
    if (d.precinct && !PRECINCTS.some(function (p) { return String(p.num) === String(d.precinct); }))
      errs.push("Unknown precinct " + d.precinct);
    return { ok: errs.length === 0, errors: errs };
  }

  /**
   * buildPacket(fields, lang, refs) -> Promise<Uint8Array>
   * refs: {PDFDocument, StandardFonts, rgb}
   */
  function buildPacket(d, lang, refs) {
    var v = validate(d);
    if (!v.ok) return Promise.reject(new Error(v.errors.join("; ")));
    var PDFDocument = refs.PDFDocument, StandardFonts = refs.StandardFonts, rgb = refs.rgb;
    var T = lang === "es" ? ES : EN;
    var black = rgb(0, 0, 0), grey = rgb(0.38, 0.38, 0.38);

    async function render() {
      var pdf = await PDFDocument.create();
      var font = await pdf.embedFont(StandardFonts.Helvetica);
      var bold = await pdf.embedFont(StandardFonts.HelveticaBold);

      function txt(pg, s, x, y, size, f, color) {
        pg.p.drawText(esc(s), { x: x, y: y, size: size || 11, font: f || font, color: color || black });
      }
      function line(pg, x1, y, x2) {
        pg.p.drawLine({ start: { x: x1, y: y }, end: { x: x2, y: y }, thickness: 0.8, color: black });
      }
      function box(pg, x, y, w, h) {
        pg.p.drawRectangle({ x: x, y: y, width: w, height: h, borderWidth: 1, borderColor: black });
      }

      /* ================= PAGE 1: PETITION ================= */
      var p1 = { p: pdf.addPage([612, 792]) };
      txt(p1, "PETITION \u2014 " + (d.mode === "eviction" ? "EVICTORIAL SUIT" : "SMALL CLAIMS CASE"), 138, 755, 13, bold);
      txt(p1, "In the Justice Court of Harris County, Texas", 168, 733, 12, bold);
      txt(p1, "Precinct " + esc(d.precinct || "____"), 255, 712, 11);
      txt(p1, "NO. ______________________", 232, 690, 11);
      line(p1, 54, 682, 558);
      line(p1, 54, 655, 558);

      box(p1, 54, 555, 240, 90);
      txt(p1, "PLAINTIFF(S):", 60, 627, 10, bold);
      txt(p1, esc(d.plaintiff), 60, 606, 11);
      if (esc(d.plaintiffAddress).trim()) txt(p1, esc(d.plaintiffAddress), 60, 588, 9, font, grey);
      txt(p1, "vs.", 164, 538, 11, bold);

      box(p1, 54, 425, 240, 90);
      txt(p1, "DEFENDANT(S):", 60, 497, 10, bold);
      txt(p1, esc(d.defendant), 60, 476, 11);
      if (esc(d.defendantAddress).trim()) txt(p1, esc(d.defendantAddress), 60, 458, 9, font, grey);

      box(p1, 306, 425, 252, 220);
      txt(p1, "CONTACT INFORMATION", 315, 627, 10, bold, grey);
      txt(p1, "Phone:", 315, 605, 10); txt(p1, esc(d.phone), 368, 605, 11);
      txt(p1, "Email:", 315, 584, 10); txt(p1, esc(d.email), 368, 584, 11);
      txt(p1, "Filed in person [X]   By eFile [  ]", 315, 556, 9, font, grey);

      /* Statement of claim */
      var y = 392;
      txt(p1, d.mode === "eviction" ? "STATEMENT OF FACTS (Eviction)" : "STATEMENT OF CLAIM", 54, y, 11, bold);
      y -= 20;
      var statement = esc(d.mode === "eviction" ? d.statement : (d.claimDescription || ""))
        || (d.mode === "eviction"
          ? "Defendant refuses to surrender possession of the premises below despite proper notice to vacate."
          : "Defendant owes Plaintiff the amount stated below pursuant to the obligation described.");
      var words = statement.trim().split(/\s+/), ln = "", wrapped = [];
      words.forEach(function (w) {
        if ((ln + " " + w).length > 94) { wrapped.push(ln.trim()); ln = w; }
        else ln += " " + w;
      });
      if (ln.trim()) wrapped.push(ln.trim());
      wrapped.slice(0, 8).forEach(function (wl) { txt(p1, wl, 54, y, 11); y -= 16; });

      if (d.mode === "eviction") {
        y -= 8;
        txt(p1, "PREMISES:", 54, y, 11, bold); txt(p1, esc(d.propertyAddress), 128, y, 11); y -= 18;
        txt(p1, "MONTHLY RENT: $", 54, y, 11, bold); txt(p1, esc(d.rent), 172, y, 11);
        txt(p1, "POSSESSION REQUESTED [X]", 330, y, 11);
        y -= 18;
        if (String(d.backRent) === "yes") {
          txt(p1, "BACK RENT ALSO REQUESTED [X]   Amount: $", 54, y, 11);
          txt(p1, esc(d.backRentAmount || ""), 288, y, 11);
        } else {
          txt(p1, "BACK RENT [  ]   Amount: $____________", 54, y, 11);
        }
        y -= 24;
        txt(p1, "RELIEF SOUGHT: Possession of the premises" +
          (String(d.backRent) === "yes" ? " and unpaid rent as stated above." : "."), 54, y, 11, bold);
      } else {
        y -= 8;
        txt(p1, "AMOUNT CLAIMED: $", 54, y, 11, bold);
        txt(p1, esc(d.amount), 190, y, 12, bold); y -= 18;
        txt(p1, "Relief sought: Judgment for the amount above, plus court costs.", 54, y, 11); y -= 18;
        txt(p1, "Interest: [  ] pre-judgment   [X] none claimed", 54, y, 10, font, grey);
      }

      y -= 32;
      txt(p1, "Signature of Plaintiff:", 54, y, 11, bold);
      line(p1, 178, y - 2, 400);
      txt(p1, "Date:", 418, y, 11, bold);
      line(p1, 450, y - 2, 558);
      y -= 26;
      txt(p1, "Sworn and subscribed before me this ____ day of ____________, 20____.", 54, y, 10, font, grey);
      y -= 15;
      txt(p1, "NOTARY PUBLIC / CLERK OF THE COURT", 54, y, 9, font, grey);

      /* ================= PAGE 2: GUIDE ================= */
      var g = { p: pdf.addPage([612, 792]) };
      txt(g, T.guideTitle, 54, 745, 14, bold);
      txt(g, T.guideIntro, 54, 722, 10, font, grey);
      var gy = 692;
      T.steps.forEach(function (s) {
        var m = s.match(/^(\d+)\.\s*(.*)$/);
        if (m) {
          txt(g, m[1] + ".", 54, gy, 11, bold);
          if (m[2].length > 90) {
            // soft wrap long steps
            var w2 = m[2].match(/.{1,90}(\s|$)/g) || [m[2]];
            w2.forEach(function (seg, i) {
              txt(g, seg.trim(), 72, gy, 11, undefined, i ? grey : black);
              gy -= 15;
            });
            gy -= 7;
          } else {
            txt(g, m[2], 72, gy, 11);
            gy -= 22;
          }
        } else {
          txt(g, s, 54, gy, 11);
          gy -= 22;
        }
      });
      gy -= 6;
      txt(g, T.linksLine, 54, gy, 11, bold); gy -= 17;
      txt(g, "\u2022 File online: " + OFFICIAL_LINKS.efiling, 60, gy, 9); gy -= 14;
      txt(g, "\u2022 Harris County JP courts: " + OFFICIAL_LINKS.countySite, 60, gy, 9); gy -= 14;
      var pc = PRECINCTS.filter(function (pp) { return String(pp.num) === String(d.precinct); })[0];
      if (pc) { txt(g, "\u2022 Your precinct: " + pc.url, 60, gy, 9); gy -= 14; }
      txt(g, "\u2022 Court rules: " + OFFICIAL_LINKS.rules, 60, gy, 9); gy -= 22;

      txt(g, "CASE SNAPSHOT", 54, gy, 11, bold); gy -= 17;
      txt(g, "Type: " + (d.mode === "eviction" ? "Eviction suit" : "Small claims"), 60, gy, 10); gy -= 14;
      txt(g, "Plaintiff: " + esc(d.plaintiff), 60, gy, 10); gy -= 14;
      txt(g, "Defendant: " + esc(d.defendant), 60, gy, 10); gy -= 14;
      if (d.mode === "eviction") { txt(g, "Premises: " + esc(d.propertyAddress), 60, gy, 10); gy -= 14; }
      else { txt(g, "Amount: $" + esc(d.amount), 60, gy, 10); gy -= 14; }
      txt(g, "Generated " + new Date().toISOString().slice(0, 10) + "  \u00b7  Courtpack  \u00b7  " + T.disclaimer, 54, 40, 8, font, grey);

      return pdf.save();
    }

    return render();
  }

  return {
    validate: validate,
    buildPacket: buildPacket,
    PRECINCTS: PRECINCTS,
    LIMIT_SMALL_CLAIMS: LIMIT_SMALL_CLAIMS,
    OFFICIAL_LINKS: OFFICIAL_LINKS,
  };
});
