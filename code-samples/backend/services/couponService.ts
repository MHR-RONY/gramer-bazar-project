// Demonstrates: coupon rules (percentage or fixed, cap, minimum order, expiry, usage limit) as a pure discount calculation.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import Coupon, { ICoupon } from '../models/Coupon.js';
import { ErrorResponse } from '../middleware/errorHandler.js';

export interface CouponResult {
  coupon: ICoupon;
  discount: number;
}

/**
 * Round a currency value to 2 decimal places.
 */
const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Compute the discount a coupon yields for a given order subtotal.
 * Does not mutate usage counts.
 */
const computeDiscount = (coupon: ICoupon, orderAmount: number): number => {
  let discount =
    coupon.discountType === 'percentage'
      ? (orderAmount * coupon.discountValue) / 100
      : coupon.discountValue;

  if (coupon.maxDiscount && discount > coupon.maxDiscount) {
    discount = coupon.maxDiscount;
  }

  // Never discount more than the order itself.
  if (discount > orderAmount) {
    discount = orderAmount;
  }

  return round2(discount);
};

/**
 * Validate a coupon against an order amount. Throws ErrorResponse if the coupon
 * is missing, inactive, expired, over its usage limit, or the order is below
 * the minimum. Returns the coupon and the computed discount.
 */
export const validateCoupon = async (
  code: string,
  orderAmount: number
): Promise<CouponResult> => {
  const coupon = await Coupon.findOne({ code: code.toUpperCase() });

  if (!coupon || !coupon.isActive) {
    throw new ErrorResponse('Invalid coupon code', 404);
  }

  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    throw new ErrorResponse('This coupon has expired', 400);
  }

  if (coupon.usageLimit !== undefined && coupon.usedCount >= coupon.usageLimit) {
    throw new ErrorResponse('This coupon has reached its usage limit', 400);
  }

  if (orderAmount < coupon.minOrderAmount) {
    throw new ErrorResponse(
      `A minimum order of ${coupon.minOrderAmount} is required for this coupon`,
      400
    );
  }

  return { coupon, discount: computeDiscount(coupon, orderAmount) };
};

/**
 * Atomically increment a coupon's usage count. Called when an order that used
 * the coupon is successfully placed.
 */
export const incrementUsage = async (couponId: string): Promise<void> => {
  await Coupon.findByIdAndUpdate(couponId, { $inc: { usedCount: 1 } });
};

export const createCoupon = async (input: Partial<ICoupon>): Promise<ICoupon> => {
  const existing = await Coupon.findOne({ code: input.code?.toUpperCase() });
  if (existing) {
    throw new ErrorResponse('A coupon with this code already exists', 400);
  }
  return Coupon.create(input);
};

export const listCoupons = async (): Promise<ICoupon[]> => {
  return Coupon.find().sort({ createdAt: -1 });
};

export const deleteCoupon = async (couponId: string): Promise<void> => {
  const coupon = await Coupon.findByIdAndDelete(couponId);
  if (!coupon) {
    throw new ErrorResponse('Coupon not found', 404);
  }
};
