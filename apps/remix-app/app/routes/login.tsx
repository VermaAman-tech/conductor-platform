import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { Form, Link, useActionData, useNavigation, useSearchParams } from "@remix-run/react";
import { json, redirect } from "@remix-run/node";
import { useState } from "react";
import { createUserSession } from "~/utils/session.server";

export const meta: MetaFunction = () => {
    return [{ title: "Login - Conductor" }];
};

export async function action({ request }: ActionFunctionArgs) {
    const formData = await request.formData();
    const email = formData.get("email");
    const password = formData.get("password");
    console.log("Attempting login for:", email);

    const API_URL = "http://127.0.0.1:4005";

    try {
        const response = await fetch(`${API_URL}/api/v1/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
        });

        if (!response.ok) {
            console.error("Login failed with status:", response.status);
            try {
                const errorData = await response.json();
                console.error("Login error details:", errorData);
                return json({ error: errorData.error || "Invalid email or password" }, { status: response.status });
            } catch (e) {
                const text = await response.text();
                console.error("Login error text:", text);
                return json({ error: "Server returned an error" }, { status: response.status });
            }
        }

        const data = await response.json();

        // Create session and redirect to dashboard
        return createUserSession(data.accessToken, data.refreshToken, "/dashboard");
    } catch (error) {
        console.error("Login network/unexpected error:", error);
        return json({ error: "Network error. Connectivity issue with backend." }, { status: 500 });
    }
}

export default function Login() {
    const actionData = useActionData<typeof action>();
    const navigation = useNavigation();
    const [searchParams] = useSearchParams();
    const isSubmitting = navigation.state === "submitting";
    const [showPassword, setShowPassword] = useState(false);
    const registered = searchParams.get("registered");

    return (
        <div className="min-h-screen flex items-center justify-center px-4 py-12">
            <div className="max-w-md w-full animate-fade-in">
                {/* Logo */}
                <div className="text-center mb-8">
                    <Link to="/" className="inline-block">
                        <h1 className="text-5xl font-bold bg-gradient-to-r from-primary-400 to-secondary-500 bg-clip-text text-transparent">
                            Conductor
                        </h1>
                    </Link>
                    <p className="text-gray-400 mt-2">Welcome back!</p>
                </div>

                {/* Success Message */}
                {registered && (
                    <div className="mb-6 bg-green-500/20 border border-green-500/50 text-green-200 px-4 py-3 rounded-lg text-sm">
                        ✓ Account created successfully! Please sign in.
                    </div>
                )}

                {/* Login Form */}
                <div className="card">
                    <Form method="post" className="space-y-6">
                        {/* Email Field */}
                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-gray-300 mb-2">
                                Email Address
                            </label>
                            <input
                                type="email"
                                id="email"
                                name="email"
                                required
                                className="input-field"
                                placeholder="you@example.com"
                                autoFocus
                            />
                        </div>

                        {/* Password Field */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label htmlFor="password" className="block text-sm font-medium text-gray-300">
                                    Password
                                </label>
                                <a href="#" className="text-sm text-primary-400 hover:text-primary-300">
                                    Forgot password?
                                </a>
                            </div>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    id="password"
                                    name="password"
                                    required
                                    className="input-field pr-12"
                                    placeholder="••••••••"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                                >
                                    {showPassword ? "👁️" : "👁️‍🗨️"}
                                </button>
                            </div>
                        </div>

                        {/* Remember Me */}
                        <div className="flex items-center">
                            <input
                                type="checkbox"
                                id="remember"
                                name="remember"
                                className="w-4 h-4 rounded border-gray-600 bg-dark-200 text-primary-500 focus:ring-primary-500"
                            />
                            <label htmlFor="remember" className="ml-2 text-sm text-gray-300">
                                Remember me
                            </label>
                        </div>

                        {/* Error Message */}
                        {actionData?.error && (
                            <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg text-sm">
                                {actionData.error}
                            </div>
                        )}

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isSubmitting ? (
                                <span className="flex items-center justify-center gap-2">
                                    <span className="animate-spin">⏳</span>
                                    Signing in...
                                </span>
                            ) : (
                                "Sign In"
                            )}
                        </button>
                    </Form>

                    {/* Divider */}
                    <div className="mt-6 text-center">
                        <p className="text-gray-400 text-sm">
                            Don't have an account?{" "}
                            <Link to="/register" className="text-primary-400 hover:text-primary-300 font-medium">
                                Create one now
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
