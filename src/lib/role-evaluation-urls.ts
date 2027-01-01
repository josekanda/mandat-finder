// Clé = valeur exacte de prospects.municipalite. Pas d'URL inventée : une
// municipalité absente de cette liste désactive le bouton "Ouvrir le rôle".
export const ROLE_EVALUATION_URLS: Record<string, string> = {
  Mirabel: "https://www.ville.mirabel.qc.ca/taxation",

  Montréal: "https://montreal.ca/demarches/consulter-les-roles-devaluation-fonciere",

  Laval: "https://www.laval.ca/taxes-evaluation-fonciere/",

  Longueuil: "https://www2.longueuil.quebec/fr/role/par-adresse",
  Boucherville: "https://www2.longueuil.quebec/fr/role/par-adresse",
  Brossard: "https://www2.longueuil.quebec/fr/role/par-adresse",
  "Saint-Bruno-de-Montarville": "https://www2.longueuil.quebec/fr/role/par-adresse",
  "Saint-Lambert": "https://www2.longueuil.quebec/fr/role/par-adresse",

  Amherst: "https://mrclaurentides.qc.ca/cartographie-publique/",
  Arundel: "https://mrclaurentides.qc.ca/cartographie-publique/",
  Barkmere: "https://mrclaurentides.qc.ca/cartographie-publique/",
  Brébeuf: "https://mrclaurentides.qc.ca/cartographie-publique/",
  Huberdeau: "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Ivry-sur-le-Lac": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "La Conception": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "La Minerve": "https://mrclaurentides.qc.ca/cartographie-publique/",
  Labelle: "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Lac-Supérieur": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Lac-Tremblant-Nord": "https://mrclaurentides.qc.ca/cartographie-publique/",
  Lantier: "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Mont-Blanc": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Mont-Tremblant": "https://mrclaurentides.qc.ca/cartographie-publique/",
  Montcalm: "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Sainte-Agathe-des-Monts": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Sainte-Lucie-des-Laurentides": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Val-David": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Val-des-Lacs": "https://mrclaurentides.qc.ca/cartographie-publique/",
  "Val-Morin": "https://mrclaurentides.qc.ca/cartographie-publique/",

  Prévost: "https://mrcrdn.qc.ca/evaluation-fonciere-mrc-riviere-du-nord/",
  "Saint-Colomban": "https://mrcrdn.qc.ca/evaluation-fonciere-mrc-riviere-du-nord/",
  "Saint-Hippolyte": "https://mrcrdn.qc.ca/evaluation-fonciere-mrc-riviere-du-nord/",
  "Sainte-Sophie": "https://mrcrdn.qc.ca/evaluation-fonciere-mrc-riviere-du-nord/",

  "Saint-Jérôme": "https://www.vsj.ca/taxes-et-evaluation/",

  Gore: "https://cantondegore.qc.ca/en/municipal-services/municipal-evaluation",

  "Brownsburg-Chatham": "https://brownsburgchatham.ca/ma-ville/administration-et-finances/evaluation/",

  Grenville: "https://argenteuil.qc.ca/evaluation-fonciere/",
  "Grenville-sur-la-Rouge": "https://argenteuil.qc.ca/evaluation-fonciere/",
  Harrington: "https://argenteuil.qc.ca/evaluation-fonciere/",
  Lachute: "https://argenteuil.qc.ca/evaluation-fonciere/",
  "Mille-Isles": "https://argenteuil.qc.ca/evaluation-fonciere/",
  "Saint-André-d'Argenteuil": "https://argenteuil.qc.ca/evaluation-fonciere/",
  Wentworth: "https://argenteuil.qc.ca/evaluation-fonciere/",

  Blainville: "https://blainville.ca/ville/administration-municipale/taxes-et-evaluation",

  Rosemère: "https://www.ville.rosemere.qc.ca/role-evaluation/",

  "Sainte-Thérèse":
    "https://www.sainte-therese.ca/services/services-aux-citoyens/taxes-evaluation-et-droit-de-mutation",

  // Sans URL connue (volontairement absentes) : Bois-des-Filion, Boisbriand,
  // Lorraine, Sainte-Anne-des-Plaines.
};
