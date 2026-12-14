export function cairoInvoiceDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${date.year}${date.month}${date.day}`;
}

export function formatInvoiceNumber(dateKey, sequence) {
  if (!/^\d{6}$/.test(dateKey) || !Number.isSafeInteger(sequence) || sequence < 1 || sequence > 9999) {
    throw new RangeError("Invoice number values are outside the supported range.");
  }
  return `INV-${dateKey}-${String(sequence).padStart(4, "0")}`;
}
