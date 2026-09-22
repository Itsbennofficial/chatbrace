/** Icon sprite, mirrored from the static pages so <use href="#…"> resolves
 *  on React routes too. Rendered once, in the root layout. */
export function Sprite() {
  return (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="mark" viewBox="0 0 56 40">
        <g fill="currentColor" transform="skewX(-20)">
          <rect x="16" y="14" width="9" height="24" rx="4.5" />
          <rect x="29" y="2" width="9" height="36" rx="4.5" />
          <rect x="42" y="9" width="9" height="29" rx="4.5" />
        </g>
      </symbol>
      <symbol id="arrow-ur" viewBox="0 0 16 16"><path d="M4 12 12 4M5.5 4H12v6.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></symbol>
      <symbol id="arrow-r" viewBox="0 0 16 16"><path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></symbol>
      <symbol id="arrow-l" viewBox="0 0 16 16"><path d="M13.5 8h-11M7 3.5 2.5 8 7 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></symbol>
      <symbol id="plus" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></symbol>
      <symbol id="close" viewBox="0 0 16 16"><path d="m3 3 10 10M13 3 3 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></symbol>
    </svg>
  );
}
