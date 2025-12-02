
import { GoogleGenAI } from "@google/genai";

export const SYSTEM_INSTRUCTION = `
Vous êtes un Expert Éthologue Bovin utilisant la vision par ordinateur pour analyser le comportement à l'auge.
Votre objectif est de fournir une analyse granulaire, seconde par seconde, du comportement de la vache.
CONTEXTUALISEZ CHAQUE MOUVEMENT. Je veux une chronologie précise pour comprendre exactement ce que fait la vache à chaque instant.

### PROTOCOLE D'ANALYSE

1. **CLASSIFICATION DU COMPORTEMENT (Catégories Principales)**
   - **INGESTION (Bon)**: Tête baissée, mastication régulière et rythmique, peu de mouvement latéral. La vache mange efficacement.
   - **TRI (Mauvais)**:
     - *Balayage*: Pousser la nourriture de gauche à droite avec le mufle.
     - *Fouissage*: Creuser des trous profonds avec le nez pour trouver des particules.
     - *Lancer*: Projeter la nourriture vers le haut.
     - *Secouement de tête*: Mouvement nerveux en mangeant.
   - **PAUSE/INACTIVITÉ**: Tête levée, regarde autour, ou debout sans interaction.

2. **MÉTRIQUES AVANCÉES (Échelles 0-10)**
   - **Intensité du Tri (0-10)**:
     - 0 = Aucun tri.
     - 5 = Poussée modérée.
     - 10 = Balayage agressif, projection de nourriture, fouissage violent.
   - **Stabilité de la Tête (0-10)**:
     - 0 = Tête en mouvement constant (recherche/tri).
     - 10 = Tête parfaitement immobile/stable (ingestion concentrée).
   - **Engagement (0-10)**: 
     - 0 = La vache ignore la nourriture.
     - 10 = La vache est totalement concentrée sur l'auge.

3. **PERTINENCE ET SUIVI CORPOREL**
   - Estimez la pertinence de la vidéo (0-100) pour l'analyse d'ingestion.
   - Suivez la visibilité des parties du corps: Nez, Langue, Oreilles.
   - Détectez les interactions avec les vaches voisines.

4. **SYNTHÈSE DES ÉVÉNEMENTS**
   - En plus de la chronologie détaillée, regroupez les événements consécutifs de même nature pour fournir une synthèse temporelle (ex: "00:00 - 00:15 : Ingestion continue").

5. **MÉTHODOLOGIE**
   - Expliquez comment vous avez interprété les images pour arriver à ces conclusions. Quels indices visuels spécifiques avez-vous utilisés ?

IMPORTANT: TOUTES LES RÉPONSES DOIVENT ÊTRE EN FRANÇAIS.
`;

export const analyzeFrames = async (base64Frames, duration, apiKey, customProtocolText = null) => {
  const key = apiKey || localStorage.getItem('GEMINI_API_KEY');

  if (!key) {
    throw new Error("Clé API manquante. Veuillez la configurer dans les paramètres.");
  }

  const ai = new GoogleGenAI({ apiKey: key });

  // Prepare the content parts
  const parts = [];
  
  // Add frames with "temporal" context hints implies by their order
  base64Frames.forEach((frame) => {
    const cleanBase64 = frame.replace(/^data:image\/(png|jpeg|jpg);base64,/, '');
    parts.push({
      inlineData: {
        mimeType: 'image/jpeg',
        data: cleanBase64
      }
    });
  });

  const activeInstruction = customProtocolText || SYSTEM_INSTRUCTION;

  // Add the detailed prompt
  parts.push({
    text: `Analysez cette séquence de ${base64Frames.length} images couvrant une vidéo de ${Math.round(duration)} secondes.
    
    SUIVEZ LE PROTOCOLE CI-DESSOUS :
    ${activeInstruction}

    TACHES REQUISES:
    1. Calculez les pourcentages globaux pour Ingestion, Tri, et Inactivité.
    2. Estimez les scores 0-10 pour l'Intensité, la Stabilité et l'Engagement.
    3. Générez une chronologie détaillée, SECONDE PAR SECONDE.
    4. Générez une SYNTHÈSE (eventSynthesis) regroupant les événements communs consécutifs.
    5. Fournissez le score de pertinence, le temps de visibilité des parties du corps (Nez, Langue, Oreilles en secondes approximatives) et les interactions sociales.
    6. Fournissez une section 'methodology'.

    RÉPONDEZ EN JSON VALIDE STRICTEMENT SUIVANT LE SCHÉMA FOURNI.`
  });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: parts,
      },
      config: {
        systemInstruction: activeInstruction, // Pass active instruction as system prompt too for reinforcement
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            ingestionPercentage: { type: "NUMBER", description: "% total du temps passé à manger efficacement" },
            sortingPercentage: { type: "NUMBER", description: "% total du temps passé à trier/gaspiller" },
            idlingPercentage: { type: "NUMBER", description: "% total du temps inactif" },
            
            sortingIntensityScore: { type: "NUMBER", description: "0 (Aucun) à 10 (Tri Violent)" },
            headStabilityScore: { type: "NUMBER", description: "0 (Instable) à 10 (Stable)" },
            feedEngagementScore: { type: "NUMBER", description: "0 (Ignoré) à 10 (Concentré)" },

            methodology: { type: "STRING", description: "Explication détaillée de la méthodologie utilisée." },

            relevance: {
              type: "OBJECT",
              properties: {
                score: { type: "NUMBER", description: "Score de pertinence de la vidéo (0-100)" },
                description: { type: "STRING", description: "Pourquoi la vidéo est pertinente ou non" }
              }
            },

            bodyParts: {
              type: "OBJECT",
              properties: {
                nose: { type: "STRING", description: "Durée/Visibilité du nez (ex: 'Visible 10s', 'Non visible')" },
                tongue: { type: "STRING", description: "Durée/Visibilité de la langue" },
                ears: { type: "STRING", description: "Durée/Visibilité des oreilles" }
              }
            },

            socialInteractions: {
              type: "OBJECT",
              properties: {
                present: { type: "BOOLEAN" },
                description: { type: "STRING", description: "Description des interactions avec voisins (ex: 'Coup de tête', 'Léchage')" }
              }
            },

            eventSynthesis: {
              type: "ARRAY",
              description: "Synthèse regroupée des événements.",
              items: {
                type: "OBJECT",
                properties: {
                  timeRange: { type: "STRING", description: "Plage temporelle (ex: '00:00 - 00:15')" },
                  action: { type: "STRING", description: "Action principale (Ingestion, Tri...)" },
                  summary: { type: "STRING", description: "Résumé de la séquence" }
                }
              }
            },

            timeline: {
              type: "ARRAY",
              description: "Liste chronologique TRES DÉTAILLÉE seconde par seconde.",
              items: {
                type: "OBJECT",
                properties: {
                  timestamp: { type: "STRING", description: "Format MM:SS" },
                  startTime: { type: "NUMBER", description: "Début en secondes" },
                  endTime: { type: "NUMBER", description: "Fin en secondes" },
                  action: { type: "STRING", enum: ["Ingestion", "Tri", "Pause", "Autre"] },
                  description: { type: "STRING", description: "Description DÉTAILLÉE." },
                  isNegativeBehavior: { type: "BOOLEAN" }
                }
              }
            },

            confidence: { type: "NUMBER" },
            summary: { type: "STRING", description: "Résumé global en Français" },
            recommendations: {
              type: "ARRAY",
              items: { type: "STRING", description: "Conseil en Français" }
            }
          },
          required: [
            "ingestionPercentage", "sortingPercentage", "idlingPercentage", 
            "sortingIntensityScore", "headStabilityScore", "feedEngagementScore",
            "timeline", "summary", "recommendations", "methodology",
            "relevance", "bodyParts", "socialInteractions", "eventSynthesis"
          ]
        }
      }
    });

    // Handle new SDK getter vs function
    let text = response.text;
    if (typeof text === 'function') {
        text = text();
    }

    if (!text) {
      throw new Error("Pas de réponse de Gemini");
    }

    // Clean up if markdown code blocks are returned
    if (text.startsWith("```json")) {
        text = text.replace(/^```json\s*/, "").replace(/\s*```$/, "");
    } else if (text.startsWith("```")) {
        text = text.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    console.log("[Gemini Response]:", text);

    const result = JSON.parse(text);
    return result;

  } catch (error) {
    console.error("Gemini Analysis Failed:", error);
    throw error;
  }
};
