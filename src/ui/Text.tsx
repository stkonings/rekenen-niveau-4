/** Keeps "€ 8,50", "1,2 kg" and "0,15 x 30 = 4,5" on one line. */
export const glue = (s: string) => s.replace(/€ (?=\d)/g, '€\u00a0').replace(/(\d) (?=(kg|euro|km|ml|m²|liter|uur)\b)/g, '$1\u00a0').replace(/ ([:x=+-]) (?=\d)/g, '\u00a0$1\u00a0');
export const Text = ({ children }: { children: string }) => <>{glue(children)}</>;
