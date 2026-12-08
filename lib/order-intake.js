import {
  isValidDeliveryAddress,
  isValidEgyptianFullName,
  normalizeEgyptianPhone,
} from "../public/customer-validation.js";

export class OrderIntakeError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function validateOrderRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new OrderIntakeError("بيانات الطلب غير صالحة.");
  }
  const { submissionId, customer, items } = body;
  if (typeof submissionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) {
    throw new OrderIntakeError("تعذر التحقق من محاولة الطلب. أعد المحاولة.");
  }
  if (!customer || typeof customer !== "object" || Array.isArray(customer)) {
    throw new OrderIntakeError("اكتب بيانات الاستلام كاملة.");
  }
  const name = String(customer.name || "").trim().replace(/\s+/g, " ");
  const phone = normalizeEgyptianPhone(customer.phone);
  const address = String(customer.address || "").trim().replace(/\s+/g, " ");
  if (!isValidEgyptianFullName(name)) throw new OrderIntakeError("اكتب الاسم الكامل بحروف صحيحة.");
  if (!phone) throw new OrderIntakeError("رقم الموبايل المصري غير صحيح.");
  if (!isValidDeliveryAddress(address)) throw new OrderIntakeError("اكتب عنوان استلام مفصلًا وواضحًا.");
  if (typeof body.items !== "object" || !Array.isArray(items) || items.length < 1 || items.length > 10) {
    throw new OrderIntakeError("الطلب يحتوي على عدد منتجات غير صالح.");
  }
  const quantities = new Map();
  const expectedPrices = new Map();
  for (const item of items) {
    if (!item || typeof item.productId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(item.productId) ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
      throw new OrderIntakeError("بيانات أحد المنتجات غير صالحة.");
    }
    if (typeof item.expectedUnitPrice !== "number" || !Number.isFinite(item.expectedUnitPrice) || item.expectedUnitPrice < 0 || item.expectedUnitPrice > 10000000) {
      throw new OrderIntakeError("تعذر التحقق من سعر أحد المنتجات. حدّث الصفحة وحاول مرة أخرى.");
    }
    quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    expectedPrices.set(item.productId, Math.round(item.expectedUnitPrice * 100) / 100);
  }
  if ([...quantities.values()].some((quantity) => quantity > 100)) {
    throw new OrderIntakeError("الكمية المطلوبة كبيرة جدًا.");
  }
  return {
    submissionId: submissionId.toLowerCase(),
    customer: { name, phone, address },
    quantities,
    expectedPrices,
  };
}

export function priceAndValidateItems(quantities, productDataById) {
  const items = [];
  let totalPiasters = 0;
  for (const [productId, quantity] of quantities) {
    const product = productDataById.get(productId);
    if (!product || product.hidden === true || product.isActive !== true) {
      throw new OrderIntakeError("أحد المنتجات لم يعد متاحًا للطلب.", 409);
    }
    if (!Number.isSafeInteger(product.stock) || product.stock < 0) {
      throw new OrderIntakeError("بيانات المخزون تحتاج مراجعة. تواصل مع المحل.", 409);
    }
    if (product.stock < quantity) throw new OrderIntakeError("الكمية المطلوبة غير متوفرة في المخزون.", 409);
    if (typeof product.name !== "string" || product.name.trim().length < 2 || product.name.length > 100 || /[\u0000-\u001f\u007f]/.test(product.name) ||
        typeof product.price !== "number" || !Number.isFinite(product.price) || product.price < 0 || product.price > 10000000) {
      throw new OrderIntakeError("بيانات المنتج تحتاج مراجعة. تواصل مع المحل.", 409);
    }
    const unitPricePiasters = Math.round(product.price * 100);
    const lineTotalPiasters = unitPricePiasters * quantity;
    if (!Number.isSafeInteger(lineTotalPiasters) || !Number.isSafeInteger(totalPiasters + lineTotalPiasters)) {
      throw new OrderIntakeError("إجمالي الطلب أكبر من المسموح.", 400);
    }
    totalPiasters += lineTotalPiasters;
    items.push({
      productId,
      code: typeof product.code === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(product.code) ? product.code : productId,
      name: product.name.trim().replace(/\s+/g, " "),
      quantity,
      unitPrice: unitPricePiasters / 100,
      lineTotal: lineTotalPiasters / 100,
    });
  }
  return { items, total: totalPiasters / 100 };
}
