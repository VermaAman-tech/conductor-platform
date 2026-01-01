import type { MetaFunction } from "@remix-run/node";
import { Link } from "@remix-run/react";

export const meta: MetaFunction = () => {
    return [
        { title: "Conductor - Real-time Collaborative Product Studio" },
        { name: "description", content: "Build, prototype, and ship products together in real-time" },
    ];
};

export default function Index() {
    return (
        <div className="min-h-screen flex flex-col">
            {/* Hero Section */}
            <div className="flex-1 flex items-center justify-center px-4">
                <div className="max-w-5xl mx-auto text-center animate-fade-in">
                    {/* Logo/Title */}
                    <div className="mb-8">
                        <h1 className="text-7xl font-bold mb-4 bg-gradient-to-r from-primary-400 via-secondary-500 to-primary-600 bg-clip-text text-transparent animate-pulse-slow">
                            Conductor
                        </h1>
                        <p className="text-2xl text-gray-300">
                            Real-time Collaborative Product Studio
                        </p>
                    </div>

                    {/* Description */}
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto leading-relaxed">
                        Build, prototype, and ship products together. Live collaboration,
                        real-time sync, and powerful tools for distributed teams.
                    </p>

                    {/* Features Grid */}
                    <div className="grid md:grid-cols-3 gap-6 mb-12 animate-slide-up">
                        <div className="card hover:scale-105 transition-transform duration-300">
                            <div className="text-4xl mb-4">🎨</div>
                            <h3 className="text-lg font-semibold mb-2">Live Collaboration</h3>
                            <p className="text-gray-400 text-sm">Real-time editing, chat, and whiteboard</p>
                        </div>

                        <div className="card hover:scale-105 transition-transform duration-300">
                            <div className="text-4xl mb-4">⚡</div>
                            <h3 className="text-lg font-semibold mb-2">Lightning Fast</h3>
                            <p className="text-gray-400 text-sm">Optimized for performance and scale</p>
                        </div>

                        <div className="card hover:scale-105 transition-transform duration-300">
                            <div className="text-4xl mb-4">🔒</div>
                            <h3 className="text-lg font-semibold mb-2">Secure & Private</h3>
                            <p className="text-gray-400 text-sm">Enterprise-grade security</p>
                        </div>
                    </div>

                    {/* CTA Buttons */}
                    <div className="flex gap-4 justify-center">
                        <Link to="/register" className="btn-primary">
                            Get Started Free
                        </Link>
                        <Link to="/login" className="btn-secondary">
                            Sign In
                        </Link>
                    </div>

                    {/* Stats */}
                    <div className="mt-16 grid grid-cols-3 gap-8 max-w-2xl mx-auto">
                        <div>
                            <div className="text-3xl font-bold text-primary-400">10k+</div>
                            <div className="text-gray-400 text-sm">Active Teams</div>
                        </div>
                        <div>
                            <div className="text-3xl font-bold text-primary-400">50k+</div>
                            <div className="text-gray-400 text-sm">Projects Built</div>
                        </div>
                        <div>
                            <div className="text-3xl font-bold text-primary-400">99.9%</div>
                            <div className="text-gray-400 text-sm">Uptime</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <footer className="py-8 text-center text-gray-500 text-sm">
                <p>© 2025 Conductor. Built with ❤️ for teams worldwide.</p>
            </footer>
        </div>
    );
}
