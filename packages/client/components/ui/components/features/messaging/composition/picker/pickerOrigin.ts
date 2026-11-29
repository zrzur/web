/**
 * The corner a picker grows from: the side of its button. A placement's
 * "end" is the right in English and the left in Arabic.
 */
export function pickerOrigin(placement: string, rtl = isRightToLeft()) {
  const [side, align] = placement.split("-");
  const y = side === "bottom" ? "0%" : side === "top" ? "100%" : "50%";
  const end = rtl ? "0%" : "100%";
  const start = rtl ? "100%" : "0%";
  const x =
    side === "left"
      ? "100%"
      : side === "right"
        ? "0%"
        : align === "end"
          ? end
          : align === "start"
            ? start
            : "50%";
  return `${x} ${y}`;
}

const isRightToLeft = () =>
  typeof document !== "undefined" && document.documentElement.dir === "rtl";
