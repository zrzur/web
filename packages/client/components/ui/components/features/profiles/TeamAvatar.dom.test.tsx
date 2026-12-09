import { render } from "solid-js/web";
import { afterEach, describe, expect, it } from "vitest";

import { TeamAvatar } from "./TeamAvatar";

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  document.body.innerHTML = "";
});

function draw(props: Parameters<typeof TeamAvatar>[0]) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const stop = render(() => <TeamAvatar {...props} />, host);
  const previous = dispose;
  dispose = () => {
    previous?.();
    stop();
  };
  const frame = host.firstElementChild as HTMLElement;
  return {
    letters: host.querySelector("[data-team-monogram]")?.textContent,
    colour: frame.style.getPropertyValue("--team-colour"),
  };
}

describe("TeamAvatar", () => {
  const team = {
    _id: "T1",
    name: "صقور الشمال R4",
    tag_colour: "#C0392B",
    level: 2,
  };

  it("draws a team the same on the team page and in an invite", () => {
    // the team page knows the perks and passes them; an invite does not
    const page = draw({ team, size: 72, colourAllowed: true });
    const invite = draw({ team, size: 40 });
    expect(invite).toEqual(page);
    expect(page.letters).toBe("ص\u200Cش");
    expect(page.colour.toUpperCase()).toBe("#C0392B");
  });

  it("keeps one tone for a team whose level allows no colour", () => {
    const low = { ...team, level: 0 };
    const a = draw({ team: low, size: 40 });
    const b = draw({ team: low, size: 48, colourAllowed: false });
    expect(a.colour).toBe(b.colour);
    expect(a.colour.toUpperCase()).not.toBe("#C0392B");
  });
});
