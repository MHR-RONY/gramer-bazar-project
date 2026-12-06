// Demonstrates: access and refresh token issue, hashed refresh token storage, rotation that rejects a reused token,
// email OTP verification, a non-leaking password reset and a one-time first-admin bootstrap with a race guard.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import User, { IUser } from '../models/User.js';
import { ErrorResponse } from '../middleware/errorHandler.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { generateOTP, generateResetToken, hashToken } from '../utils/tokenGenerator.js';
import { sendOTP, sendPasswordResetEmail } from './emailService.js';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
  isEmailVerified: boolean;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

const toPublicUser = (user: IUser): PublicUser => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone,
  isEmailVerified: user.isEmailVerified,
});

const issueTokens = async (user: IUser): Promise<AuthResult> => {
  const payload = { id: user._id.toString(), role: user.role };
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);

  // Store the hashed refresh token so a DB leak cannot reuse it.
  user.refreshToken = hashToken(refreshToken);
  await user.save({ validateBeforeSave: false });

  return { accessToken, refreshToken, user: toPublicUser(user) };
};

export const registerUser = async (input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}): Promise<{ user: PublicUser }> => {
  const existingUser = await User.findOne({ email: input.email });
  if (existingUser) {
    throw new ErrorResponse('User already exists', 400);
  }

  const otp = generateOTP();
  const otpExpire = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    phone: input.phone,
    emailVerificationToken: hashToken(otp),
    emailVerificationExpire: otpExpire,
  });

  await sendOTP(input.email, otp, input.name);

  return { user: toPublicUser(user) };
};

export const loginUser = async (
  email: string,
  password: string
): Promise<AuthResult> => {
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    throw new ErrorResponse('Invalid credentials', 401);
  }

  if (user.isBlocked) {
    throw new ErrorResponse('Your account has been suspended', 403);
  }

  const isPasswordMatch = await user.comparePassword(password);
  if (!isPasswordMatch) {
    throw new ErrorResponse('Invalid credentials', 401);
  }

  return issueTokens(user);
};

export const rotateRefreshToken = async (
  presentedToken: string | undefined
): Promise<AuthResult> => {
  if (!presentedToken) {
    throw new ErrorResponse('Invalid or expired authentication token', 401);
  }

  let decoded: { id: string; role: string };
  try {
    decoded = verifyRefreshToken(presentedToken);
  } catch (error) {
    throw new ErrorResponse('Invalid or expired authentication token', 401);
  }

  const user = await User.findById(decoded.id).select('+refreshToken');
  if (!user || !user.refreshToken) {
    throw new ErrorResponse('Invalid or expired authentication token', 401);
  }

  // The stored token is hashed; compare hashes. Mismatch means the token was
  // already rotated (possible reuse/theft) -> reject.
  if (user.refreshToken !== hashToken(presentedToken)) {
    throw new ErrorResponse('Invalid or expired authentication token', 401);
  }

  if (user.isBlocked) {
    throw new ErrorResponse('Your account has been suspended', 403);
  }

  return issueTokens(user);
};

export const logoutUser = async (userId: string | undefined): Promise<void> => {
  if (!userId) {
    return;
  }
  await User.findByIdAndUpdate(userId, { $unset: { refreshToken: 1 } });
};

export const verifyUserEmail = async (
  userId: string,
  otp: string
): Promise<AuthResult> => {
  const user = await User.findOne({
    _id: userId,
    emailVerificationToken: hashToken(otp),
    emailVerificationExpire: { $gt: new Date() },
  });

  if (!user) {
    throw new ErrorResponse('Invalid or expired OTP', 400);
  }

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpire = undefined;
  await user.save({ validateBeforeSave: false });

  // Completing verification logs the user in.
  return issueTokens(user);
};

export const resendVerificationOTP = async (userId: string): Promise<void> => {
  const user = await User.findById(userId);

  if (!user) {
    throw new ErrorResponse('User not found', 404);
  }

  if (user.isEmailVerified) {
    throw new ErrorResponse('Email already verified', 400);
  }

  const otp = generateOTP();
  user.emailVerificationToken = hashToken(otp);
  user.emailVerificationExpire = new Date(Date.now() + 10 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  await sendOTP(user.email, otp, user.name);
};

export const requestPasswordReset = async (email: string): Promise<void> => {
  const user = await User.findOne({ email });

  // Do not reveal whether the email exists; succeed silently either way.
  if (!user) {
    return;
  }

  const resetToken = generateResetToken();
  user.resetPasswordToken = hashToken(resetToken);
  user.resetPasswordExpire = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
  await user.save({ validateBeforeSave: false });

  await sendPasswordResetEmail(user.email, resetToken, user.name);
};

export const resetUserPassword = async (
  token: string,
  password: string
): Promise<void> => {
  const user = await User.findOne({
    resetPasswordToken: hashToken(token),
    resetPasswordExpire: { $gt: new Date() },
  });

  if (!user) {
    throw new ErrorResponse('Invalid or expired reset token', 400);
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  // Invalidate any existing session on password reset.
  user.refreshToken = undefined;
  await user.save();
};

/**
 * Whether any admin account exists yet. Used to gate the one-time
 * first-admin bootstrap flow.
 */
export const adminExists = async (): Promise<boolean> => {
  const count = await User.countDocuments({ role: 'admin' });
  return count > 0;
};

/**
 * Create the very first admin account. This is a one-time bootstrap: it is
 * hard-rejected the moment any admin already exists, so it can never be used
 * to mint additional admins or to take over an established install.
 *
 * The endpoint is also behind the strict auth rate limiter, which bounds the
 * narrow race window between the existence check and the insert.
 */
export const setupFirstAdmin = async (input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResult> => {
  if (await adminExists()) {
    throw new ErrorResponse('Admin setup is not available', 403);
  }

  const existingUser = await User.findOne({ email: input.email });
  if (existingUser) {
    throw new ErrorResponse('An account with this email already exists', 400);
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    role: 'admin',
    // The bootstrapping operator owns this mailbox; no OTP round-trip needed.
    isEmailVerified: true,
  });

  // Guard the race: if a concurrent request also created an admin, this one
  // is no longer the sole admin -> undo and reject.
  const adminCount = await User.countDocuments({ role: 'admin' });
  if (adminCount > 1) {
    await user.deleteOne();
    throw new ErrorResponse('Admin setup is not available', 403);
  }

  return issueTokens(user);
};

export const getUserById = async (userId: string): Promise<IUser | null> => {
  return User.findById(userId);
};

export const updateUserProfile = async (
  userId: string,
  updates: { name?: string; phone?: string }
): Promise<IUser | null> => {
  return User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  });
};
