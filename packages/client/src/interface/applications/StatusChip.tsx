import { styled } from "styled-system/jsx";

/**
 * Where an application stands: an outlined chip with a dot, as the
 * tournaments' status chips (one colour per state, the dot carries it)
 */
export const StatusChip = styled("span", {
  base: {
    flex: "none",
    display: "inline-flex",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: "6px",
    minHeight: "24px",
    paddingInline: "10px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle, var(--z-card-border))",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "16px",
    whiteSpace: "nowrap",
    color: "var(--z-fg-secondary)",
    "--chip-dot": "var(--z-fg-muted)",
    "&::before": {
      content: '""',
      width: "6px",
      height: "6px",
      flex: "none",
      borderRadius: "999px",
      background: "var(--chip-dot)",
    },
    "&[data-status=Pending]": {
      color: "var(--z-fg-primary)",
      "--chip-dot": "var(--z-warning)",
    },
    "&[data-status=Accepted]": {
      color: "var(--z-fg-primary)",
      "--chip-dot": "var(--z-status-success, var(--z-success))",
    },
    "&[data-status=Refused]": {
      color: "var(--z-danger)",
      borderColor: "color-mix(in srgb, var(--z-danger) 45%, transparent)",
      "--chip-dot": "var(--z-danger)",
    },
    "&[data-status=Withdrawn]": { color: "var(--z-fg-muted)" },
  },
});
