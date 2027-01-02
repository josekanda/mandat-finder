"use client";

import { useState } from "react";

export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [feedback, setFeedback] = useState<"copié" | "échec" | null>(null);

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("copié");
    } catch {
      setFeedback("échec");
    } finally {
      setTimeout(() => setFeedback(null), 2000);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="rounded-lg border border-[#272727] px-3 py-1.5 text-xs font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
    >
      {feedback === "copié" ? "Copié ✓" : feedback === "échec" ? "Échec de la copie" : label}
    </button>
  );
}
