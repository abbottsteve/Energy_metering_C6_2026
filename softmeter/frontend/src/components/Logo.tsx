export default function Logo({ size = 80 }: { size?: number }) {
  return (
    <div
      className="inline-flex items-center justify-center rounded-full shadow-lg"
      style={{
        width: size,
        height: size,
        background: 'linear-gradient(135deg, #006970 0%, #00a1ab 100%)',
        boxShadow: '0 8px 24px rgba(0, 105, 112, 0.35)',
      }}
    >
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none">
        <path
          d="M13 2 4.5 13.5h5L10 22l8.5-11.5h-5L13 2z"
          fill="#ffffff"
          stroke="#ffffff"
          strokeWidth="0.75"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
