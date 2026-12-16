// Trois colonnes du tableau qui montent jusqu'à l'offre. Même dessin que icon.svg.
export function Logo() {
  return (
    <span className="flex items-center gap-2.5 font-bold whitespace-nowrap [font-stretch:112%]">
      <svg aria-hidden viewBox="0 0 32 32" className="size-7 shrink-0">
        <rect width="32" height="32" rx="7" fill="#1D3FA8" />
        <rect x="6.5" y="17" width="5" height="8" rx="1.5" fill="#fff" />
        <rect x="13.5" y="12" width="5" height="13" rx="1.5" fill="#fff" />
        <rect x="20.5" y="7" width="5" height="18" rx="1.5" fill="#FFE45E" />
      </svg>
      PFE Tracker
    </span>
  );
}
