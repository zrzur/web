import {
  For,
  Index,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  untrack,
} from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { regionChoices } from "@revolt/client/regions";
import { noteTeam } from "@revolt/client/teamTags";
import {
  type TeamCrest as Crest,
  type Team,
  type TeamDraftBody,
  TEAM_BADGES,
  TEAM_CREST_ARENA,
  TEAM_CREST_BEASTS,
  TEAM_CREST_COLOURS,
  TEAM_CREST_LEVANT,
  TEAM_CREST_SHAPES,
  TEAM_CREST_SKY,
  TEAM_LANGUAGES,
  TEAM_LIMITS,
  TOP_TEAM_LIMITS,
  normaliseTag,
  teamApi,
  teamBadgeOf,
  teamDraftProblems,
  teamFileId,
  teamFileUrl,
  teamLimits,
  unlockLevel,
} from "@revolt/client/teams";
import { useNavigate } from "@revolt/routing";
import {
  Button,
  FloatingSelect,
  Header,
  MenuItem,
  Segmented,
  TextField,
  Toggle,
} from "@revolt/ui";
import { ColourWell } from "@revolt/ui/components/design";
import { TeamBadge } from "@revolt/ui/components/features/profiles/TeamBadge";
import {
  CREST_COLOURS,
  CREST_SHAPES,
  TeamCrest,
} from "@revolt/ui/components/features/profiles/TeamCrest";
import { TeamTag } from "@revolt/ui/components/features/profiles/TeamTag";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTeamLabels } from "./labels";
import {
  Actions,
  BackLink,
  Body,
  Box,
  Chip,
  FormGrid,
  LevelLock,
  Loading,
  Note,
  Page,
  TeamLogo,
  TeamProblem,
  Title,
} from "./parts";

type Draft = {
  name: string;
  tag: string;
  description: string;
  games: string[];
  region: string;
  languages: string[];
  logo?: string;
  banner?: string;
  crest: Crest;
  /** The home server's id */
  server: string;
  tagColour: string;
  tagBadge: string;
  open: boolean;
  note: string;
  questions: string[];
};

const EMPTY: Draft = {
  name: "",
  tag: "",
  description: "",
  games: [],
  region: "All",
  languages: [],
  crest: { shape: "blade", symbol: "crossed-swords", colour: "raspberry" },
  server: "",
  tagColour: "",
  tagBadge: "",
  open: true,
  note: "",
  questions: [],
};

function draftOf(team: Team): Draft {
  return {
    name: team.name,
    tag: team.tag,
    description: team.description ?? "",
    games: [...team.games],
    region: team.region ?? "All",
    languages: [...team.languages],
    logo: teamFileId(team.logo),
    banner: teamFileId(team.banner),
    crest: team.crest ?? { ...EMPTY.crest },
    // a home that is gone (the team has `server` but no `home`) is no home:
    // the captain picks a new one
    server: team.home ? (team.server ?? "") : "",
    tagColour: team.tag_colour ?? "",
    tagBadge: team.tag_badge ?? "",
    open: team.recruiting.open,
    note: team.recruiting.note ?? "",
    questions: [...team.recruiting.questions],
  };
}

/**
 * Create a team, or (captain) change one: its look, what it plays and how
 * it recruits. Creating stays free and simple; the looks the team's Wings
 * unlock (badge, banner, tag colour, animated logo, more questions) show a
 * lock with the level they need, and the way to give Wings.
 */
export function TeamForm(props: { teamId?: string }) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useTeamLabels();
  const api = () => teamApi(client());
  const mediaUrl = () => client().configuration?.features.autumn.url;

  const [original, setOriginal] = createSignal<Team>();
  const [draft, setDraft] = createSignal<Draft>({ ...EMPTY });
  const [loading, setLoading] = createSignal(!!props.teamId);
  const [error, setError] = createSignal<unknown>();
  const [pending, setPending] = createSignal(false);
  const [uploading, setUploading] = createSignal<"logo" | "banner">();
  const [previews, setPreviews] = createSignal<{
    logo?: string;
    banner?: string;
  }>({});
  const [tried, setTried] = createSignal(false);
  const [game, setGame] = createSignal("");

  createEffect(
    on(
      () => props.teamId,
      async (id) => {
        if (!id) return;
        setLoading(true);
        try {
          const team = await api().get(id);
          setOriginal(team);
          setDraft(draftOf(team));
        } catch (err) {
          setError(err);
        } finally {
          setLoading(false);
        }
      },
    ),
  );

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft({ ...draft(), [key]: value });

  // a new team has no Wings yet: its level is 0 (the server may say more)
  const limits = () =>
    original() ? teamLimits(original()) : teamLimits({ level: 0 });
  const hint = () => limits().questions < TOP_TEAM_LIMITS.questions;
  const problems = createMemo(() =>
    teamDraftProblems({
      ...draft(),
      questions: draft().questions,
    }),
  );
  const shown = (key: keyof ReturnType<typeof problems>) =>
    tried() || key !== "name" ? problems()[key] : undefined;
  /** A team belongs to its server: once it has a living home, it stays */
  const locked = () => !!original()?.home;
  /**
   * The servers a team can be made for: the ones the person owns (only a
   * server's owner makes its team, one per server). A team that has its
   * home shows just that one.
   */
  const servers = () => {
    const home = original()?.home;
    if (home) return [{ id: home._id, name: home.name }];
    const me = client().user?.id;
    return client()
      .servers.toList()
      .filter((server) => server.ownerId === me)
      .map((server) => ({ id: server.id, name: server.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  };
  const homeMissing = () => !draft().server;
  const valid = () => Object.keys(problems()).length === 0 && !homeMissing();
  const setCrest = <K extends keyof Crest>(key: K, value: Crest[K]) =>
    set("crest", { ...draft().crest, [key]: value });
  /** The collection shown in the symbol picker: the one of the symbol */
  const [crestSet, setCrestSet] = createSignal<CrestSet>(
    setOf(untrack(() => draft().crest.symbol)),
  );
  // an edited team shows the collection of its own symbol once it loads
  createEffect(
    on(loading, (now, before) => {
      if (before && !now) setCrestSet(setOf(draft().crest.symbol));
    }),
  );
  const setSymbols = (): readonly string[] =>
    ({
      arena: TEAM_CREST_ARENA,
      sky: TEAM_CREST_SKY,
      levant: TEAM_CREST_LEVANT,
      beasts: TEAM_CREST_BEASTS,
      classic: TEAM_BADGES,
    })[crestSet()];

  async function upload(kind: "logo" | "banner", file?: File) {
    if (!file) return;
    setUploading(kind);
    setError(undefined);
    try {
      const id = await client().uploadFile(
        kind === "logo" ? "icons" : "banners",
        file,
        mediaUrl(),
      );
      set(kind, id);
      setPreviews({ ...previews(), [kind]: URL.createObjectURL(file) });
    } catch (err) {
      setError(err);
    } finally {
      setUploading(undefined);
    }
  }

  function addGame() {
    const name = game().trim().slice(0, TEAM_LIMITS.game);
    if (!name || draft().games.length >= TEAM_LIMITS.games) return;
    if (
      draft().games.some((known) => known.toLowerCase() === name.toLowerCase())
    )
      return setGame("");
    set("games", [...draft().games, name]);
    setGame("");
  }

  function bodyOf(value: Draft): TeamDraftBody {
    const before = original();
    const body: TeamDraftBody = {
      name: value.name.trim(),
      tag: normaliseTag(value.tag),
      description: value.description.trim(),
      games: value.games,
      region: value.region,
      languages: value.languages,
      recruiting: {
        open: value.open,
        games: value.games,
        note: value.note.trim(),
        questions: value.questions
          .map((question) => question.trim())
          .filter(Boolean)
          .slice(0, limits().questions),
      },
    };
    const remove: NonNullable<TeamDraftBody["remove"]> = [];
    const crest = before?.crest;
    if (
      !crest ||
      crest.shape !== value.crest.shape ||
      crest.symbol !== value.crest.symbol ||
      crest.colour !== value.crest.colour
    )
      body.crest = value.crest;
    if (value.server && value.server !== (before?.server ?? ""))
      body.server = value.server;
    if (value.logo && value.logo !== teamFileId(before?.logo))
      body.logo = value.logo;
    if (value.banner && value.banner !== teamFileId(before?.banner))
      body.banner = value.banner;
    if (before?.logo && !value.logo) remove.push("Logo");
    if (before?.banner && !value.banner) remove.push("Banner");
    if (value.tagColour && limits().tag_colour)
      body.tag_colour = value.tagColour;
    if (before?.tag_colour && !value.tagColour) remove.push("TagColour");
    if (
      before &&
      limits().badge &&
      value.tagBadge &&
      value.tagBadge !== (before.tag_badge ?? "")
    )
      body.tag_badge = value.tagBadge;
    if (remove.length) body.remove = remove;
    return body;
  }

  async function submit(event?: Event) {
    event?.preventDefault();
    setTried(true);
    if (!valid() || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      const saved = original()
        ? await api().edit(original()!._id, bodyOf(draft()))
        : await api().create(bodyOf(draft()));
      noteTeam(saved);
      navigate(`/team/${saved._id ?? original()?._id}`);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const back = () => (props.teamId ? `/team/${props.teamId}` : "/teams");
  const logoUrl = () =>
    previews().logo ??
    (draft().logo
      ? teamFileUrl(mediaUrl(), original()?.logo ?? draft().logo, "icons")
      : undefined);
  const bannerUrl = () =>
    previews().banner ??
    (draft().banner
      ? teamFileUrl(mediaUrl(), original()?.banner ?? draft().banner, "banners")
      : undefined);

  return (
    <Page data-testid="team-form">
      <Header placement="primary">
        <Title>
          <BackLink
            href={back()}
            aria-label={t`Back`}
            onClick={(event) => {
              event.preventDefault();
              navigate(back());
            }}
          >
            <Icon name="arrow-left" size={20} />
          </BackLink>
          <Icon name="users-three" size={20} />
          <h1>
            <Show when={props.teamId} fallback={<Trans>Create a team</Trans>}>
              <Trans>Edit team</Trans>
            </Show>
          </h1>
        </Title>
      </Header>
      <Body>
        <Show when={!loading()} fallback={<Loading />}>
          <form onSubmit={submit} novalidate>
            <Stack>
              <Box>
                <h2>
                  <Trans>Name and tag</Trans>
                </h2>
                <CrestMaker data-testid="team-crest-maker">
                  <CrestStage>
                    <Show
                      when={logoUrl()}
                      fallback={
                        <TeamCrest
                          crest={draft().crest}
                          size={112}
                          label={t`Team crest`}
                        />
                      }
                    >
                      <TeamLogo
                        url={logoUrl()}
                        name={draft().name || "?"}
                        size={96}
                      />
                    </Show>
                    <Show when={draft().logo}>
                      <Button
                        size="sm"
                        variant="text"
                        onPress={() => {
                          set("logo", undefined);
                          setPreviews({ ...previews(), logo: undefined });
                        }}
                        data-testid="team-logo-remove"
                      >
                        <Trans>Use a crest instead</Trans>
                      </Button>
                    </Show>
                  </CrestStage>
                  <CrestPickers>
                    <CrestGroup role="radiogroup" aria-label={t`Shape`}>
                      <span>
                        <Trans>Shape</Trans>
                      </span>
                      <div>
                        <For each={TEAM_CREST_SHAPES}>
                          {(shape) => (
                            <CrestChoice
                              type="button"
                              role="radio"
                              aria-checked={draft().crest.shape === shape}
                              aria-label={labels.crestShape(shape)}
                              title={labels.crestShape(shape)}
                              data-testid={`team-crest-shape-${shape}`}
                              onClick={() => setCrest("shape", shape)}
                            >
                              <svg width="26" height="26" viewBox="0 0 64 64">
                                <path
                                  d={CREST_SHAPES[shape]}
                                  fill="currentColor"
                                />
                              </svg>
                            </CrestChoice>
                          )}
                        </For>
                      </div>
                    </CrestGroup>
                    <CrestGroup role="radiogroup" aria-label={t`Symbol`}>
                      <CrestHead>
                        <span>
                          <Trans>Symbol</Trans>
                        </span>
                        <Segmented<CrestSet>
                          aria-label={t`Collection`}
                          value={crestSet()}
                          onChange={setCrestSet}
                          options={[
                            {
                              value: "arena",
                              label: t({
                                message: "Arena",
                                context: "crest collection",
                              }),
                            },
                            {
                              value: "sky",
                              label: t({
                                message: "Sky",
                                context: "crest collection",
                              }),
                            },
                            {
                              value: "levant",
                              label: t({
                                message: "Levant",
                                context: "crest collection",
                              }),
                            },
                            {
                              value: "beasts",
                              label: t({
                                message: "Beasts",
                                context: "crest collection",
                              }),
                            },
                            {
                              value: "classic",
                              label: t({
                                message: "Classic",
                                context: "crest collection",
                              }),
                            },
                          ]}
                        />
                      </CrestHead>
                      <div data-testid={`team-crest-set-${crestSet()}`}>
                        <For each={setSymbols()}>
                          {(symbol) => (
                            <CrestChoice
                              type="button"
                              role="radio"
                              data-figure={
                                crestSet() !== "classic" || undefined
                              }
                              aria-checked={draft().crest.symbol === symbol}
                              aria-label={labels.crestFigure(symbol)}
                              title={labels.crestFigure(symbol)}
                              data-testid={`team-crest-symbol-${symbol}`}
                              onClick={() => setCrest("symbol", symbol)}
                            >
                              <Show
                                when={crestSet() !== "classic"}
                                fallback={
                                  <TeamBadge
                                    name={teamBadgeOf(symbol)}
                                    size={20}
                                  />
                                }
                              >
                                <TeamCrest
                                  crest={{ ...draft().crest, symbol }}
                                  size={40}
                                />
                              </Show>
                            </CrestChoice>
                          )}
                        </For>
                      </div>
                    </CrestGroup>
                    <CrestGroup role="radiogroup" aria-label={t`Colour`}>
                      <span>
                        <Trans>Colour</Trans>
                      </span>
                      <div>
                        <For each={TEAM_CREST_COLOURS}>
                          {(colour) => (
                            <CrestSwatch
                              type="button"
                              role="radio"
                              aria-checked={draft().crest.colour === colour}
                              aria-label={labels.crestColour(colour)}
                              title={labels.crestColour(colour)}
                              data-testid={`team-crest-colour-${colour}`}
                              onClick={() => setCrest("colour", colour)}
                              style={{
                                background: CREST_COLOURS[colour].flat,
                              }}
                            />
                          )}
                        </For>
                      </div>
                    </CrestGroup>
                    <CrestGroup role="radiogroup" aria-label={t`Second colour`}>
                      <span>
                        <Trans>Second colour</Trans>
                      </span>
                      <div>
                        <CrestChoice
                          type="button"
                          role="radio"
                          aria-checked={!draft().crest.accent}
                          data-testid="team-crest-accent-auto"
                          onClick={() => setCrest("accent", undefined)}
                          data-chip
                        >
                          <Trans context="crest colour">Automatic</Trans>
                        </CrestChoice>
                        <For each={TEAM_CREST_COLOURS}>
                          {(colour) => (
                            <CrestSwatch
                              type="button"
                              role="radio"
                              aria-checked={draft().crest.accent === colour}
                              aria-label={labels.crestColour(colour)}
                              title={labels.crestColour(colour)}
                              data-testid={`team-crest-accent-${colour}`}
                              onClick={() => setCrest("accent", colour)}
                              style={{
                                background: CREST_COLOURS[colour].flat,
                              }}
                            />
                          )}
                        </For>
                      </div>
                    </CrestGroup>
                  </CrestPickers>
                </CrestMaker>
                <FieldGroup>
                  <span>
                    <Trans>Home server</Trans>
                  </span>
                  <FloatingSelect
                    aria-label={t`Home server`}
                    value={draft().server}
                    disabled={locked()}
                    onChange={(event) =>
                      set("server", event.currentTarget.value)
                    }
                    data-testid="team-field-server"
                  >
                    {/* the select reads its items as elements: no <Show> here */}
                    <For
                      each={[
                        ...(draft().server
                          ? []
                          : [{ id: "", name: t`Choose a server` }]),
                        ...servers(),
                      ]}
                    >
                      {(server) => (
                        <MenuItem value={server.id}>{server.name}</MenuItem>
                      )}
                    </For>
                  </FloatingSelect>
                  <small
                    data-testid="team-server-note"
                    data-problem={tried() && homeMissing() ? "" : undefined}
                  >
                    <Show
                      when={tried() && homeMissing()}
                      fallback={
                        <Show
                          when={locked()}
                          fallback={
                            <Trans>
                              Only a server's owner can make a team for it, one
                              team per server.
                            </Trans>
                          }
                        >
                          <Trans>
                            A team belongs to its server and stays with it.
                          </Trans>
                        </Show>
                      }
                    >
                      <Trans>Choose the server your team belongs to.</Trans>
                    </Show>
                  </small>
                </FieldGroup>
                <FormGrid>
                  <TextField
                    label={t`Team name`}
                    value={draft().name}
                    maxlength={TEAM_LIMITS.nameMax}
                    counter
                    required
                    error={shown("name") && labels.problem(shown("name")!)}
                    onInput={(event) => set("name", event.currentTarget.value)}
                    data-testid="team-field-name"
                  />
                  <TextField
                    label={t`Tag`}
                    value={draft().tag}
                    maxlength={TEAM_LIMITS.tagMax}
                    counter
                    required
                    dir="ltr"
                    placeholder="ZRZ"
                    error={
                      draft().tag && shown("tag")
                        ? labels.problem(shown("tag")!)
                        : undefined
                    }
                    onInput={(event) =>
                      set("tag", normaliseTag(event.currentTarget.value))
                    }
                    data-testid="team-field-tag"
                  />
                </FormGrid>
                <Show when={draft().tag && !problems().tag}>
                  <Note data-testid="team-tag-preview">
                    <Trans>After your name:</Trans>{" "}
                    <bdi>{client().user?.displayName}</bdi>{" "}
                    <TeamTag
                      team={{
                        _id: original()?._id,
                        tag: normaliseTag(draft().tag),
                        name: draft().name,
                        tag_badge: limits().badge
                          ? draft().tagBadge || undefined
                          : undefined,
                        tag_colour:
                          limits().tag_colour && draft().tagColour
                            ? draft().tagColour
                            : undefined,
                      }}
                      inert
                      plain={!original()}
                    />
                  </Note>
                </Show>
                <Show when={original()}>
                  <FieldGroup>
                    <span id="team-badge-label">
                      <Trans>Badge</Trans>
                    </span>
                    <Show
                      when={limits().badge}
                      fallback={
                        <LevelLock
                          level={unlockLevel("badge")}
                          team={original()}
                          testId="team-badge-lock"
                        />
                      }
                    >
                      <BadgePicker
                        role="radiogroup"
                        aria-labelledby="team-badge-label"
                        data-testid="team-badge-picker"
                        style={
                          limits().tag_colour && draft().tagColour
                            ? { "--team-tag": draft().tagColour }
                            : undefined
                        }
                      >
                        <For each={TEAM_BADGES}>
                          {(badge) => (
                            <button
                              type="button"
                              role="radio"
                              aria-checked={
                                (draft().tagBadge || "shield") === badge
                              }
                              aria-label={labels.badge(badge)}
                              title={labels.badge(badge)}
                              data-badge={badge}
                              onClick={() => set("tagBadge", badge)}
                            >
                              <TeamBadge name={badge} size={18} />
                            </button>
                          )}
                        </For>
                      </BadgePicker>
                    </Show>
                  </FieldGroup>
                  <FieldGroup>
                    <span>
                      <Trans>Tag colour</Trans>
                    </span>
                    <Show
                      when={limits().tag_colour}
                      fallback={
                        <LevelLock
                          level={unlockLevel("tag_colour")}
                          team={original()}
                          testId="team-colour-lock"
                        />
                      }
                    >
                      <Actions>
                        <ColourWell
                          label={t`Tag colour`}
                          value={draft().tagColour || "#e0195f"}
                          onInput={(colour) => set("tagColour", colour)}
                        />
                        <Show when={draft().tagColour}>
                          <Button
                            size="sm"
                            variant="tonal"
                            data-testid="team-colour-default"
                            onPress={() => set("tagColour", "")}
                          >
                            <Icon name="arrow-counter-clockwise" size={16} />
                            <Trans>Default colour</Trans>
                          </Button>
                        </Show>
                      </Actions>
                    </Show>
                  </FieldGroup>
                </Show>
              </Box>

              <Box>
                <h2>
                  <Trans>Banner</Trans>
                </h2>
                <Show
                  when={limits().banner}
                  fallback={
                    <Note>
                      <Show
                        when={original()}
                        fallback={
                          <Trans>
                            A banner comes with team level{" "}
                            {unlockLevel("banner")}. Without one, Discover draws
                            one from the team colour.
                          </Trans>
                        }
                      >
                        <LevelLock
                          level={unlockLevel("banner")}
                          team={original()}
                          testId="team-banner-hint"
                        />
                      </Show>
                    </Note>
                  }
                >
                  <Show when={bannerUrl()}>
                    <BannerPreview
                      style={{ "background-image": `url("${bannerUrl()}")` }}
                      role="img"
                      aria-label={t`Team banner`}
                    />
                  </Show>
                  <Actions>
                    <FileButton data-testid="team-banner-upload">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(event) =>
                          void upload(
                            "banner",
                            event.currentTarget.files?.[0] ?? undefined,
                          )
                        }
                      />
                      <Icon name="upload-simple" size={16} />
                      <Show
                        when={uploading() === "banner"}
                        fallback={<Trans>Upload banner</Trans>}
                      >
                        <Trans>Uploading…</Trans>
                      </Show>
                    </FileButton>
                    <Show when={draft().banner}>
                      <Button
                        size="sm"
                        variant="text"
                        onPress={() => {
                          set("banner", undefined);
                          setPreviews({ ...previews(), banner: undefined });
                        }}
                      >
                        <Trans>Remove</Trans>
                      </Button>
                    </Show>
                  </Actions>
                </Show>
              </Box>

              <Box>
                <h2>
                  <Trans>About the team</Trans>
                </h2>
                <TextField
                  label={t`Description`}
                  value={draft().description}
                  autosize
                  min-rows={3}
                  max-rows={10}
                  maxlength={TEAM_LIMITS.description}
                  counter
                  error={
                    shown("description") &&
                    labels.problem(shown("description")!)
                  }
                  placeholder={t`What you play, when you play and what you are looking for.`}
                  onInput={(event) =>
                    set("description", event.currentTarget.value)
                  }
                  data-testid="team-field-description"
                />
                <FieldGroup>
                  <span>
                    <Trans>Games</Trans>
                  </span>
                  <Show when={draft().games.length}>
                    <Actions data-testid="team-games">
                      <For each={draft().games}>
                        {(name) => (
                          <Chip>
                            <bdi>{name}</bdi>
                            <RemoveChip
                              type="button"
                              aria-label={t`Remove ${name}`}
                              onClick={() =>
                                set(
                                  "games",
                                  draft().games.filter((g) => g !== name),
                                )
                              }
                            >
                              <Icon name="x" size={14} />
                            </RemoveChip>
                          </Chip>
                        )}
                      </For>
                    </Actions>
                  </Show>
                  <Show when={draft().games.length < TEAM_LIMITS.games}>
                    <GameRow>
                      <TextField
                        aria-label={t`Add a game`}
                        value={game()}
                        maxlength={TEAM_LIMITS.game}
                        placeholder={t`e.g. EA SPORTS FC, Valorant, Chess`}
                        onInput={(event) => setGame(event.currentTarget.value)}
                        onKeyDown={(event: KeyboardEvent) => {
                          if (event.key !== "Enter") return;
                          event.preventDefault();
                          addGame();
                        }}
                        data-testid="team-field-game"
                      />
                      <Button
                        size="sm"
                        variant="tonal"
                        isDisabled={!game().trim()}
                        onPress={addGame}
                      >
                        <Trans>Add</Trans>
                      </Button>
                    </GameRow>
                  </Show>
                  <small>
                    <Plural
                      value={TEAM_LIMITS.games}
                      one="Up to # game."
                      other="Up to # games."
                    />
                  </small>
                </FieldGroup>
                <FormGrid>
                  <FieldGroup>
                    <span>
                      <Trans>Region</Trans>
                    </span>
                    <FloatingSelect
                      aria-label={t`Region`}
                      value={draft().region}
                      onChange={(event) =>
                        set("region", event.currentTarget.value)
                      }
                    >
                      <For each={regionChoices(draft().region)}>
                        {(region) => (
                          <MenuItem value={region}>
                            {labels.region(region)}
                          </MenuItem>
                        )}
                      </For>
                    </FloatingSelect>
                  </FieldGroup>
                </FormGrid>
                <FieldGroup>
                  <span>
                    <Trans>Languages</Trans>
                  </span>
                  <Actions role="group" aria-label={t`Languages`}>
                    <For each={TEAM_LANGUAGES}>
                      {(code) => (
                        <PickChip
                          type="button"
                          aria-pressed={draft().languages.includes(code)}
                          onClick={() =>
                            set(
                              "languages",
                              draft().languages.includes(code)
                                ? draft().languages.filter((c) => c !== code)
                                : [...draft().languages, code],
                            )
                          }
                        >
                          {labels.language(code)}
                        </PickChip>
                      )}
                    </For>
                  </Actions>
                </FieldGroup>
              </Box>

              <Box>
                <h2>
                  <Trans>Recruiting</Trans>
                </h2>
                <ToggleRow>
                  <span>
                    <strong>
                      <Trans>Open for applications</Trans>
                    </strong>
                    <Note>
                      <Trans>
                        The team shows in "Recruiting now" on Discover, and
                        players can apply from its page.
                      </Trans>
                    </Note>
                  </span>
                  <Toggle
                    checked={draft().open}
                    onChange={() => set("open", !draft().open)}
                    aria-label={t`Open for applications`}
                    data-testid="team-field-open"
                  />
                </ToggleRow>
                <Show when={draft().open}>
                  <TextField
                    label={t`Note for players (optional)`}
                    value={draft().note}
                    maxlength={TEAM_LIMITS.note}
                    counter
                    placeholder={t`e.g. We play weekday evenings and need a goalkeeper.`}
                    onInput={(event) => set("note", event.currentTarget.value)}
                  />
                  <Index each={draft().questions}>
                    {(question, index) => (
                      <GameRow>
                        <TextField
                          label={t`Question ${index + 1}`}
                          value={question()}
                          maxlength={TEAM_LIMITS.question}
                          counter
                          error={
                            [...question()].length > TEAM_LIMITS.question
                              ? labels.problem("question_length")
                              : undefined
                          }
                          onInput={(event) => {
                            const next = [...draft().questions];
                            next[index] = event.currentTarget.value;
                            set("questions", next);
                          }}
                          data-testid="team-field-question"
                        />
                        <Button
                          size="sm"
                          variant="text"
                          aria-label={t`Remove question ${index + 1}`}
                          onPress={() =>
                            set(
                              "questions",
                              draft().questions.filter((_, i) => i !== index),
                            )
                          }
                        >
                          <Icon name="x" size={16} />
                        </Button>
                      </GameRow>
                    )}
                  </Index>
                  <Actions>
                    <Show when={draft().questions.length < limits().questions}>
                      <Button
                        size="sm"
                        variant="tonal"
                        data-testid="team-add-question"
                        onPress={() =>
                          set("questions", [...draft().questions, ""])
                        }
                      >
                        <Icon name="plus" size={16} />
                        <Trans>Add a question</Trans>
                      </Button>
                    </Show>
                    <Show when={hint() && original()}>
                      <Note>
                        <Plural
                          value={TOP_TEAM_LIMITS.questions}
                          one="Up to # question from a higher level."
                          other="Up to # questions from a higher level."
                        />{" "}
                        <LevelLock
                          level={unlockLevel("members")}
                          team={original()}
                          testId="team-questions-hint"
                        />
                      </Note>
                    </Show>
                  </Actions>
                </Show>
              </Box>

              <Show when={!original()}>
                <Note>
                  <Icon name="info" size={14} />{" "}
                  <Plural
                    value={TEAM_LIMITS.teamsPerUser}
                    one="You become the captain. A person can be in up to # team."
                    other="You become the captain. A person can be in up to # teams."
                  />
                </Note>
              </Show>
              <Show when={error()}>
                <TeamProblem error={error()} />
              </Show>
              <Actions>
                <Button
                  type="submit"
                  size="sm"
                  variant="filled"
                  isDisabled={pending() || !!uploading()}
                  data-testid="team-submit"
                  onPress={() => void submit()}
                >
                  <Show when={original()} fallback={<Trans>Create team</Trans>}>
                    <Trans>Save</Trans>
                  </Show>
                </Button>
                <Button
                  size="sm"
                  variant="text"
                  onPress={() => navigate(back())}
                >
                  <Trans>Cancel</Trans>
                </Button>
              </Actions>
            </Stack>
          </form>
        </Show>
      </Body>
    </Page>
  );
}

/** A heading over a group of controls (a label would wrap only one) */
const FieldGroup = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: 0,
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    "& small": {
      fontSize: "12px",
      fontWeight: 400,
      color: "var(--z-fg-muted)",
    },
  },
});

const Stack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
  },
});

/** The badge icons, one button each; the chosen one in the tag colour */
/** The 24 badges in an even grid: 12 × 2, on phones 8 × 3 */
const BadgePicker = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(12, 36px)",
    gap: "6px",
    justifyContent: "start",
    "@media (max-width: 640px)": {
      gridTemplateColumns: "repeat(8, minmax(0, 44px))",
    },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      borderRadius: "10px",
      border: "1px solid var(--z-btn-surface-border)",
      background: "var(--z-btn-surface-bg)",
      color: "var(--z-fg-secondary)",
      cursor: "pointer",
      _hover: { color: "var(--z-fg-primary)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "1px",
      },
      "&[aria-checked=true]": {
        color: "var(--team-tag, var(--z-accent))",
        borderColor: "var(--team-tag, var(--z-accent))",
        background:
          "color-mix(in srgb, var(--team-tag, var(--z-accent)) 14%, transparent)",
      },
      "@media (max-width: 640px)": { width: "100%", height: "44px" },
    },
  },
});

type CrestSet = "arena" | "sky" | "levant" | "beasts" | "classic";

/** The collection a symbol belongs to */
function setOf(symbol: string): CrestSet {
  const sets = {
    arena: TEAM_CREST_ARENA,
    sky: TEAM_CREST_SKY,
    levant: TEAM_CREST_LEVANT,
    beasts: TEAM_CREST_BEASTS,
  } as const;
  for (const [set, list] of Object.entries(sets))
    if ((list as readonly string[]).includes(symbol)) return set as CrestSet;
  return "classic";
}

const CrestHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "6px 12px",
    "& > span": {
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
    },
  },
});

/** The crest: a large preview beside its three pickers */
const CrestMaker = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "auto 1fr",
    gap: "20px",
    alignItems: "start",
    padding: "16px",
    borderRadius: "var(--z-box-radius, 16px)",
    background:
      "radial-gradient(120% 100% at 0% 0%, color-mix(in srgb, var(--z-accent) 10%, transparent), transparent 60%), var(--z-box-inner, transparent)",
    border: "1px solid var(--z-box-border, var(--z-border))",
    "@media (max-width: 560px)": { gridTemplateColumns: "1fr" },
  },
});

const CrestStage = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    width: "128px",
    paddingBlock: "4px",
    "& > svg": { filter: "drop-shadow(0 8px 14px rgb(0 0 0 / 28%))" },
    "@media (max-width: 560px)": { width: "100%" },
  },
});

const CrestPickers = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px", minWidth: 0 },
});

const CrestGroup = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& > span": {
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
    },
    "& > div": { display: "flex", flexWrap: "wrap", gap: "6px" },
  },
});

const CrestChoice = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    padding: 0,
    borderRadius: "10px",
    border: "1px solid var(--z-box-border, var(--z-border))",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    cursor: "pointer",
    transition: "background .12s, color .12s, border-color .12s",
    _hover: {
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
      color: "var(--z-fg-primary)",
    },
    "&[aria-checked=true]": {
      borderColor: "var(--z-accent)",
      background: "color-mix(in srgb, var(--z-accent) 16%, transparent)",
      color: "var(--z-accent-text, var(--z-accent))",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    // a drawn figure is shown as the crest it makes
    "&[data-figure]": { width: "50px", height: "50px", borderRadius: "12px" },
    // a word among the colour swatches, as tall as they are
    "&[data-chip]": {
      width: "auto",
      height: "28px",
      paddingInline: "10px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 600,
      fontFamily: "inherit",
    },
  },
});

const CrestSwatch = styled("button", {
  base: {
    width: "28px",
    height: "28px",
    padding: 0,
    borderRadius: "999px",
    border: "2px solid transparent",
    boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 18%)",
    cursor: "pointer",
    "&[aria-checked=true]": {
      outline: "2px solid var(--z-fg-primary)",
      outlineOffset: "2px",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** A button that opens the file picker (the input covers it) */
const FileButton = styled("label", {
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "32px",
    paddingInline: "12px",
    // the app's Button shape (sm, tonal), not a pill
    borderRadius: "var(--z-radius, 10px)",
    background: "var(--z-btn-surface-bg)",
    border: "1px solid var(--z-btn-surface-border)",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-fg-primary)",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    _hover: { background: "var(--z-nav-hover)" },
    "&:focus-within": { outline: "2px solid var(--z-focus)" },
    _phone: { minHeight: "44px" },
    "& input": {
      position: "absolute",
      inset: 0,
      opacity: 0,
      cursor: "pointer",
      width: "100%",
    },
  },
});

const BannerPreview = styled("div", {
  base: {
    height: "120px",
    borderRadius: "var(--z-radius-md, 10px)",
    backgroundColor: "var(--z-bg-input)",
    backgroundSize: "cover",
    backgroundPosition: "center",
  },
});

const GameRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    gap: "8px",
    "& > :first-child": { flex: 1, minWidth: 0 },
  },
});

const RemoveChip = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "18px",
    height: "18px",
    padding: 0,
    border: 0,
    borderRadius: "999px",
    background: "none",
    cursor: "pointer",
    "--z-icon-color": "var(--z-fg-secondary)",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

/** A choice that is on or off, as the chips of Discover's filters */
const PickChip = styled("button", {
  base: {
    minHeight: "32px",
    paddingInline: "12px",
    borderRadius: "999px",
    border: "1px solid var(--z-btn-surface-border)",
    background: "var(--z-btn-surface-bg)",
    color: "var(--z-fg-secondary)",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
    _hover: { color: "var(--z-fg-primary)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-pressed=true]": {
      background: "var(--z-nav-active)",
      color: "var(--z-fg-primary)",
      borderColor: "var(--z-border-strong)",
    },
    _phone: { minHeight: "40px" },
  },
});

const ToggleRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    "& > span": { display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { fontSize: "14px", fontWeight: 600 },
  },
});
