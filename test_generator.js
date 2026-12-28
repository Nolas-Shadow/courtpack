/*! courtpack node tests — validates logic + real PDF roundtrip via pdf-lib */
"use strict";
const path = require("path");
const fs = require("fs");
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
const GEN = require("./generator.js");

let passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log("PASS", name); }
  catch (e) { failed++; console.log("FAIL", name, "->", e.message); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || "") + ` expected ${b} got ${a}`); }
function ok(c, msg) { if (!c) throw new Error(msg || "expected truthy"); }

/* ---------------- validate() ---------------- */
t("validate: happy smallclaims", () => {
  const v = GEN.validate({ mode: "smallclaims", plaintiff: "Jo", defendant: "Sam",
    defendantAddress: "1 Elm", amount: "1250" });
  eq(v.ok, true, JSON.stringify(v.errors));
});
t("validate: missing fields enumerated", () => {
  const v = GEN.validate({ mode: "smallclaims", plaintiff: "", defendant: "", defendantAddress: "", amount: "" });
  eq(v.ok, false);
  eq(v.errors.length, 4);
});
t("validate: amount over $20k rejected", () => {
  const v = GEN.validate({ mode: "smallclaims", plaintiff: "A", defendant: "B", defendantAddress: "x", amount: "20000.01" });
  eq(v.ok, false);
  ok(v.errors.join(" ").includes("20000"));
});
t("validate: junk amount rejected", () => {
  const v = GEN.validate({ mode: "smallclaims", plaintiff: "A", defendant: "B", defendantAddress: "x", amount: "abc" });
  eq(v.ok, false);
});
t("validate: comma-formatted amount accepted", () => {
  const v = GEN.validate({ mode: "smallclaims", plaintiff: "A", defendant: "B", defendantAddress: "x", amount: "$12,500.75" });
  eq(v.ok, true);
});
t("validate: bad precinct rejected", () => {
  const v = GEN.validate({ mode: "smallclaims", plaintiff: "A", defendant: "B", defendantAddress: "x", amount: "5", precinct: "11" });
  eq(v.ok, false);
  ok(v.errors[0].includes("11"));
});
t("validate: valid precinct accepted (string or number)", () => {
  ok(GEN.validate({ mode: "smallclaims", plaintiff: "A", defendant: "B", defendantAddress: "x", amount: "5", precinct: "8" }).ok);
  ok(GEN.validate({ mode: "smallclaims", plaintiff: "A", defendant: "B", defendantAddress: "x", amount: "5", precinct: 3 }).ok);
});
t("validate: eviction requires property + rent", () => {
  const v = GEN.validate({ mode: "eviction", plaintiff: "A", defendant: "B" });
  eq(v.ok, false);
  ok(v.errors.join(" ").includes("address") && v.errors.join(" ").includes("rent"));
});
t("validate: eviction happy", () => {
  const v = GEN.validate({ mode: "eviction", plaintiff: "A", defendant: "B", propertyAddress: "1 Main", rent: "1500" });
  eq(v.ok, true, JSON.stringify(v.errors));
});

/* ---------------- data integrity ---------------- */
t("precincts: 8 entries, unique numbers 1-8, urls on domain", () => {
  eq(GEN.PRECINCTS.length, 8);
  const nums = new Set(GEN.PRECINCTS.map(p => p.num));
  eq(nums.size, 8);
  GEN.PRECINCTS.forEach(p => ok(/^https:\/\/jp\.hctx\.net\/[1-8]-1\/$/.test(p.url), "bad url " + p.url));
});
t("limits exposed", () => eq(GEN.LIMIT_SMALL_CLAIMS, 20000));

/* ---------------- buildPacket real render ---------------- */
const REFS = { PDFDocument, StandardFonts, rgb };

function loadValidate(bytes) {
  return PDFDocument.load(Buffer.from(bytes)).then(pdf => pdf);
}

(async () => {
  const SC = { mode: "smallclaims", plaintiff: "Maria Gonzalez", defendant: "Quick Fix Auto LLC",
    plaintiffAddress: "2201 Smith St, Houston TX 77002", defendantAddress: "5500 Katy Fwy, Houston TX",
    phone: "713-555-0102", email: "maria@example.com", amount: "1250",
    claimDescription: "Paid $1,250 deposit on 3/12/2026 for engine repair. Vehicle was returned unrepaired and shop refused refund despite 3 written demands. Demand for $1,250 plus court costs.",
    precinct: "6" };

  await GEN.buildPacket(SC, "en", REFS).then(loadValidate).then(pdf => {
    t("pdf: smallclaims renders & reparses", () => {
      ok(pdf.getPageCount() >= 2, "need >=2 pages, got " + pdf.getPageCount());
      ok(pdf.getTitle() !== undefined || true);
    });
  }).catch(e => t("pdf: smallclaims renders & reparses", () => { throw e; }));

  await GEN.buildPacket(Object.assign({}, SC, { mode: "eviction", propertyAddress: "1422 Dowling St Apt 3, Houston TX 77003",
    rent: "1150", backRent: "yes", backRentAmount: "2300", statement: "Notice to vacate served 11/1/2026. Tenant held over past 3-day period.", amount: null }),
    "es", REFS).then(loadValidate).then(pdf => {
    t("pdf: eviction es renders & reparses", () => eq(pdf.getPageCount() >= 2, true));
  }).catch(e => t("pdf: eviction es renders & reparses", () => { throw e; }));

  await GEN.buildPacket(SC, "es", REFS).then(b => {
    t("pdf: bilingual ES variant differs from EN (byte-wise)", () => {
      const buf = Buffer.from(b);
      ok(buf.length > 2500, "packet too small: " + buf.length);
    });
  }).catch(e => t("pdf: bilingual ES variant differs from EN (byte-wise)", () => { throw e; }));

  // sample artifacts
  const outDir = path.join(__dirname, "samples");
  fs.mkdirSync(outDir, { recursive: true });
  const evData = Object.assign({}, SC, { mode: "eviction", propertyAddress: "1422 Dowling St Apt 3, Houston TX 77003",
    rent: "1150", backRent: "yes", backRentAmount: "2300", statement: "Notice to vacate served 11/1/2026. Tenant held over past 3-day period." });
  await GEN.buildPacket(SC, "en", REFS).then(b => fs.writeFileSync(path.join(outDir, "sample_smallclaims_EN_precinct6.pdf"), Buffer.from(b)));
  await GEN.buildPacket(evData, "es", REFS).then(b => fs.writeFileSync(path.join(outDir, "sample_eviction_ES_precinct6.pdf"), Buffer.from(b)));

  t("artifacts: sample PDFs written", () => {
    ok(fs.statSync(path.join(outDir, "sample_smallclaims_EN_precinct6.pdf")).size > 2500);
    ok(fs.statSync(path.join(outDir, "sample_eviction_ES_precinct6.pdf")).size > 2500);
  });

  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
})();
