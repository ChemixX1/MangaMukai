export const cleanTitle = (text: string) => {
  if (!text) return '';
  return text.replace(/[-–]?\s*(Capitulo|Capítulo|Chapter|Volumen|Episodio)\s*\d+.*$/i, '').trim();
};
