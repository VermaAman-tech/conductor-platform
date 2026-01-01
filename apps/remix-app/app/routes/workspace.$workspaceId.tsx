import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, Link, useParams } from "@remix-run/react";
import { requireUserSession, getUserSession } from "~/utils/session.server";
import { useAuthToken } from "~/hooks/useAuthToken";
import { useState, useEffect, useRef } from "react";

export const meta: MetaFunction = ({ data }) => {
    return [{ title: `${data?.workspace?.name || "Workspace"} - Conductor` }];
};

export async function loader({ request, params }: LoaderFunctionArgs) {
    const { workspaceId } = params;
    const accessToken = await requireUserSession(request);
    const { refreshToken } = await getUserSession(request);

    if (!workspaceId) {
        throw new Response("Workspace not found", { status: 404 });
    }

    const API_URL = "http://127.0.0.1:4005";

    try {
        const response = await fetch(`${API_URL}/api/v1/workspaces/${workspaceId}`, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            throw new Response("Workspace not found", { status: 404 });
        }

        const data = await response.json();
        return json({ workspace: data.workspace, accessToken, refreshToken });
    } catch (error) {
        console.error("Error fetching workspace:", error);
        throw new Response("Failed to load workspace", { status: 500 });
    }
}

export default function WorkspacePage() {
    const { workspace, accessToken, refreshToken } = useLoaderData<typeof loader>();
    const { workspaceId } = useParams();

    // Sync tokens to localStorage for client-side API calls
    useAuthToken(accessToken, refreshToken);

    // Invite modal state
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [inviteEmail, setInviteEmail] = useState("");
    const [inviteRole, setInviteRole] = useState("member");
    const [inviteError, setInviteError] = useState("");
    const [inviteLoading, setInviteLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [searchLoading, setSearchLoading] = useState(false);

    // Live session / realtime
    const [currentSession, setCurrentSession] = useState<any>(null);
    const [sessionsList, setSessionsList] = useState<any[]>([]);
    const [chatMessages, setChatMessages] = useState<any[]>([]);
    const [chatInput, setChatInput] = useState("");
    const socketRef = useRef<any>(null);
    const messagesRef = useRef<HTMLDivElement | null>(null);

    const API_URL = "http://127.0.0.1:4005";
    const WS_URL = "http://127.0.0.1:4001";

    // Connect + join helper (shared by Start and Join)
    const connectAndJoin = async (session: any) => {
        setCurrentSession(session);

        if (typeof window === 'undefined') return;

        try {
            const { io } = await import('socket.io-client');
            const token = localStorage.getItem('accessToken');
            if (!token) {
                console.warn('No access token available for socket auth');
            }
            const socket = io(WS_URL, { auth: { token } });
            socketRef.current = socket;

            socket.on('connect', async () => {
                socket.emit('join-room', session.id);

                // fetch history
                try {
                    const t = localStorage.getItem('accessToken');
                    const resp = await fetch(`${API_URL}/api/v1/sessions/${session.id}/messages`, {
                        headers: { Authorization: `Bearer ${t}` }
                    });
                    if (resp.ok) {
                        const body = await resp.json();
                        const msgs = (body.messages || []).map((m: any) => ({
                            id: m.id,
                            userId: m.userId,
                            user: m.user,
                            message: m.content || m.message || m.body || '',
                            metadata: m.meta || m.metadata || null,
                            timestamp: m.createdAt || m.timestamp
                        }));
                        setChatMessages(msgs || []);
                    }
                } catch (err) {
                    console.warn('Failed to fetch session messages', err);
                }
            });

            socket.on('connect_error', (err: any) => {
                console.error('Socket connect error:', err);
            });

            socket.on('disconnect', (reason: any) => {
                console.warn('Socket disconnected:', reason);
            });

            socket.on('message', (msg: any) => {
                const normalized = {
                    id: msg.id,
                    userId: msg.userId,
                    user: msg.user || null,
                    message: msg.message || msg.content || '',
                    metadata: msg.metadata || msg.meta || null,
                    timestamp: msg.timestamp || msg.createdAt || new Date().toISOString()
                };
                // Replace optimistic message if present
                setChatMessages((s) => {
                    const idx = s.findIndex((x) => x.id && String(x.id).startsWith('temp-') && x.message === normalized.message && (x.userId === 'me' || !x.userId));
                    if (idx !== -1) {
                        const next = s.slice();
                        next[idx] = normalized;
                        return next;
                    }
                    return [...s, normalized];
                });
            });

            // cleanup on unload
            window.addEventListener('beforeunload', () => {
                try { socket.disconnect(); } catch (e) {}
            });
        } catch (err) {
            console.error('Failed to init socket', err);
        }
    };

    // Fetch sessions for this workspace
    useEffect(() => {
        if (!workspaceId) return;
        (async () => {
            try {
                const token = localStorage.getItem('accessToken');
                const res = await fetch(`${API_URL}/api/v1/sessions?workspaceId=${workspaceId}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (res.ok) {
                    const body = await res.json();
                    setSessionsList(body.sessions || []);
                }
            } catch (err) {
                console.warn('Failed to load sessions', err);
            }
        })();
    }, [workspaceId]);

    // Send message helper with optimistic UI
    const sendMessage = () => {
        const text = (chatInput || '').trim();
        if (!text || !currentSession) return;

        // optimistic append
        const optimistic = {
            id: `temp-${Date.now()}`,
            userId: 'me',
            user: { name: 'You' },
            message: text,
            timestamp: new Date().toISOString()
        };
        setChatMessages((s) => [...s, optimistic]);

        try {
            if (socketRef.current) {
                socketRef.current.emit('room-message', { roomId: currentSession.id, message: text });
            }
        } catch (err) {
            console.warn('Emit failed', err);
        }

        setChatInput('');
    };

    // Auto-scroll to bottom when messages change
    useEffect(() => {
        try {
            if (messagesRef.current) {
                messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
            }
        } catch (e) {}
    }, [chatMessages]);

    // Close session
    const closeSession = async () => {
        if (!currentSession) return;
        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch(`${API_URL}/api/v1/sessions/${currentSession.id}/close`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            });
            const body = await res.json();
            if (res.ok && body.success) {
                // disconnect socket and refresh sessions
                try { socketRef.current?.disconnect(); } catch (e) {}
                setCurrentSession(null);
                // refresh list
                const sessionsRes = await fetch(`${API_URL}/api/v1/sessions?workspaceId=${workspaceId}`, { headers: { Authorization: `Bearer ${token}` } });
                if (sessionsRes.ok) {
                    const body = await sessionsRes.json();
                    setSessionsList(body.sessions || []);
                }
                alert('Session closed');
            }
        } catch (err) {
            console.warn('Failed to close session', err);
        }
    };

    if (!workspace) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold mb-4">Workspace not found</h1>
                    <Link to="/dashboard" className="btn-primary">
                        Back to Dashboard
                    </Link>
                </div>
            </div>
        );
    }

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
                                <Link to="/dashboard" className="text-gray-400 hover:text-white px-3 py-2 rounded-lg hover:bg-white/10 transition-all">
                                    ← Back to Workspaces
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </nav>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                {/* Header */}
                <div className="mb-8">
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-16 h-16 rounded-lg bg-gradient-to-br from-primary-500 to-secondary-500 flex items-center justify-center text-4xl">
                            {workspace.name[0]}
                        </div>
                        <div>
                            <h1 className="text-4xl font-bold">{workspace.name}</h1>
                            <p className="text-gray-400 text-lg">
                                {workspace._count?.documents || 0} documents · {workspace._count?.liveSessions || 0} active sessions
                            </p>
                        </div>
                    </div>
                </div>

                {/* Stats */}
                <div className="grid md:grid-cols-3 gap-6 mb-12">
                    <div className="card">
                        <h3 className="text-gray-400 text-sm font-medium mb-2">Members</h3>
                        <p className="text-3xl font-bold">{workspace.members?.length || 0}</p>
                    </div>
                    <div className="card">
                        <h3 className="text-gray-400 text-sm font-medium mb-2">Documents</h3>
                        <p className="text-3xl font-bold">{workspace._count?.documents || 0}</p>
                    </div>
                    <div className="card">
                        <h3 className="text-gray-400 text-sm font-medium mb-2">Active Sessions</h3>
                        <p className="text-3xl font-bold">{workspace._count?.liveSessions || 0}</p>
                    </div>
                </div>

                {/* Members Section */}
                <div className="mb-12">
                    <h2 className="text-2xl font-bold mb-6">Team Members</h2>
                    <div className="mb-4 flex gap-3">
                        <button onClick={() => setShowInviteModal(true)} className="btn-secondary">Invite Member</button>
                        <button onClick={async () => {
                            // Start a live session via API
                            try {
                                const token = localStorage.getItem('accessToken');
                                const res = await fetch(`${API_URL}/api/v1/sessions`, {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json',
                                        'Authorization': `Bearer ${token}`
                                    },
                                    body: JSON.stringify({ workspaceId, topic: 'Live session' })
                                });

                                if (!res.ok) throw new Error('Failed to create session');
                                const body = await res.json();
                                const session = body.session;

                                // Refresh sessions list to show the new session
                                const sessionsRes = await fetch(`${API_URL}/api/v1/sessions?workspaceId=${workspaceId}`, {
                                    headers: { Authorization: `Bearer ${token}` }
                                });
                                if (sessionsRes.ok) {
                                    const sessionsBody = await sessionsRes.json();
                                    setSessionsList(sessionsBody.sessions || []);
                                }

                                // Connect and join the new session
                                await connectAndJoin(session);
                            } catch (err: any) {
                                console.error('Error starting session', err);
                            }
                        }} className="btn-primary">Start Live Session</button>
                    </div>
                    <div className="card">
                        {/* Active Sessions */}
                        <div className="mb-6">
                            <h3 className="font-medium text-sm text-gray-400 mb-3">Active Sessions ({sessionsList.length})</h3>
                            {sessionsList.length > 0 ? (
                                <div className="space-y-2">
                                    {sessionsList.map((s) => (
                                        <div key={s.id} className="flex items-center justify-between p-3 rounded hover:bg-white/5 border border-white/10">
                                            <div>
                                                <div className="font-medium">{s.topic || 'Live session'}</div>
                                                <div className="text-xs text-gray-400">Started: {new Date(s.startedAt).toLocaleString()}</div>
                                            </div>
                                            <button className="btn-secondary text-sm" onClick={() => { connectAndJoin(s); }}>Join</button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-sm text-gray-400">No active sessions. Start one above to collaborate.</div>
                            )}
                        </div>

                        {/* Team Members */}
                        <div>
                            <h3 className="font-medium text-sm text-gray-400 mb-3">Team Members</h3>
                            {workspace.members && workspace.members.length > 0 ? (
                                <div className="space-y-4">
                                    {workspace.members.map((member: any) => (
                                        <div key={member.user.id} className="flex items-center justify-between p-4 hover:bg-white/5 rounded-lg transition-colors">
                                            <div className="flex items-center gap-3">
                                                {member.user.avatar ? (
                                                    <img src={member.user.avatar} alt={member.user.name} className="w-10 h-10 rounded-full" />
                                                ) : (
                                                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-secondary-500 flex items-center justify-center text-sm font-bold">
                                                        {member.user.name?.[0] || member.user.email?.[0]}
                                                    </div>
                                                )}
                                                <div>
                                                    <p className="font-medium">{member.user.name || member.user.email}</p>
                                                    <p className="text-sm text-gray-400">{member.user.email}</p>
                                                </div>
                                            </div>
                                            <span className="px-3 py-1 bg-primary-500/20 text-primary-300 rounded-full text-sm capitalize">
                                                {member.role}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-gray-400">No members yet</p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Invite Modal */}
                {showInviteModal && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                        <div className="card max-w-md w-full">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-lg font-bold">Invite Member</h3>
                                <button onClick={() => setShowInviteModal(false)}>×</button>
                            </div>
                            {inviteError && <div className="text-sm text-red-400 mb-2">{inviteError}</div>}
                            <form onSubmit={async (e) => {
                                e.preventDefault();
                                setInviteLoading(true);
                                setInviteError("");
                                try {
                                    const token = localStorage.getItem('accessToken');
                                    const res = await fetch(`${API_URL}/api/v1/workspaces/${workspaceId}/members`, {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'Authorization': `Bearer ${token}`
                                        },
                                        body: JSON.stringify({ email: inviteEmail, role: inviteRole })
                                    });

                                    if (!res.ok) {
                                        const err = await res.json();
                                        setInviteError(err.error || 'Failed to invite');
                                        setInviteLoading(false);
                                        return;
                                    }

                                    // success: reload page to show new member
                                    window.location.reload();
                                } catch (err: any) {
                                    setInviteError(err.message || 'Failed to invite');
                                    setInviteLoading(false);
                                }
                            }}>
                                <div className="space-y-3">
                                    <div>
                                        <input className="input-field" placeholder="Search users by name or email" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                                        <div className="flex gap-2 mt-2">
                                            <button type="button" onClick={async () => {
                                                setSearchLoading(true);
                                                try {
                                                    const token = localStorage.getItem('accessToken');
                                                    const q = encodeURIComponent(searchQuery);
                                                    const res = await fetch(`${API_URL}/api/v1/users?query=${q}`, {
                                                        headers: { 'Authorization': `Bearer ${token}` }
                                                    });
                                                    const body = await res.json();
                                                    setSearchResults(body.users || []);
                                                } catch (err) {
                                                    setSearchResults([]);
                                                } finally { setSearchLoading(false); }
                                            }} className="btn-secondary">Search</button>
                                            <button type="button" onClick={() => { setSearchResults([]); setSearchQuery(''); setInviteEmail(''); }} className="btn-secondary">Clear</button>
                                        </div>
                                        {searchLoading && <p className="text-sm text-gray-400">Searching...</p>}
                                        {searchResults.length > 0 && (
                                            <div className="mt-2 border rounded bg-white/5 p-2 max-h-40 overflow-y-auto">
                                                {searchResults.map((u: any) => (
                                                    <div key={u.id} className="p-2 hover:bg-white/5 cursor-pointer" onClick={() => { setInviteEmail(u.email); setSearchResults([]); setSearchQuery(''); }}>
                                                        <div className="font-medium">{u.name || u.email}</div>
                                                        <div className="text-xs text-gray-400">{u.email}</div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <input className="input-field" placeholder="email@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required />
                                    <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} className="input-field">
                                        <option value="member">Member</option>
                                        <option value="admin">Admin</option>
                                        <option value="viewer">Viewer</option>
                                    </select>
                                    <div className="flex gap-2 justify-end">
                                        <button type="button" onClick={() => setShowInviteModal(false)} className="btn-secondary">Cancel</button>
                                        <button type="submit" disabled={inviteLoading} className="btn-primary">{inviteLoading ? 'Inviting...' : 'Invite'}</button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* Live session chat */}
                {currentSession && (
                    <div className="fixed right-6 bottom-6 w-96">
                        <div className="card">
                            <div className="flex items-center justify-between mb-2">
                                <h4 className="font-bold">Live: {currentSession.topic || 'Session'}</h4>
                                <div className="flex items-center gap-2">
                                    <button onClick={() => closeSession()} className="btn-secondary text-sm">Close session</button>
                                </div>
                            </div>
                            <div ref={messagesRef} className="h-48 overflow-y-auto mb-2 bg-black/5 p-2">
                                {chatMessages.map((m, i) => (
                                    <div key={m.id || i} className="text-sm mb-1">
                                        <strong className="mr-2">{m.user?.name || m.user?.email || m.userId}:</strong>{' '}{m.message}
                                    </div>
                                ))}
                            </div>
                            <div className="flex gap-2">
                                <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} className="input-field flex-1" placeholder="Type a message" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendMessage(); } }} />
                                <button onClick={() => sendMessage()} className="btn-primary">Send</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Documents Section */}
                <div>
                    <h2 className="text-2xl font-bold mb-6">Documents</h2>
                    <div className="card">
                        {workspace.documents && workspace.documents.length > 0 ? (
                            <div className="space-y-2">
                                {workspace.documents.map((doc: any) => (
                                    <div key={doc.id} className="p-4 hover:bg-white/5 rounded-lg transition-colors cursor-pointer">
                                        <p className="font-medium">{doc.name}</p>
                                        <p className="text-sm text-gray-400">{doc.id}</p>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-gray-400">No documents yet. Create one to get started!</p>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
