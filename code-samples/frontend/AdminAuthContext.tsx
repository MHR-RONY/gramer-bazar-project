// Demonstrates: admin session handling: a non-admin account never gets an admin session, and the session is restored from the refresh cookie.
// Copied from the production source with only this header added.

/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setAccessToken, ApiError } from "@/lib/apiClient";

export interface AdminUser {
	id: string;
	name: string;
	email: string;
	role: string;
}

interface AdminAuthContextValue {
	admin: AdminUser | null;
	isAdmin: boolean;
	loading: boolean;
	login: (email: string, password: string) => Promise<void>;
	logout: () => Promise<void>;
	adminExists: () => Promise<boolean>;
	setupAdmin: (input: SetupAdminInput) => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

interface LoginResponse {
	accessToken: string;
	user: AdminUser;
}

export interface SetupAdminInput {
	name: string;
	email: string;
	password: string;
	confirmPassword: string;
}

export const AdminAuthProvider = ({ children }: { children: React.ReactNode }) => {
	const [admin, setAdmin] = useState<AdminUser | null>(null);
	const [loading, setLoading] = useState(true);

	const login = useCallback(async (email: string, password: string) => {
		const data = await api.post<LoginResponse>("/auth/login", { email, password });
		if (data.user.role !== "admin") {
			// Not an admin: do not establish an admin session.
			setAccessToken(null);
			throw new ApiError("This account does not have admin access", 403);
		}
		setAccessToken(data.accessToken);
		setAdmin(data.user);
	}, []);

	const logout = useCallback(async () => {
		try {
			await api.post("/auth/logout");
		} catch {
			// clear local state regardless
		}
		setAccessToken(null);
		setAdmin(null);
	}, []);

	const adminExists = useCallback(async (): Promise<boolean> => {
		const data = await api.get<{ exists: boolean }>("/auth/admin-exists");
		return data.exists;
	}, []);

	const setupAdmin = useCallback(async (input: SetupAdminInput) => {
		const data = await api.post<LoginResponse>("/auth/setup-admin", input);
		if (data.user.role !== "admin") {
			setAccessToken(null);
			throw new ApiError("Admin setup failed", 500);
		}
		setAccessToken(data.accessToken);
		setAdmin(data.user);
	}, []);

	// Bootstrap: a valid refresh cookie + admin role re-establishes the session.
	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const refreshed = await api.refreshAccessToken();
				if (refreshed && !cancelled) {
					const data = await api.get<{ user: AdminUser }>("/auth/me");
					if (!cancelled && data.user.role === "admin") {
						setAdmin(data.user);
					}
				}
			} catch {
				// no admin session
			} finally {
				if (!cancelled) setLoading(false);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	return (
		<AdminAuthContext.Provider value={{ admin, isAdmin: !!admin, loading, login, logout, adminExists, setupAdmin }}>
			{children}
		</AdminAuthContext.Provider>
	);
};

export const useAdminAuth = (): AdminAuthContextValue => {
	const ctx = useContext(AdminAuthContext);
	if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
	return ctx;
};
