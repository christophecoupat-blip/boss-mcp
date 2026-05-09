# boss-mcp — Serveur MCP pour le BOSS

Serveur MCP exposant le Bulletin Officiel de la Sécurité Sociale à Claude.
Développé pour **ADALTA** — Perpignan.

## Outils exposés

| Outil | Description |
|-------|-------------|
| `fetch_boss_par_url` | Lit une page BOSS à partir de son URL complète |
| `fetch_boss_section` | Accès direct par nom court (ex: `aen-repas`, `smic`, `hs`) |
| `recherche_boss` | Recherche textuelle dans boss.gouv.fr |

## Sections disponibles via fetch_boss_section

| Clé courte | Contenu |
|-----------|---------|
| `avantages-en-nature` / `aen` | Page principale AEN |
| `aen-repas` | Avantages en nature nourriture |
| `aen-logement` | Avantages en nature logement |
| `aen-vehicule` | Avantages en nature véhicule |
| `heures-supplementaires` / `hs` | Exonération HS |
| `smic` | SMIC en vigueur |
| `teletravail` | Frais de télétravail |
| `agirc-arrco` | Retraite complémentaire |
| `csg-crds` / `csg` | CSG et CRDS |
| `ppv` | Prime de partage de la valeur |
| `reduction-generale` / `fillon` | Réduction générale |
| `prevoyance` | Prévoyance |
| `complementaire-sante` / `mutuelle` | Complémentaire santé |
| `tns` | Travailleurs non salariés |

## Déploiement Render

1. Pousser ce dossier sur GitHub (`boss-mcp`)
2. Render → New Web Service → connecter le repo
   - Build : `npm install`
   - Start : `npm start`
   - Instance : Free
3. **Aucune variable d'environnement requise**
4. Connecter dans Claude.ai → Settings → Connectors :
   - Name : `BOSS`
   - URL : `https://boss-mcp.onrender.com/sse`

## Exemples d'utilisation dans Claude

```
Donne-moi les barèmes BOSS pour les avantages en nature repas 2025.
```
```
Fetch BOSS section : heures-supplementaires
```
```
Recherche BOSS : taux cotisations retraite complémentaire
```
