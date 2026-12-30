/** About how wide Montserrat sets words in the view's pixels: capitals wide, the rest narrow, a space narrower. */
export function widthOf(text: string, size: number, spacing = 0): number {
  let width = 0;
  for (const letter of text) {
    const em = letter === ' ' ? 0.3 : letter === letter.toUpperCase() ? 0.8 : 0.62;
    width += em * size + spacing;
  }
  return width;
}
