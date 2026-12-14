export default function AppLogo({ size = 48 }) {
  return <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
    <rect width="512" height="512" rx="112" fill="#0A0A0A" />
    <path d="M337 183v-31h25v53" fill="none" stroke="#FBBF24" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M124 238 256 130l132 108M151 220v143a19 19 0 0 0 19 19h172a19 19 0 0 0 19-19V220" fill="none" stroke="#F8FAFC" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M256 330s-61-35-61-75c0-31 38-45 61-16 23-29 61-15 61 16 0 40-61 75-61 75Z" fill="#EF4444" />
  </svg>
}
