import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'MARVEL TCG : DOOMSDAY',
        short_name: 'Marvel TCG',
        description:
            'Édition spéciale Avengers : Doomsday. Ouvre tes boosters métallisés Marvel Comics, collectionne les héros et vilains, forge tes doublons et combats en Arène.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#040906',
        theme_color: '#040906',
        lang: 'fr',
        categories: ['games', 'entertainment'],
        icons: [
            {
                src: '/icons/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icons/icon-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icons/icon-maskable-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
        ],
    };
}
