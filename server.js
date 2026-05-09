/**
 * Serveur MCP – BOSS (Bulletin Officiel de la Sécurité Sociale)
 * ADALTA – Perpignan
 *
 * Transport : SSE (Server-Sent Events) pour Claude.ai Connectors
 * Déployé sur : Render
 *
 * Pas d'API officielle : fetch sur boss.gouv.fr avec extraction HTML.
 *
 * Outils exposés :
 *   1. fetch_boss_par_url    → contenu d'une page BOSS par URL
 *   2. fetch_boss_section    → accès direct à une section thématique connue
 *   3. recherche_boss        → recherche dans le moteur BOSS
 */

import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";

// ─────────────────────────────────────────────
// 1. CONFIGURATION
// ─────────────────────────────────────────────

const PORT      = process.env.PORT || 3000;
const BOSS_BASE = "https://boss.gouv.fr";

const HEADERS = {
  "User-Agent":      "Mozilla/5.0 (compatible; ADALTA-MCP/1.0)",
  "Accept":          "text/html,application/xhtml+xml",
  "Accept-Language": "fr-FR,fr;q=0.9",
};

// ─────────────────────────────────────────────
// 2. CATALOGUE DES SECTIONS BOSS
//    Clé courte → chemin URL sur boss.gouv.fr
// ─────────────────────────────────────────────

const BOSS_SECTIONS = {
  // Cotisations et assiette
  "cotisations":                "/portail/accueil/cotisations-et-assiette.html",
  "assiette":                   "/portail/accueil/cotisations-et-assiette.html",
  "taux-cotisations":           "/portail/accueil/cotisations-et-assiette/taux-de-cotisations.html",

  // Avantages en nature
  "avantages-en-nature":        "/portail/accueil/remuneration/avantages-en-nature.html",
  "aen":                        "/portail/accueil/remuneration/avantages-en-nature.html",
  "aen-repas":                  "/portail/accueil/remuneration/avantages-en-nature/nourriture.html",
  "aen-logement":               "/portail/accueil/remuneration/avantages-en-nature/logement.html",
  "aen-vehicule":               "/portail/accueil/remuneration/avantages-en-nature/vehicule.html",
  "aen-ntic":                   "/portail/accueil/remuneration/avantages-en-nature/ntic.html",

  // Frais professionnels
  "frais-professionnels":       "/portail/accueil/remuneration/frais-professionnels.html",
  "frais-transport":            "/portail/accueil/remuneration/frais-professionnels/transport.html",
  "titres-restaurant":          "/portail/accueil/remuneration/frais-professionnels/titres-restaurant.html",
  "teletravail":                "/portail/accueil/remuneration/frais-professionnels/teletravail.html",

  // Exonérations
  "exonerations":               "/portail/accueil/exonerations.html",
  "heures-supplementaires":     "/portail/accueil/exonerations/heures-supplementaires.html",
  "hs":                         "/portail/accueil/exonerations/heures-supplementaires.html",
  "exo-tpe":                    "/portail/accueil/exonerations/reduction-generale.html",
  "reduction-generale":         "/portail/accueil/exonerations/reduction-generale.html",
  "fillon":                     "/portail/accueil/exonerations/reduction-generale.html",

  // Rémunération
  "remuneration":               "/portail/accueil/remuneration.html",
  "smic":                       "/portail/accueil/remuneration/smic.html",
  "prime-partage-valeur":       "/portail/accueil/remuneration/prime-de-partage-de-la-valeur.html",
  "ppv":                        "/portail/accueil/remuneration/prime-de-partage-de-la-valeur.html",
  "interessement":              "/portail/accueil/remuneration/interessement-participation.html",
  "participation":              "/portail/accueil/remuneration/interessement-participation.html",

  // Protection sociale
  "prevoyance":                 "/portail/accueil/cotisations-et-assiette/prevoyance.html",
  "retraite-complementaire":    "/portail/accueil/cotisations-et-assiette/retraite-complementaire.html",
  "agirc-arrco":                "/portail/accueil/cotisations-et-assiette/retraite-complementaire.html",
  "mutuelle":                   "/portail/accueil/cotisations-et-assiette/complementaire-sante.html",
  "complementaire-sante":       "/portail/accueil/cotisations-et-assiette/complementaire-sante.html",

  // CSG / CRDS
  "csg-crds":                   "/portail/accueil/cotisations-et-assiette/csg-crds.html",
  "csg":                        "/portail/accueil/cotisations-et-assiette/csg-crds.html",

  // Gérants et dirigeants
  "gerants":                    "/portail/accueil/travailleurs-non-salaries/gerants-minoritaires.html",
  "tns":                        "/portail/accueil/travailleurs-non-salaries.html",
  "travailleurs-non-salaries":  "/portail/accueil/travailleurs-non-salaries.html",
};

// ─────────────────────────────────────────────
// 3. UTILITAIRES D'EXTRACTION HTML
// ─────────────────────────────────────────────

function stripHtml(html) {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function extractBossContent(html, url) {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : "Sans titre";

  // Extraction du contenu principal BOSS
  let content = "";

  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch) content = mainMatch[1];

  if (!content) {
    const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch) content = articleMatch[1];
  }

  if (!content) {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) content = bodyMatch[1];
  }

  const text = stripHtml(content || html);
  const truncated = text.length > 8000
    ? text.slice(0, 8000) + "\n\n[... contenu tronqué — consultez l'URL pour la suite]"
    : text;

  return [
    `**Source BOSS officielle** (boss.gouv.fr)`,
    `**Titre :** ${title}`,
    `**URL :** ${url}`,
    `\n---\n`,
    truncated,
  ].join("\n");
}

// ─────────────────────────────────────────────
// 4. CRÉATION DU SERVEUR MCP
// ─────────────────────────────────────────────

function buildMcpServer() {
  const server = new McpServer({
    name:    "boss-mcp",
    version: "1.0.0",
  });

  // ── Outil 1 : fetch_boss_par_url ──────────────────────────────────────

  server.tool(
    "fetch_boss_par_url",
    `Récupère le contenu officiel d'une page BOSS (Bulletin Officiel de la Sécurité Sociale) à partir de son URL complète.
Utiliser pour lire une page BOSS précise, par exemple :
- https://boss.gouv.fr/portail/accueil/remuneration/avantages-en-nature.html
Retourne le texte extrait de la page officielle avec l'URL source.`,
    {
      url: z.string().url("URL BOSS complète requise (https://boss.gouv.fr/...)"),
    },
    async ({ url }) => {
      if (!url.includes("boss.gouv.fr")) {
        return { content: [{ type: "text", text: "L'URL doit pointer vers boss.gouv.fr" }] };
      }

      const resp = await fetch(url, { headers: HEADERS });
      if (!resp.ok) {
        return {
          content: [{ type: "text", text: `Erreur HTTP ${resp.status} pour : ${url}` }],
        };
      }

      const html = await resp.text();
      const text = extractBossContent(html, url);
      return { content: [{ type: "text", text }] };
    }
  );

  // ── Outil 2 : fetch_boss_section ──────────────────────────────────────

  const sectionsDisponibles = Object.keys(BOSS_SECTIONS).join(", ");

  server.tool(
    "fetch_boss_section",
    `Accède directement à une section thématique du BOSS par son nom court.
Plus rapide que fetch_boss_par_url car les URLs sont précalculées.

Sections disponibles :
${sectionsDisponibles}

Exemples : "avantages-en-nature", "heures-supplementaires", "smic", "agirc-arrco", "csg-crds", "teletravail", "ppv"`,
    {
      section: z.string().min(2, "Nom de section requis"),
    },
    async ({ section }) => {
      const slug = section.toLowerCase().trim();
      const path = BOSS_SECTIONS[slug];

      if (!path) {
        const proches = Object.keys(BOSS_SECTIONS)
          .filter(k => k.includes(slug) || slug.includes(k.split("-")[0]))
          .slice(0, 5);

        return {
          content: [{
            type: "text",
            text: `Section "${section}" non reconnue.\n\nSections proches : ${proches.join(", ") || "aucune"}\n\nSections disponibles : ${sectionsDisponibles}`,
          }],
        };
      }

      const url  = BOSS_BASE + path;
      const resp = await fetch(url, { headers: HEADERS });

      if (!resp.ok) {
        return {
          content: [{ type: "text", text: `Erreur HTTP ${resp.status} pour la section "${section}".` }],
        };
      }

      const html = await resp.text();
      const text = extractBossContent(html, url);
      return { content: [{ type: "text", text }] };
    }
  );

  // ── Outil 3 : recherche_boss ──────────────────────────────────────────

  server.tool(
    "recherche_boss",
    `Recherche dans le BOSS (boss.gouv.fr) à partir d'un terme ou d'une expression.
Retourne les sections pertinentes avec leur URL.
Exemples : "avantages en nature repas", "taux cotisations 2025", "heures supplémentaires exonération".`,
    {
      query: z.string().min(2, "Requête trop courte"),
    },
    async ({ query }) => {
      const searchUrl = `${BOSS_BASE}/portail/accueil/recherche.html?q=${encodeURIComponent(query)}`;

      const resp = await fetch(searchUrl, { headers: HEADERS });
      if (!resp.ok) {
        // Si la recherche échoue, on propose les sections correspondantes du catalogue
        const mots = query.toLowerCase().split(" ");
        const suggestions = Object.entries(BOSS_SECTIONS)
          .filter(([k]) => mots.some(m => k.includes(m) || m.includes(k.split("-")[0])))
          .slice(0, 5)
          .map(([k, p]) => `- **${k}** → ${BOSS_BASE + p}`);

        return {
          content: [{
            type: "text",
            text: suggestions.length
              ? `Suggestions BOSS pour "${query}" :\n\n${suggestions.join("\n")}`
              : `Aucune section BOSS trouvée pour "${query}". Sections disponibles : ${sectionsDisponibles}`,
          }],
        };
      }

      const html = await resp.text();

      // Extraire les liens internes BOSS des résultats
      const results = [];
      const linkPattern = /<a[^>]+href=["']([^"']*portail\/accueil[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let match;

      while ((match = linkPattern.exec(html)) !== null && results.length < 8) {
        const href  = match[1].startsWith("http") ? match[1] : BOSS_BASE + match[1];
        const label = stripHtml(match[2]).trim();
        if (label.length < 5) continue;
        if (results.some(r => r.url === href)) continue;
        results.push({ titre: label, url: href });
      }

      if (!results.length) {
        return {
          content: [{
            type: "text",
            text: `Aucun résultat BOSS pour "${query}". Essayez fetch_boss_section avec un nom de section.`,
          }],
        };
      }

      const lines = results.map((r, i) => `${i + 1}. **${r.titre}**\n   🔗 ${r.url}`);
      return {
        content: [{
          type: "text",
          text: `**Résultats BOSS pour "${query}" :**\n\n` + lines.join("\n\n"),
        }],
      };
    }
  );

  return server;
}

// ─────────────────────────────────────────────
// 5. SERVEUR EXPRESS AVEC TRANSPORT SSE
// ─────────────────────────────────────────────

const app = express();
app.use(express.json());

const transports = new Map();

app.get("/sse", async (req, res) => {
  const transport = new SSEServerTransport("/messages", res);
  const sessionId = transport.sessionId;
  transports.set(sessionId, transport);
  res.on("close", () => transports.delete(sessionId));
  const mcpServer = buildMcpServer();
  await mcpServer.connect(transport);
  console.log(`Session ${sessionId} ouverte.`);
});

app.post("/messages", async (req, res) => {
  const transport = transports.get(req.query.sessionId);
  if (!transport) return res.status(404).json({ error: "Session introuvable." });
  await transport.handlePostMessage(req, res, req.body);
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "boss-mcp", timestamp: new Date().toISOString() });
});

// ─────────────────────────────────────────────
// 6. DÉMARRAGE
// ─────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`✅ Serveur MCP BOSS démarré sur le port ${PORT}`);
  console.log(`   SSE   → http://localhost:${PORT}/sse`);
  console.log(`   Santé → http://localhost:${PORT}/health`);
});
