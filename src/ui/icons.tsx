const Round = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" /><path d={d} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const OkIcon = () => <Round d="M7 12.5l3.4 3.4L17 9" />;
export const BadIcon = () => <Round d="M12 6v7.5M12 17v.6" />;
export const HintIcon = () => <Round d="M12 11v6.5M12 6.6v.5" />;
export const BackIcon = () => <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true"><path d="M12 4l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export const DeleteIcon = () => <svg viewBox="0 0 26 26" aria-hidden="true"><path d="M9 5h13v16H9L3 13zM12.5 10l6 6m0-6l-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
