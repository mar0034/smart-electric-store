const digitMap = (value) => String(value)
  .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
  .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776));

export function normalizeEgyptianPhone(value) {
  const input = digitMap(value).trim();
  if (!/^\+?[0-9\s().-]+$/.test(input)) return "";
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("0020")) digits = digits.slice(2);
  if (digits.startsWith("20") && digits.length === 12) digits = `0${digits.slice(2)}`;
  if (!/^01[0125][0-9]{8}$/.test(digits)) return "";
  return `+20${digits.slice(1)}`;
}

export function isValidEgyptianFullName(value) {
  const name = String(value).trim().replace(/\s+/g, " ");
  const parts = name.split(" ");
  return name.length <= 80
    && parts.length >= 2
    && parts.length <= 6
    && parts.every((part) => /^[\p{L}\p{M}][\p{L}\p{M}'’\-]{1,}$/u.test(part) && !/(.)\1{3}/u.test(part));
}

export function isValidDeliveryAddress(value) {
  const address = String(value).trim().replace(/\s+/g, " ");
  if (address.length < 12 || address.length > 300 || !/[\p{L}]/u.test(address)) return false;
  if (!/^[\p{L}\p{M}\p{N}\s#،,./()\-]+$/u.test(address)) return false;
  const parts = address.split(" ");
  const meaningfulParts = parts.filter((part) => /^[\p{L}\p{M}]{2,}$/u.test(part) || /^[\p{N}]+$/u.test(part));
  return meaningfulParts.length >= 3 && !/(.)\1{5}/u.test(address);
}
