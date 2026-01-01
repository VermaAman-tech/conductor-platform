import type { LoaderFunctionArgs, MetaFunction, ActionFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, Link, Form } from "@remix-run/react";
import { requireUserSession, logout, getUserSession } from "~/utils/session.server";
import { useState, useEffect } from "react";
import { useAuthToken } from "~/hooks/useAuthToken";

export const meta: MetaFunction = () => {
    return [{ title: "Dashboard - Conductor" }];
};

export async function loader({ request }: LoaderFunctionArgs) {
    const accessToken = await requireUserSession(request);
    const { refreshToken } = await getUserSession(request);

    // Fetch user's workspaces
    const API_URL = process.env.API_URL || "http://127.0.0.1:4005";
    
    try {
        const response = await fetch(`${API_URL}/api/v1/workspaces`, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            console.error("Failed to fetch workspaces:", response.status);
            return json({ workspaces: [], accessToken, refreshToken });
        }

        const data = await response.json();
        return json({ workspaces: data.workspaces || [], accessToken, refreshToken });
    } catch (error) {
        console.error("Error fetching workspaces:", error);
        return json({ workspaces: [], accessToken, refreshToken });
    }
}

export async function action({ request }: ActionFunctionArgs) {
    return await logout(request);
}

export default function Dashboard() {
    const { workspaces, accessToken, refreshToken } = useLoaderData<typeof loader>();
    const [showCreateModal, setShowCreateModal] = useState(false);
    
    // Sync tokens to localStorage for client-side API calls
    useAuthToken(accessToken, refreshToken);

    return (
        <div className="min-h-screen">
            {/* Navigation */}
            <nav className="glass border-b border-white/10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-8">
                            <Link to="/dashboard" className="text-2xl font-bold bg-gradient-to-r from-primary-400 to-secondary-500 bg-clip-text text-transparent">
                                Conductor
                            </Link>
                            <div className="hidden md:flex items-center gap-4">
                                <Link to="/dashboard" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg hover:bg-white/10 transition-all">
                                    Workspaces
                                </Link>
                                <Link to="/dashboard/documents" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg hover:bg-white/10 transition-all">
                                    Documents
                                </Link>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <button className="text-gray-300 hover:text-white p-2 rounded-lg hover:bg-white/10">
                                🔔
                            </button>
                            <Form method="post">
                                <button type="submit" className="btn-secondary text-sm">
                                    Logout
                                </button>
                            </Form>
                        </div>
                    </div>
                </div>
            </nav>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Header */}
                <div className="mb-8 flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold mb-2">Your Workspaces</h1>
                        <p className="text-gray-400">Collaborate with your team in real-time</p>
                    </div>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="btn-primary"
                    >
                        + New Workspace
                    </button>
                </div>

                {/* Workspaces Grid */}
                {workspaces.length === 0 ? (
                    <div className="card text-center py-12">
                        <div className="text-6xl mb-4">🚀</div>
                        <h3 className="text-xl font-semibold mb-2">No workspaces yet</h3>
                        <p className="text-gray-400 mb-6">Create your first workspace to get started</p>
                        <button onClick={() => setShowCreateModal(true)} className="btn-primary">
                            Create Workspace
                        </button>
                    </div>
                ) : (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {workspaces.map((workspace: any) => (
                            <Link
                                key={workspace.id}
                                to={`/workspace/${workspace.id}`}
                                className="card hover:scale-105 hover:shadow-glow transition-all duration-300 group"
                            >
                                <div className="flex items-start justify-between mb-4">
                                    <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-primary-500 to-secondary-500 flex items-center justify-center text-2xl">
                                        {workspace.name[0]}
                                    </div>
                                    <span className="text-xs text-gray-500">
                                        {workspace.members?.length || 0} members
                                    </span>
                                </div>
                                <h3 className="text-lg font-semibold mb-2 group-hover:text-primary-400 transition-colors">
                                    {workspace.name}
                                </h3>
                                <p className="text-sm text-gray-400">
                                    {workspace._count?.documents || 0} documents · {workspace._count?.liveSessions || 0} sessions
                                </p>
                            </Link>
                        ))}
                    </div>
                )}

                {/* Create Workspace Modal */}
                {showCreateModal && (
                    <CreateWorkspaceModal onClose={() => setShowCreateModal(false)} />
                )}
            </main>
        </div>
    );
}

function CreateWorkspaceModal({ onClose }: { onClose: () => void }) {
    const [name, setName] = useState("");
    const [slug, setSlug] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleNameChange = (value: string) => {
        setName(value);
        setSlug(value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        if (!name.trim() || !slug.trim()) {
            setError("Name and slug are required");
            return;
        }

        setLoading(true);
        setError("");

        try {
            const API_URL = "http://127.0.0.1:4005";
            const token = localStorage.getItem("accessToken");

            if (!token) {
                setError("Authentication token not found. Please log in again.");
                setLoading(false);
                return;
            }

            const response = await fetch(`${API_URL}/api/v1/workspaces`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`,
                },
                body: JSON.stringify({ name, slug }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                setError(errorData.error || "Failed to create workspace");
                setLoading(false);
                return;
            }

            // Success - reload page to show new workspace
            window.location.reload();
        } catch (err: any) {
            console.error("Error creating workspace:", err);
            setError(err.message || "Failed to create workspace");
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
            <div className="card max-w-md w-full animate-slide-up">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold">Create Workspace</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl">
                        ×
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                            Workspace Name
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => handleNameChange(e.target.value)}
                            className="input-field"
                            placeholder="My Awesome Project"
                            required
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                            URL Slug
                        </label>
                        <input
                            type="text"
                            value={slug}
                            onChange={(e) => setSlug(e.target.value)}
                            className="input-field"
                            placeholder="my-awesome-project"
                            pattern="[a-z0-9-]+"
                            required
                        />
                        <p className="text-xs text-gray-500 mt-1">
                            conductor.app/{slug}
                        </p>
                    </div>

                    {error && (
                        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-sm text-red-400">
                            {error}
                        </div>
                    )}

                    <div className="flex gap-3 pt-4">
                        <button type="button" onClick={onClose} disabled={loading} className="btn-secondary flex-1 disabled:opacity-50 disabled:cursor-not-allowed">
                            Cancel
                        </button>
                        <button type="submit" disabled={loading} className="btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed">
                            {loading ? "Creating..." : "Create"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
