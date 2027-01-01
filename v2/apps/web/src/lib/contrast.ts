/** Higher WCAG contrast of black and white over an opaque six-digit sRGB fill. */
export function readableInk(hex: string) {
  const linear = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset+2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
  return (luminance + 0.05) ** 2 >= 0.0525 ? '#000000' : '#ffffff';
}
