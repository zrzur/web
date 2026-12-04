import { describe, expect, it } from "vitest";

import type { TicketForm } from "./api";
import type { ComponentBlock } from "./design";
import { type FieldKind, cleanForm, fieldOf, formProblems } from "./form";

const words = {
  title: "title",
  label: "label",
  options: "options",
  none: "none",
  range: "range",
};

const form = (...components: ComponentBlock[]): TicketForm => ({
  custom_id: "zt:form",
  title: "Support",
  components,
});

const field = (component: ReturnType<typeof fieldOf>, label = "Why?") =>
  ({ type: "Field", label, component }) as ComponentBlock;

const KINDS: FieldKind[] = [
  "Short",
  "Paragraph",
  "StringSelect",
  "RadioGroup",
  "CheckboxGroup",
  "Checkbox",
  "UserSelect",
  "RoleSelect",
  "ChannelSelect",
];

describe("ticket forms", () => {
  it("accepts every kind of field as the builder makes it", () => {
    for (const kind of KINDS)
      expect(
        formProblems(
          form(field(fieldOf(kind, undefined, { first: "A", second: "B" }))),
          words,
        ),
        kind,
      ).toEqual([]);
  });

  it("needs a title, a field and a question", () => {
    expect(formProblems({ ...form(), title: " " }, words)).toEqual([
      "title",
      "none",
    ]);
    expect(formProblems(form(field(fieldOf("Short"), " ")), words)).toEqual([
      "label",
    ]);
  });

  it("refuses what the server refuses in choices", () => {
    const radio = fieldOf("RadioGroup") as { options: unknown[] };
    // one choice needs two to choose between
    expect(
      formProblems(
        form(field({ ...radio, options: radio.options.slice(0, 1) } as never)),
        words,
      ),
    ).toContain("options");
    // at most ten in a group
    const many = Array.from({ length: 11 }, (_, i) => ({
      label: `${i}`,
      value: `v${i}`,
    }));
    expect(
      formProblems(
        form(field({ ...fieldOf("CheckboxGroup"), options: many } as never)),
        words,
      ),
    ).toContain("options");
    // the same value twice
    expect(
      formProblems(
        form(
          field({
            ...fieldOf("StringSelect"),
            options: [
              { label: "a", value: "x" },
              { label: "b", value: "x" },
            ],
          } as never),
        ),
        words,
      ),
    ).toContain("options");
  });

  it("refuses a least above a most", () => {
    expect(
      formProblems(
        form(
          field({
            ...fieldOf("Short"),
            min_length: 50,
            max_length: 10,
          } as never),
        ),
        words,
      ),
    ).toEqual(["range"]);
    expect(
      formProblems(
        form(
          field({
            ...fieldOf("StringSelect"),
            min_values: 2,
            max_values: 1,
          } as never),
        ),
        words,
      ),
    ).toEqual(["range"]);
    // a menu asking for more than it offers
    expect(
      formProblems(
        form(
          field({
            ...fieldOf("StringSelect"),
            min_values: 1,
            max_values: 3,
          } as never),
        ),
        words,
      ),
    ).toEqual(["range"]);
  });

  it("keeps the choices when the kind of answer changes", () => {
    const menu = fieldOf("StringSelect", undefined, {
      first: "A",
      second: "B",
    });
    const radio = fieldOf("RadioGroup", menu) as {
      options: { label: string }[];
    };
    expect(radio.options.map((o) => o.label)).toEqual(["A", "B"]);
    expect((radio as unknown as { custom_id: string }).custom_id).toBe(
      (menu as { custom_id: string }).custom_id,
    );
  });

  it("cleans a form as the server keeps it", () => {
    const cleaned = cleanForm({
      custom_id: "anything",
      title: "  Support  ",
      components: [
        { type: "Text", content: "   " },
        { type: "Text", content: " Hello " },
        {
          type: "Field",
          label: " Why? ",
          description: "  ",
          component: { ...fieldOf("Short"), placeholder: "" },
        } as ComponentBlock,
      ],
    });
    expect(cleaned.custom_id).toBe("zt:form");
    expect(cleaned.title).toBe("Support");
    expect(cleaned.components).toHaveLength(2);
    expect(cleaned.components[0]).toEqual({ type: "Text", content: "Hello" });
    const f = cleaned.components[1] as Extract<
      ComponentBlock,
      { type: "Field" }
    >;
    expect(f.label).toBe("Why?");
    expect("description" in f).toBe(false);
    expect("placeholder" in f.component).toBe(false);
  });
});
