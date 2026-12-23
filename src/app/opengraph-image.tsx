import { ImageResponse } from "next/og";

export const alt = "Immosignaux — Prospection immobilière ciblée";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "80px",
          background: "#0C0C0C",
          color: "#F0F0F0",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 48 }}>
          <div
            style={{
              display: "flex",
              width: 72,
              height: 72,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              fontSize: 32,
              fontWeight: 700,
              color: "#000",
              background: "linear-gradient(135deg, #C9A84C, #A07830)",
            }}
          >
            IS
          </div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>Immosignaux</div>
        </div>
        <div style={{ fontSize: 56, fontWeight: 700, maxWidth: 950, lineHeight: 1.15 }}>
          Trouvez les biens à potentiel avant qu&apos;ils deviennent des mandats pour les autres.
        </div>
        <div style={{ fontSize: 28, color: "#999", marginTop: 32, maxWidth: 950 }}>
          Prospection immobilière ciblée pour courtiers et agences de courtage québécois
        </div>
      </div>
    ),
    { ...size }
  );
}
