const REQUIRED_FIELDS = ["full_name", "mobile_number", "governorate", "country", "email"];

/**
 * Accept multiple header styles; we map them into canonical field names above.
 * This lets users upload CSVs with slightly different column names.
 */
const HEADER_ALIASES = {
  full_name: ["full_name", "full name", "fullname", "name", "lead name", "fullName"],
  mobile_number: [
    "mobile_number",
    "mobile number",
    "mobile",
    "phone",
    "phone number",
    "phone_number",
    "msisdn",
  ],
  governorate: ["governorate", "gov", "province", "state", "city"],
  country: ["country", "nation", "country_code"],
  email: ["email", "e-mail", "mail"],
};

function normalizeHeader(raw) {
  return String(raw || "")
    .trim()
    .replace(/^\uFEFF/, "") // BOM
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function canonicalForHeader(normalizedHeader) {
  const h = normalizeHeader(normalizedHeader);
  for (const field of REQUIRED_FIELDS) {
    const aliases = (HEADER_ALIASES[field] || []).map(normalizeHeader);
    if (aliases.includes(h)) return field;
  }
  return null;
}

/**
 * Used by csv-parse "columns" callback.
 * Returns an array of keys (same length as raw headers) to name the record fields.
 */
function computeHeaderMapping(rawHeaders) {
  const used = new Set();
  const mappedColumns = rawHeaders.map((h, i) => {
    const canonical = canonicalForHeader(h);
    if (!canonical) return `__ignore__${i}`;

    // if duplicate canonical header appears, ignore duplicates to avoid overwriting
    if (used.has(canonical)) return `__ignore__${i}`;
    used.add(canonical);
    return canonical;
  });

  const missing = REQUIRED_FIELDS.filter((f) => !used.has(f));
  return { mappedColumns, missing };
}

function normalizeText(v) {
  const s = String(v ?? "").trim();
  return s.length ? s : "";
}

function normalizeEmail(v) {
  const s = normalizeText(v).toLowerCase();
  return s;
}

/**
 * Normalize Egyptian mobile numbers to E.164-like: +20XXXXXXXXXX (10 digits after +20).
 * Accepts:
 * - 01012345678 / 011... / 012... / 015...
 * - +201012345678
 * - 201012345678
 * - 1012345678 (missing leading 0)
 */
function normalizePhoneEG(v) {
  let p = normalizeText(v);
  if (!p) return "";

  // remove spaces, dashes, parentheses
  p = p.replace(/[()\s-]+/g, "");

  // keep leading + if present, otherwise keep digits
  if (p.startsWith("+")) p = "+" + p.slice(1).replace(/\D+/g, "");
  else p = p.replace(/\D+/g, "");

  if (!p) return "";

  // already +20...
  if (/^\+20\d+/.test(p)) return p;

  // starts with 20...
  if (/^20\d+/.test(p)) return "+" + p;

  // local 0XXXXXXXXXX (11 digits) -> +20 + rest without 0
  if (p.startsWith("0")) return "+20" + p.slice(1);

  // 10 digits (missing 0) -> +20 + digits
  if (/^\d{10}$/.test(p)) return "+20" + p;

  // fallback: return as-is (validation will catch)
  return p;
}

function validateLeadRow(row) {
  const issues = [];

  const full_name = normalizeText(row.full_name);
  const mobileRaw = normalizeText(row.mobile_number);
  const governorate = normalizeText(row.governorate);
  const country = normalizeText(row.country);
  const emailRaw = normalizeText(row.email);

  if (!full_name) issues.push({ field: "full_name", code: "REQUIRED", message: "Full name is required" });

  const mobile_number = normalizePhoneEG(mobileRaw);
  if (!mobileRaw) issues.push({ field: "mobile_number", code: "REQUIRED", message: "Mobile number is required" });
  else {
    // Egyptian mobile: +20 + (10|11|12|15) + 8 digits
    if (!/^\+20(10|11|12|15)\d{8}$/.test(mobile_number)) {
      issues.push({
        field: "mobile_number",
        code: "INVALID_FORMAT",
        message: "Mobile number must be an Egypt mobile (010/011/012/015...) and will be normalized to +20XXXXXXXXXX",
      });
    }
  }

  if (!governorate) issues.push({ field: "governorate", code: "REQUIRED", message: "Governorate is required" });
  if (!country) issues.push({ field: "country", code: "REQUIRED", message: "Country is required" });

  const email = normalizeEmail(emailRaw);
  if (!emailRaw) issues.push({ field: "email", code: "REQUIRED", message: "Email is required" });
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    issues.push({ field: "email", code: "INVALID_FORMAT", message: "Email is invalid" });
  }

  return { issues, normalized: { full_name, mobile_number, governorate, country, email } };
}

/**
 * Apply column rules + cell patches (per-row overrides)
 * rulesByField: { field: [{type,param}, ...] }
 * patchesByRowField: Map(rowNumberStr -> Map(field -> value))
 */
function applyRulesAndPatches(row, rulesByField, patchesByRowField) {
  const out = { ...row };

  // Apply column rules
  for (const [field, rules] of Object.entries(rulesByField || {})) {
    const v = String(out[field] ?? "");
    let next = v;

    for (const r of rules) {
      const type = r.type;
      const param = r.param ?? "";

      if (type === "TRIM") next = String(next).trim();
      if (type === "LOWERCASE") next = String(next).toLowerCase();
      if (type === "SET_VALUE") next = String(param);

      if (type === "PREFIX") {
        const pref = String(param);
        if (next && pref && !String(next).startsWith(pref)) next = pref + next;
      }

      if (type === "REPLACE") {
        const [from, to] = String(param).split("=>");
        if (from != null && to != null) next = String(next).split(from).join(to);
      }

      if (type === "NORMALIZE_PHONE_EG" && field === "mobile_number") {
        next = normalizePhoneEG(next);
      }
    }

    out[field] = next;
  }

  // Apply patches for this row (overrides)
  const rowNo = String(out.__rowNumber ?? "");
  if (rowNo && patchesByRowField?.has(rowNo)) {
    const patches = patchesByRowField.get(rowNo);
    for (const [field, value] of patches.entries()) {
      out[field] = value;
    }
  }

  return out;
}

module.exports = {
  REQUIRED_FIELDS,
  normalizeHeader,
  computeHeaderMapping,
  validateLeadRow,
  applyRulesAndPatches,
  normalizePhoneEG,
  normalizeEmail,
  normalizeText,
};

