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

const outputDir = path.resolve(process.cwd(), 'public', 'cards');
fs.mkdirSync(outputDir, { recursive: true });

async function run() {
    const { data: cards, error } = await supabase
        .from('cards')
        .select('id, name, image_url')
        .order('id');

    if (error || !cards) {
        console.error('Erreur lecture Supabase:', error?.message);
        process.exit(1);
    }

    console.log(`Téléchargement des portraits pour ${cards.length} cartes...`);
    let okCount = 0;

    for (const card of cards) {
        if (!card.image_url || card.image_url.startsWith('/cards/')) {
            okCount++;
            continue;
        }

        const fileName = `${card.id}.jpg`;
        const filePath = path.join(outputDir, fileName);
        const localUrl = `/cards/${fileName}`;

        try {
            const res = await fetch(card.image_url, {
                headers: {
                    'User-Agent':
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                    Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
                    Referer: 'https://www.superherodb.com/',
                },
            });

            const contentType = res.headers.get('content-type') || '';
            if (res.ok && contentType.startsWith('image/')) {
                const buffer = Buffer.from(await res.arrayBuffer());
                fs.writeFileSync(filePath, buffer);

                await supabase
                    .from('cards')
                    .update({ image_url: localUrl })
                    .eq('id', card.id);

                okCount++;
            } else {
                console.warn(`\nÉchec HTTP ${res.status} (${contentType}) pour #${card.id} ${card.name}`);
            }
        } catch (err) {
            console.warn(`\nErreur réseau pour #${card.id} ${card.name}:`, err.message);
        }

        process.stdout.write(`\rProgression : ${okCount}/${cards.length} images sauvegardées`);
    }

    console.log('\nTerminé !');
}

run();