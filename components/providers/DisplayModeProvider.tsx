'use client';

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from 'react';

export type RenderMode = '3d' | '2d';

const STORAGE_KEY = 'marvel_tcg_render_mode_v1';

interface DisplayModeContextValue {
    renderMode: RenderMode;
    setRenderMode: (mode: RenderMode) => void;
    webglSupported: boolean;
    effectiveMode: RenderMode;
}

const DisplayModeContext = createContext<DisplayModeContextValue>({
    renderMode: '3d',
    setRenderMode: () => undefined,
    webglSupported: true,
    effectiveMode: '3d',
});

function detectWebGLSupport(): boolean {
    if (typeof window === 'undefined') return true;
    try {
        const canvas = document.createElement('canvas');
        const gl =
            canvas.getContext('webgl2') ||
            canvas.getContext('webgl') ||
            canvas.getContext('experimental-webgl');
        return Boolean(gl);
    } catch {
        return false;
    }
}

export function DisplayModeProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    const [renderMode, setRenderModeState] = useState<RenderMode>('3d');
    const [webglSupported, setWebglSupported] = useState<boolean>(true);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            const supported = detectWebGLSupport();
            setWebglSupported(supported);
            try {
                const saved = window.localStorage.getItem(STORAGE_KEY);
                if (saved === '2d' || saved === '3d') {
                    setRenderModeState(saved);
                }
            } catch {
                // localStorage indisponible
            }
        }, 0);
        return () => window.clearTimeout(timer);
    }, []);

    const setRenderMode = useCallback((mode: RenderMode) => {
        setRenderModeState(mode);
        try {
            window.localStorage.setItem(STORAGE_KEY, mode);
        } catch {
            // Ignore
        }
    }, []);

    const effectiveMode: RenderMode =
        renderMode === '3d' && webglSupported ? '3d' : '2d';

    return (
        <DisplayModeContext.Provider
            value={{
                renderMode,
                setRenderMode,
                webglSupported,
                effectiveMode,
            }}
        >
            {children}
        </DisplayModeContext.Provider>
    );
}

export function useDisplayMode() {
    return useContext(DisplayModeContext);
}
