'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Shield, Sparkles } from 'lucide-react';

export default function LoginPage() {
    const router = useRouter();
    const supabase = createClient();

    const [mode, setMode] = useState<'login' | 'register'>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [username, setUsername] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [infoMsg, setInfoMsg] = useState<string | null>(null);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setErrorMsg(null);
        setInfoMsg(null);
        setLoading(true);

        try {
            if (mode === 'login') {
                const { error } = await supabase.auth.signInWithPassword({
                    email,
                    password,
                });
                if (error) throw error;
                router.push('/');
                router.refresh();
            } else {
                const cleanUsername = username.trim();
                const { data, error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: cleanUsername ? { username: cleanUsername } : undefined,
                    },
                });
                if (error) throw error;

                if (data.session) {
                    router.push('/');
                    router.refresh();
                } else {
                    setInfoMsg(
                        'Compte créé ! Vérifie ta boîte mail si la confirmation est activée, puis connecte-toi.'
                    );
                    setMode('login');
                }
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Une erreur est survenue.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="min-h-screen bg-[#0c0c10] text-zinc-100 flex items-center justify-center px-4">
            <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950/90 p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-2.5 rounded-xl bg-red-600/20 border border-red-500/40 text-red-400">
                        <Shield className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold tracking-tight text-white">MARVEL TCG</h1>
                        <p className="text-xs text-zinc-400">Accès Agents & Collectionneurs</p>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-900 mb-6">
                    <button
                        type="button"
                        onClick={() => {
                            setMode('login');
                            setErrorMsg(null);
                        }}
                        className={`py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                            mode === 'login'
                                ? 'bg-red-600 text-white'
                                : 'text-zinc-400 hover:text-white'
                        }`}
                    >
                        Connexion
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setMode('register');
                            setErrorMsg(null);
                        }}
                        className={`py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                            mode === 'register'
                                ? 'bg-red-600 text-white'
                                : 'text-zinc-400 hover:text-white'
                        }`}
                    >
                        Inscription
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {mode === 'register' && (
                        <div>
                            <label className="block text-xs font-medium text-zinc-400 mb-1">
                                Pseudo d&apos;agent
                            </label>
                            <input
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="ex: Stark_99"
                                minLength={3}
                                maxLength={24}
                                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                            />
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                            Adresse email
                        </label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="agent@shield.org"
                            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                            Mot de passe
                        </label>
                        <input
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                        />
                    </div>

                    {errorMsg && (
                        <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300">
                            {errorMsg}
                        </div>
                    )}

                    {infoMsg && (
                        <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-300">
                            {infoMsg}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
                    >
                        <Sparkles className="w-4 h-4" />
                        {loading
                            ? 'Chargement...'
                            : mode === 'login'
                                ? 'Entrer dans le QG'
                                : 'Créer mon compte (500 crédits)'}
                    </button>
                </form>
            </div>
        </main>
    );
}