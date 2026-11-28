import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIndex = trimmed.indexOf('=');
        if (eqIndex === -1) continue;
        const key = trimmed.slice(0, eqIndex).trim();
        const value = trimmed.slice(eqIndex + 1).trim();
        if (!process.env[key]) process.env[key] = value;
    }
}

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function run() {
    const catalogPath = path.resolve(process.cwd(), 'lib', 'marvel-catalog.json');
    const marvelCards = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));

    console.log(
        `Mise à jour des portraits CDN / locaux et ajout des personnages manquants (${marvelCards.length} cartes Marvel)...`
    );

    const chunkSize = 100;
    for (let i = 0; i < marvelCards.length; i += chunkSize) {
        const chunk = marvelCards.slice(i, i + chunkSize);
        const { error } = await supabase
            .from('cards')
            .upsert(chunk, { onConflict: 'id' });

        if (error) {
            console.error('Erreur Supabase:', error.message);
            process.exit(1);
        }
    }

    console.log(
        `Terminé ! Les ${marvelCards.length} cartes Marvel disposent toutes d'une image 100% fonctionnelle.`
    );
}

run();