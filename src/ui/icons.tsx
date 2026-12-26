/** Drawn to match the handling marks printed on the carton. */
const P = ({ children, size = 20 }: { children: React.ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" aria-hidden="true">{children}</svg>
)
export const ThisWayUp = () => <P><path d="M6 14V5M3 8l3-3.4L9 8M14 14V5M11 8l3-3.4L17 8M3 17.2h14" /></P>
export const NoStack = () => <P><path d="M4 11h12v6H4zM6 3h8v4.6H6zM3 9.2h14" /><path d="M3 2l14 16" strokeWidth="2" /></P>
export const Mic = ({ off = false }) => <P size={22}><path d="M7.4 5a2.6 2.6 0 0 1 5.2 0v4.6a2.6 2.6 0 0 1-5.2 0zM4.4 9.6a5.6 5.6 0 0 0 11.2 0M10 15.4V18" />{off && <path d="M3 2.4l14 15" />}</P>
export const Camera = () => <P size={22}><path d="M2.6 6.4h3.6l1.4-2.2h4.8l1.4 2.2h3.6v9.6H2.6z" /><circle cx="10" cy="11" r="2.8" /></P>
export const Cross = () => <P><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" /></P>
export const Play = () => <P><path d="M6 4l10 6-10 6z" fill="currentColor" /></P>
export const Pause = () => <P><path d="M6.5 4.5v11M13.5 4.5v11" strokeWidth="3" /></P>
export const Inside = () => <P><path d="M3 8h14v9H3zM3 8L1.6 4.4M17 8l1.4-3.6M7 12.5h6" /></P>
export const Beside = () => <P><path d="M2 5h7v12H2zM11.5 11H18v6h-6.5z" /></P>
export const Again = () => <P><path d="M16 10a6 6 0 1 1-1.8-4.3M16.4 2.6v3.6h-3.6" /></P>
export const Sound = ({ off = false }) => <P><path d="M3 7.6h3L10 4v12l-4-3.6H3z" />{off ? <path d="M13 8l4 4M17 8l-4 4" /> : <path d="M13 7.4a3.6 3.6 0 0 1 0 5.2M15.4 5a7 7 0 0 1 0 10" />}</P>
export const Undo = () => <P><path d="M7 4L3.4 7.6 7 11.2M4 7.6h8a4.4 4.4 0 0 1 0 8.8H8" /></P>
