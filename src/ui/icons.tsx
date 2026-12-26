const Round = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" /><path className="mark" pathLength={1} d={d} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const OkIcon = () => <Round d="M7 12.5l3.4 3.4L17 9" />;
export const BadIcon = () => <Round d="M12 6v7.5M12 17v.6" />;
export const HintIcon = () => <Round d="M12 11v6.5M12 6.6v.5" />;
const Line = ({ d }: { d: string }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export const BackIcon = () => <Line d="M14 5l-7 7 7 7" />;
export const DeleteIcon = () => <Line d="M8 5h13v14H8l-6-7zM11.5 9l6 6m0-6l-6 6" />;
export const CloseIcon = () => <Line d="M6 6l12 12M18 6L6 18" />;
export const NextIcon = () => <Line d="M4 12h16M14 6l6 6-6 6" />;
export const LettersIcon = () => <Line d="M3 6h18v12H3zM7 10h.01M12 10h.01M17 10h.01M8 14h8" />;
export const DigitsIcon = () => <Line d="M6 3h12v18H6zM9 7h6M9.5 12h.01M14.5 12h.01M9.5 16h.01M14.5 16h.01" />;
export const BulbIcon = () => <Line d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.900c.6.5.9 1.1.9 1.600h5.200c0-.5.3-1.1.9-1.600A6 6 0 0 0 12 3z" />;
export const UpIcon = () => <Line d="M12 20V4M5 11l7-7 7 7" />;
export const DownIcon = () => <Line d="M12 4v16M5 13l7 7 7-7" />;
export const BookIcon = () => <Line d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />;
export const EyeIcon = () => <Line d="M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />;
export const LevelIcon = () => <Line d="M5 20v-5M12 20V10M19 20V4" />;
export const DevicesIcon = () => <Line d="M13 17H3V5h16v3M9 21h4M16 11h5v10h-5z" />;
