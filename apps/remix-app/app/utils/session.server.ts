import { createCookieSessionStorage, redirect } from "@remix-run/node";

const sessionSecret = process.env.SESSION_SECRET || "default-secret-change-in-production";

const { getSession, commitSession, destroySession } = createCookieSessionStorage({
    cookie: {
        name: "conductor_session",
        secure: process.env.NODE_ENV === "production",
        secrets: [sessionSecret],
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7, // 7 days
        httpOnly: true,
    },
});

export async function createUserSession(accessToken: string, refreshToken: string, redirectTo: string) {
    const session = await getSession();
    session.set("accessToken", accessToken);
    session.set("refreshToken", refreshToken);

    return redirect(redirectTo, {
        headers: {
            "Set-Cookie": await commitSession(session),
        },
    });
}

export async function getUserSession(request: Request) {
    const session = await getSession(request.headers.get("Cookie"));
    return {
        accessToken: session.get("accessToken"),
        refreshToken: session.get("refreshToken"),
    };
}

export async function requireUserSession(request: Request) {
    const { accessToken } = await getUserSession(request);

    if (!accessToken) {
        throw redirect("/login");
    }

    return accessToken;
}

export async function logout(request: Request) {
    const session = await getSession(request.headers.get("Cookie"));

    return redirect("/login", {
        headers: {
            "Set-Cookie": await destroySession(session),
        },
    });
}

export { getSession, commitSession, destroySession };
