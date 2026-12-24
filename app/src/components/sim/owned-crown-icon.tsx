/** 所持済みの印の王冠。先に玉、真ん中に宝石が付く。色は文字色、大きさは置く側で決まる */
export function OwnedCrownIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z" />
      <circle cx="12" cy="2.2" r="1.3" />
      <circle cx="2.3" cy="4.6" r="1.3" />
      <circle cx="21.7" cy="4.6" r="1.3" />
      <path d="M5 20.5h14" />
      <circle cx="12" cy="12.5" r="1.6" strokeWidth={1.2} />
    </svg>
  )
}
