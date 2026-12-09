import { For, Show, createSignal, createUniqueId, onCleanup } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { TextField } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { GameArt } from "./GameArt";
import type { Game } from "./tournamentApi";

/** Typing pauses this long before the catalogue is asked */
const WAIT = 300;

/**
 * The game field: type a name, and games from the catalogue (IGDB or Steam,
 * searched on the server) are offered with their art. Picking one fills the
 * name and keeps the catalogue game; typing on just keeps a name, so a game
 * the catalogue does not know (or a catalogue that is off) still works.
 */
export function GamePicker(props: {
  name: string;
  picked?: Game;
  maxlength: number;
  error?: string | false;
  onName: (name: string) => void;
  onPick: (game: Game | undefined) => void;
  onBlur?: () => void;
  search: (query: string) => Promise<Game[]>;
}) {
  const { t } = useLingui();
  const list = createUniqueId();
  const [results, setResults] = createSignal<Game[]>([]);
  const [open, setOpen] = createSignal(false);
  const [active, setActive] = createSignal(-1);
  const [searching, setSearching] = createSignal(false);

  let wait: ReturnType<typeof setTimeout> | undefined;
  let asked = 0;
  onCleanup(() => clearTimeout(wait));

  function typed(value: string) {
    props.onName(value);
    // a name changed by hand is no longer the catalogue's game
    if (props.picked && value.trim() !== props.picked.name)
      props.onPick(undefined);
    clearTimeout(wait);
    const query = value.trim();
    if (query.length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    wait = setTimeout(() => void look(query), WAIT);
  }

  async function look(query: string) {
    const mine = ++asked;
    setSearching(true);
    try {
      const found = await props.search(query);
      if (mine !== asked) return;
      setResults(found);
      setActive(-1);
      setOpen(found.length > 0);
    } catch {
      // the catalogue is off or did not answer: the name alone is fine
      if (mine === asked) {
        setResults([]);
        setOpen(false);
      }
    } finally {
      if (mine === asked) setSearching(false);
    }
  }

  function pick(game: Game) {
    clearTimeout(wait);
    asked++;
    props.onName(game.name);
    props.onPick(game);
    setOpen(false);
    setResults([]);
  }

  function keys(event: KeyboardEvent) {
    if (!open()) return;
    const count = results().length;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((active() + 1) % count);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((active() - 1 + count) % count);
    } else if (event.key === "Enter" && active() >= 0) {
      event.preventDefault();
      pick(results()[active()]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <Wrap data-testid="game-picker">
      <TextField
        label={t`Game`}
        value={props.name}
        maxlength={props.maxlength}
        required
        autocomplete="off"
        placeholder={t`e.g. EA SPORTS FC, Valorant, Chess`}
        error={props.error}
        role="combobox"
        aria-expanded={open()}
        aria-controls={list}
        aria-autocomplete="list"
        aria-activedescendant={
          open() && active() >= 0 ? `${list}-${active()}` : undefined
        }
        onInput={(event) => typed(event.currentTarget.value)}
        onKeyDown={keys}
        onBlur={() => {
          // a click on a result lands before the list closes
          setTimeout(() => setOpen(false), 150);
          props.onBlur?.();
        }}
        data-testid="field-game"
      />
      <Show when={open()}>
        <Results id={list} role="listbox" aria-label={t`Games`}>
          <For each={results()}>
            {(game, index) => (
              <li
                id={`${list}-${index()}`}
                role="option"
                aria-selected={index() === active()}
                data-testid="game-result"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(game)}
              >
                <GameArt
                  tournament={{ game: { name: game.name }, game_ref: game }}
                  size={32}
                  radius="6px"
                />
                {/* the page's alignment, the name isolated (a Latin name
                    in an Arabic list still sits next to its art) */}
                <span data-name>
                  <bdi>{game.name}</bdi>
                </span>
                <small>{game.source === "Steam" ? "Steam" : "IGDB"}</small>
              </li>
            )}
          </For>
        </Results>
      </Show>
      <Show when={props.picked}>
        {(game) => (
          <Picked data-testid="game-picked">
            <GameArt
              tournament={{ game: { name: game().name }, game_ref: game() }}
              size={44}
              radius="8px"
            />
            <span data-name>
              <strong>
                <bdi>{game().name}</bdi>
              </strong>
              <small>
                {t`From the game catalogue: its art shows on the tournament.`}
              </small>
            </span>
            <button
              type="button"
              aria-label={t`Use the name only`}
              title={t`Use the name only`}
              data-testid="game-unpick"
              onClick={() => props.onPick(undefined)}
            >
              <Icon name="x" size={16} />
            </button>
          </Picked>
        )}
      </Show>
      <Show when={searching() && !open()}>
        <Hint aria-live="polite">{t`Looking for the game…`}</Hint>
      </Show>
    </Wrap>
  );
}

const Wrap = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
  },
});

const Results = styled("ul", {
  base: {
    position: "absolute",
    insetInline: 0,
    top: "calc(20px + 8px + var(--z-control-lg, 40px) + 4px)",
    zIndex: 20,
    margin: 0,
    padding: "4px",
    listStyle: "none",
    maxHeight: "280px",
    overflowY: "auto",
    borderRadius: "var(--z-radius, 10px)",
    border: "1px solid var(--z-card-border, var(--z-border-strong))",
    background: "var(--z-bg-raised)",
    boxShadow: "var(--z-shadow-menu, 0 8px 24px rgb(0 0 0 / 0.28))",
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "44px",
      paddingInline: "8px",
      borderRadius: "8px",
      cursor: "pointer",
      fontSize: "14px",
    },
    // only the name grows; the game art keeps its fixed tile
    "& li [data-name]": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& li small": { fontSize: "11px", color: "var(--z-fg-muted)" },
    "& li:hover, & li[aria-selected=true]": { background: "var(--z-hover)" },
  },
});

const Picked = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "8px",
    borderRadius: "var(--z-radius, 10px)",
    background: "var(--z-tile-bg, var(--z-bg-input))",
    "& > [data-name]": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& strong": {
      fontSize: "14px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
    "& button": {
      flex: "none",
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: 0,
      borderRadius: "8px",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      cursor: "pointer",
      _hover: { background: "var(--z-hover)", color: "var(--z-fg-primary)" },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
    },
  },
});

const Hint = styled("small", {
  base: { fontSize: "12px", color: "var(--z-fg-muted)" },
});
