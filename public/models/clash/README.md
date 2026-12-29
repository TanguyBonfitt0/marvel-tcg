# Modèles 3D `.glb` pour Marvel Clash 3D (Plug & Play)

Le moteur Clash 3D utilise par défaut nos **décors & tours 2K peints studio** (`public/clash/`) ainsi que les **figurines 2.5D/3D** des 24 personnages Marvel.

Dès que tu veux passer un personnage ou une tour en **vrai modèle 3D animé `.glb`** :

1. Télécharge le modèle au format **`.glb`** (Sketchfab en CC-BY, Mixamo, Poly Pizza ou Fab).
2. Dépose le fichier dans ce dossier `public/models/clash/` (ex. `hulk.glb`, `avengers-tower.glb`).
3. Renseigne son chemin dans `public/models/clash/manifest.json` :

```json
{
  "towers": {
    "avengers": "/models/clash/avengers-tower.glb",
    "doom": "/models/clash/castle-doom.glb"
  },
  "units": {
    "175": "/models/clash/hulk.glb",
    "335": "/models/clash/thor.glb",
    "185": "/models/clash/iron-man.glb"
  }
}
```

Le chargeur (`components/clash-3d/gltf-manager.ts`) s'occupe automatiquement de :
- Décompresser Draco si le `.glb` vient de Sketchfab ;
- Centrer le modèle et normaliser sa taille au sol ;
- Activer les ombres portées ;
- Relier automatiquement les animations Mixamo/Sketchfab (`Idle`, `Walk`/`Run`, `Attack`/`Smash`, `Jump`) à l'état du combattant en match !

## Table des IDs des 24 personnages Clash 3D

| Camp | ID | Personnage | Fichier conseillé |
| --- | --- | --- | --- |
| Héros | `175` | Hulk | `hulk.glb` |
| Héros | `335` | Thor | `thor.glb` |
| Héros | `185` | Iron Man | `iron-man.glb` |
| Héros | `78` | Captain America | `captain-america.glb` |
| Héros | `316` | Spider-Man | `spider-man.glb` |
| Héros | `117` | Doctor Strange | `doctor-strange.glb` |
| Héros | `378` | Wolverine | `wolverine.glb` |
| Héros | `49` | Black Panther | `black-panther.glb` |
| Héros | `165` | Hawkeye | `hawkeye.glb` |
| Héros | `265` | Phoenix | `phoenix.glb` |
| Vilains | `333` | Thanos | `thanos.glb` |
| Vilains | `123` | Electro | `electro.glb` |
| Vilains | `114` | Doctor Doom | `doctor-doom.glb` |
| Vilains | `355` | Venom | `venom.glb` |
| Vilains | `290` | Scarlet Witch | `scarlet-witch.glb` |
| Vilains | `218` | Magneto | `magneto.glb` |
| Vilains | `158` | Green Goblin | `green-goblin.glb` |
| Vilains | `350` | Ultron | `ultron.glb` |
| Vilains | `211` | Loki | `loki.glb` |
| Vilains | `84` | Carnage | `carnage.glb` |
| Joker | `108` | Deadpool | `deadpool.glb` |
| Joker | `195` | Juggernaut | `juggernaut.glb` |
| Joker | `286` | Sandman | `sandman.glb` |
| Joker | `294` | Sentry | `sentry.glb` |
