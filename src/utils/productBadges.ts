import type {Product} from '../types/store';

export function getProductDiscountPercent(product: Product): number {
  if (typeof product.discountPercent === 'number' && product.discountPercent > 0) {
    return Math.round(product.discountPercent);
  }
  if (
    typeof product.originalPrice === 'number' &&
    product.originalPrice > product.price &&
    product.originalPrice > 0
  ) {
    return Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
  }
  return 0;
}

export function isBestSaleProduct(product: Product): boolean {
  return Boolean(product.isFlashSale || (product.rating >= 4.8 && product.reviewCount >= 110));
}
