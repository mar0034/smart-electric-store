const PRODUCT_ID = /^[A-Za-z0-9_-]{1,128}$/;
const PRODUCT_CODE = /^[A-Za-z0-9_-]{1,40}$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export class ProductValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ProductValidationError";
    this.statusCode = 400;
  }
}

export function isValidProductId(value) {
  return typeof value === "string" && PRODUCT_ID.test(value);
}

export function isAllowedProductImageUrl(value) {
  if (!value) return true;
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    if (url.hostname === "images.pexels.com") {
      return /^\/photos\/\d+\/pexels-photo-\d+\.(?:jpeg|jpg|png|webp)$/i.test(url.pathname);
    }
    if (url.hostname !== "firebasestorage.googleapis.com" || !url.searchParams.get("token")) return false;
    const path = decodeURIComponent(url.pathname);
    return /^\/v0\/b\/[A-Za-z0-9._-]+\/o\/products\/[0-9a-f-]{36}\.(?:webp|jpe?g)$/i.test(path);
  } catch {
    return false;
  }
}

export function normalizeProductInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ProductValidationError("بيانات المنتج غير صالحة.");
  const clean = (value) => typeof value === "string" ? value.trim() : "";
  const name = clean(input.name).replace(/\s+/g, " ");
  const code = clean(input.code).toUpperCase();
  const category = clean(input.category).replace(/\s+/g, " ");
  const description = clean(input.description);
  const price = input.price;
  const stock = input.stock;
  const image = clean(input.image);
  const isActive = input.isActive === undefined ? true : input.isActive;

  if (name.length < 2 || name.length > 120 || CONTROL_CHARS.test(name) ||
      !PRODUCT_CODE.test(code) || category.length < 2 || category.length > 80 || CONTROL_CHARS.test(category) ||
      description.length > 500 || CONTROL_CHARS.test(description)) {
    throw new ProductValidationError("راجع اسم المنتج والكود والقسم والوصف.");
  }
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0 || price > 10_000_000 || Math.abs(price * 100 - Math.round(price * 100)) > 1e-7 ||
      !Number.isSafeInteger(stock) || stock < 0 || stock > 1_000_000 || typeof isActive !== "boolean") {
    throw new ProductValidationError("السعر أو المخزون غير صالح.");
  }
  if (!isAllowedProductImageUrl(image)) throw new ProductValidationError("رابط الصورة غير مسموح.");

  return { name, code, category, description, price: Math.round(price * 100) / 100, stock, image, isActive };
}
