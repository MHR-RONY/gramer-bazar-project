// Demonstrates: routes hold no logic: one guard for the whole admin router, then validation and a controller per endpoint.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import express from 'express';
import {
  getDashboard,
  listOrders,
  updateOrderStatus,
  markOrderPaid,
  listUsers,
  blockUser,
  deleteUser,
  listCoupons,
  createCoupon,
  deleteCoupon,
} from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { validateObjectId } from '../utils/validators.js';
import { updateOrderStatusSchema } from '../validators/orderValidators.js';
import { createCouponSchema } from '../validators/couponValidators.js';

const router = express.Router();

// Every admin route requires a logged-in admin.
router.use(authenticate, requireRole('admin'));

// Dashboard
router.get('/dashboard', getDashboard);

// Orders
router.get('/orders', listOrders);
router.put(
  '/orders/:id/status',
  validateObjectId('id'),
  validate(updateOrderStatusSchema),
  updateOrderStatus
);
router.put('/orders/:id/paid', validateObjectId('id'), markOrderPaid);

// Users
router.get('/users', listUsers);
router.put('/users/:id/block', validateObjectId('id'), blockUser);
router.delete('/users/:id', validateObjectId('id'), deleteUser);

// Coupons
router.get('/coupons', listCoupons);
router.post('/coupons', validate(createCouponSchema), createCoupon);
router.delete('/coupons/:id', validateObjectId('id'), deleteCoupon);

export default router;
