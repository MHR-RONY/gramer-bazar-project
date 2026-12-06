// Demonstrates: dashboard aggregation (revenue, top products, low stock) and admin user management guards.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import User from '../models/User.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { ErrorResponse } from '../middleware/errorHandler.js';

export interface DashboardStats {
  counts: {
    orders: number;
    users: number;
    products: number;
    pendingOrders: number;
  };
  revenue: {
    total: number;
    paidOrders: number;
  };
  recentOrders: unknown[];
  topProducts: unknown[];
  lowStockProducts: unknown[];
}

/**
 * Aggregate dashboard metrics: counts, paid revenue, recent orders,
 * best-selling products, and low-stock alerts.
 */
export const getDashboardStats = async (): Promise<DashboardStats> => {
  const [orders, users, products, pendingOrders] = await Promise.all([
    Order.countDocuments(),
    User.countDocuments(),
    Product.countDocuments(),
    Order.countDocuments({ orderStatus: 'pending' }),
  ]);

  const revenueAgg = await Order.aggregate([
    { $match: { 'paymentInfo.status': 'completed' } },
    { $group: { _id: null, total: { $sum: '$totalPrice' }, count: { $sum: 1 } } },
  ]);

  const recentOrders = await Order.find()
    .populate('user', 'name email')
    .sort({ createdAt: -1 })
    .limit(10);

  const topProductsAgg = await Order.aggregate([
    { $unwind: '$orderItems' },
    {
      $group: {
        _id: '$orderItems.product',
        name: { $first: '$orderItems.name' },
        unitsSold: { $sum: '$orderItems.quantity' },
        revenue: { $sum: { $multiply: ['$orderItems.price', '$orderItems.quantity'] } },
      },
    },
    { $sort: { unitsSold: -1 } },
    { $limit: 5 },
  ]);

  const lowStockProducts = await Product.find({ stock: { $lte: 5 }, isActive: true })
    .select('name stock sku')
    .sort({ stock: 1 })
    .limit(10);

  return {
    counts: { orders, users, products, pendingOrders },
    revenue: {
      total: revenueAgg[0]?.total || 0,
      paidOrders: revenueAgg[0]?.count || 0,
    },
    recentOrders,
    topProducts: topProductsAgg,
    lowStockProducts,
  };
};

// ---- User management ----

export const listUsers = async (
  page: number,
  limit: number,
  search?: string
): Promise<{ users: unknown[]; total: number }> => {
  const query: Record<string, unknown> = {};
  if (search) {
    // search is already regex-escaped by the caller.
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(query)
      .select('-password -refreshToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(query),
  ]);
  return { users, total };
};

export const setUserBlocked = async (
  adminId: string,
  userId: string,
  blocked: boolean
): Promise<unknown> => {
  if (adminId === userId) {
    throw new ErrorResponse('You cannot block your own account', 400);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new ErrorResponse('User not found', 404);
  }
  if (user.role === 'admin') {
    throw new ErrorResponse('Admin accounts cannot be blocked', 400);
  }

  user.isBlocked = blocked;
  // Force re-authentication by clearing any active refresh token.
  if (blocked) {
    user.refreshToken = undefined;
  }
  await user.save({ validateBeforeSave: false });

  const { password, refreshToken, ...safe } = user.toObject();
  void password;
  void refreshToken;
  return safe;
};

export const deleteUser = async (adminId: string, userId: string): Promise<void> => {
  if (adminId === userId) {
    throw new ErrorResponse('You cannot delete your own account', 400);
  }
  const user = await User.findById(userId);
  if (!user) {
    throw new ErrorResponse('User not found', 404);
  }
  if (user.role === 'admin') {
    throw new ErrorResponse('Admin accounts cannot be deleted', 400);
  }
  await user.deleteOne();
};
