export function BrandMark({
  size = 28,
  customLogoUrl = null,
}: {
  size?: number;
  customLogoUrl?: string | null;
}) {
  if (customLogoUrl && customLogoUrl.startsWith('data:image/')) {
    return (
      <img
        src={customLogoUrl}
        alt="Logo UANG KAS"
        width={size}
        height={size}
        className="shrink-0 rounded-lg object-cover border uk-border"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#6D001A" />
      <rect x="12" y="18" width="40" height="28" rx="5" fill="none" stroke="#FFFFFF" strokeWidth="3.2" />
      <path d="M12 27.5H52" stroke="#FFFFFF" strokeWidth="3" />
      <path d="M39 36.5H46" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="22" cy="36.5" r="2.8" fill="#FDF2F4" />
    </svg>
  );
}

