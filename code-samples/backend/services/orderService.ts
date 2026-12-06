// Demonstrates: order placement with server-side pricing (client prices are ignored), atomic stock
// reservation with rollback, coupon recomputation, a guarded order status machine and stock restore on cancel.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import Order, { IOrder } from '../models/Order.js';
import Product from '../models/Product.js';
import Cart from '../models/Cart.js';
import User from '../models/User.js';
import { ErrorResponse } from '../middleware/errorHandler.js';
import { isValidObjectId } from '../utils/validators.js';
import { validateCoupon, incrementUsage } from './couponService.js';
import { sendOrderConfirmation } from './emailService.js';

interface RequestedItem {
  product: string;
  quantity: number;
}

interface PlaceOrderInput {
  userId: string;
  items?: RequestedItem[];
  shippingAddress: IOrder['shippingAddress'];
  paymentMethod: string;
  couponCode?: string;
  shippingPrice?: number;
  taxPrice?: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

const ALLOWED_PAYMENT_METHODS = ['cod', 'sslcommerz'];

// Permitted forward transitions for order status. Cancellation is handled
// separately and only from non-terminal states.
const STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

/**
 * Atomically decrement stock for each item. Uses a conditional update so two
 * concurrent orders cannot oversell. If any decrement fails, all prior
 * decrements in this call are rolled back before throwing.
 */
const decrementStock = async (
  items: Array<{ product: string; quantity: number; name: string }>
): Promise<void> => {
  const applied: Array<{ product: string; quantity: number }> = [];

  for (const item of items) {
    const updated = await Product.findOneAndUpdate(
      { _id: item.product, stock: { $gte: item.quantity }, isActive: true },
      { $inc: { stock: -item.quantity } },
      { new: true }
    );

    if (!updated) {
      // Roll back everything already decremented.
      for (const done of applied) {
        await Product.findByIdAndUpdate(done.product, {
          $inc: { stock: done.quantity },
        });
      }
      throw new ErrorResponse(`Insufficient stock for ${item.name}`, 400);
    }

    applied.push({ product: item.product, quantity: item.quantity });
  }
};

const restoreStock = async (order: IOrder): Promise<void> => {
  for (const item of order.orderItems) {
    await Product.findByIdAndUpdate(item.product, {
      $inc: { stock: item.quantity },
    });
  }
};

export const placeOrder = async (input: PlaceOrderInput): Promise<IOrder> => {
  if (!ALLOWED_PAYMENT_METHODS.includes(input.paymentMethod)) {
    throw new ErrorResponse('Unsupported payment method', 400);
  }

  // Resolve the line items: explicit items if provided, otherwise the cart.
  let requested: RequestedItem[];
  if (input.items && input.items.length > 0) {
    requested = input.items;
  } else {
    const cart = await Cart.findOne({ user: input.userId });
    if (!cart || cart.items.length === 0) {
      throw new ErrorResponse('Your cart is empty', 400);
    }
    requested = cart.items.map((i) => ({
      product: i.product.toString(),
      quantity: i.quantity,
    }));
  }

  // Load products and build priced order items from server-side data only.
  // Never trust client-supplied prices.
  const orderItems = [];
  for (const item of requested) {
    if (!isValidObjectId(item.product)) {
      throw new ErrorResponse('Invalid product in order', 400);
    }
    const product = await Product.findById(item.product);
    if (!product || !product.isActive) {
      throw new ErrorResponse('A product in your order is no longer available', 400);
    }
    const unitPrice = product.discountPrice ?? product.price;
    orderItems.push({
      product: product._id,
      name: product.name,
      quantity: item.quantity,
      price: unitPrice,
      image: product.images?.[0]?.url || '',
    });
  }

  const itemsPrice = round2(
    orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0)
  );

  // Apply coupon (server recomputes the discount; client value is ignored).
  let couponDiscount = 0;
  let couponId: string | undefined;
  let couponCode: string | undefined;
  if (input.couponCode) {
    const { coupon, discount } = await validateCoupon(input.couponCode, itemsPrice);
    couponDiscount = discount;
    couponId = coupon._id.toString();
    couponCode = coupon.code;
  }

  const shippingPrice = round2(input.shippingPrice || 0);
  const taxPrice = round2(input.taxPrice || 0);
  const totalPrice = round2(
    Math.max(0, itemsPrice - couponDiscount) + shippingPrice + taxPrice
  );

  // Reserve stock atomically before creating the order.
  await decrementStock(
    orderItems.map((i) => ({
      product: i.product.toString(),
      quantity: i.quantity,
      name: i.name,
    }))
  );

  let order: IOrder;
  try {
    order = await Order.create({
      user: input.userId,
      orderItems,
      shippingAddress: input.shippingAddress,
      paymentInfo: {
        method: input.paymentMethod,
        status: 'pending',
      },
      itemsPrice,
      taxPrice,
      shippingPrice,
      couponCode,
      couponDiscount,
      totalPrice,
      orderStatus: 'pending',
    });
  } catch (error) {
    // Order creation failed after stock was reserved: give it back.
    await Promise.all(
      orderItems.map((i) =>
        Product.findByIdAndUpdate(i.product, { $inc: { stock: i.quantity } })
      )
    );
    throw error;
  }

  if (couponId) {
    await incrementUsage(couponId);
  }

  // Clear the user's cart now that the order is placed.
  await Cart.findOneAndUpdate({ user: input.userId }, { $set: { items: [] } });

  // Best-effort confirmation email; never fail the order on email error.
  try {
    const user = await User.findById(input.userId);
    if (user) {
      await sendOrderConfirmation(
        user.email,
        { orderId: order._id.toString(), totalPrice: order.totalPrice },
        user.name
      );
    }
  } catch (error) {
    console.error('Order confirmation email failed:', error);
  }

  return order;
};

export const listUserOrders = async (
  userId: string,
  page: number,
  limit: number
): Promise<{ orders: IOrder[]; total: number }> => {
  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find({ user: userId }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments({ user: userId }),
  ]);
  return { orders, total };
};

export const getUserOrder = async (
  userId: string,
  orderId: string
): Promise<IOrder> => {
  const order = await Order.findById(orderId).populate(
    'orderItems.product',
    'name slug images'
  );
  if (!order) {
    throw new ErrorResponse('Order not found', 404);
  }
  // A user may only view their own order.
  if (order.user.toString() !== userId) {
    throw new ErrorResponse('Order not found', 404);
  }
  return order;
};

export const cancelOrder = async (
  userId: string,
  orderId: string
): Promise<IOrder> => {
  const order = await Order.findById(orderId);
  if (!order || order.user.toString() !== userId) {
    throw new ErrorResponse('Order not found', 404);
  }

  if (order.orderStatus !== 'pending') {
    throw new ErrorResponse('Only pending orders can be cancelled', 400);
  }

  await restoreStock(order);

  order.orderStatus = 'cancelled';
  order.cancelledAt = new Date();
  await order.save();
  return order;
};

// ---- Admin operations ----

export const listAllOrders = async (
  page: number,
  limit: number,
  filters: { status?: string; paymentStatus?: string }
): Promise<{ orders: IOrder[]; total: number }> => {
  const query: Record<string, unknown> = {};
  if (filters.status) {
    query.orderStatus = filters.status;
  }
  if (filters.paymentStatus) {
    query['paymentInfo.status'] = filters.paymentStatus;
  }

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find(query)
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(query),
  ]);
  return { orders, total };
};

export const updateOrderStatus = async (
  orderId: string,
  nextStatus: string
): Promise<IOrder> => {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new ErrorResponse('Order not found', 404);
  }

  const allowed = STATUS_TRANSITIONS[order.orderStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new ErrorResponse(
      `Cannot change order status from ${order.orderStatus} to ${nextStatus}`,
      400
    );
  }

  // Admin-driven cancellation restores stock.
  if (nextStatus === 'cancelled') {
    await restoreStock(order);
    order.cancelledAt = new Date();
  }

  if (nextStatus === 'delivered') {
    order.deliveredAt = new Date();
    // Cash on delivery is considered paid once delivered.
    if (order.paymentInfo.method === 'cod' && order.paymentInfo.status === 'pending') {
      order.paymentInfo.status = 'completed';
      order.paymentInfo.paidAt = new Date();
    }
  }

  order.orderStatus = nextStatus as IOrder['orderStatus'];
  await order.save();
  return order;
};

export const markOrderPaid = async (
  orderId: string,
  transactionId?: string
): Promise<IOrder> => {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new ErrorResponse('Order not found', 404);
  }
  if (order.paymentInfo.status === 'completed') {
    throw new ErrorResponse('Order is already marked as paid', 400);
  }

  order.paymentInfo.status = 'completed';
  order.paymentInfo.paidAt = new Date();
  if (transactionId) {
    order.paymentInfo.transactionId = transactionId;
  }
  await order.save();
  return order;
};
