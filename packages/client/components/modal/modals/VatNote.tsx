import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

/**
 * "incl. VAT" under a price the buyer pays: one short line, the same in
 * every purchase window (Discover promotion, Wings, Feather)
 */
export function VatNote() {
  const { t } = useLingui();
  return <Vat data-vat-note>{t`incl. VAT`}</Vat>;
}

const Vat = styled("span", {
  base: {
    display: "block",
    marginBlockStart: "2px",
    fontSize: "11px",
    fontWeight: 500,
    lineHeight: "14px",
    color: "var(--z-fg-muted)",
  },
});
