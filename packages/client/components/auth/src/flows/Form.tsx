import { lazy } from "@revolt/common/lib/lazyPart";
import {
  createContext,
  createSignal,
  For,
  JSX,
  onCleanup,
  Show,
  useContext,
} from "solid-js";
import { FieldErrors } from "./fieldErrors";
import type { TurnstileFunctions } from "./Turnstile";

import { useLingui } from "@lingui/solid/macro";

import { BirthMonthField, Checkbox, TextField } from "@revolt/ui";
import { styled } from "styled-system/jsx";
import { visuallyHidden } from "styled-system/patterns";

import { USERNAME_PATTERN, usernameProblem } from "@revolt/common/usernameRule";

import { TranslatedError } from "@revolt/i18n/errors";
import { Icon } from "@revolt/ui/icons/Icon";

import { AuthButton } from "./Flow";
import { type Strength, passwordStrength } from "./passwordStrength";

const FormStack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    width: "100%",
  },
});

/** The captcha loads only on forms that use it (sign-up, reset, resend) */
const Turnstile = lazy(() => import("./Turnstile"));

/**
 * Error from the server, inside the card above the actions and read out at
 * once: a quiet danger wash with a hairline, the icon in the danger colour,
 * the words in the normal text colour (readable on both themes)
 */
const ErrorContainer = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "10px",
    padding: "12px 16px",
    color: "var(--z-fg-primary)",
    background: "var(--z-danger-muted, var(--z-box-bg))",
    border: "1px solid color-mix(in srgb, var(--z-danger) 45%, transparent)",
    borderRadius: "12px",
    fontSize: "14px",
    lineHeight: "20px",
    "&:lang(ar)": { lineHeight: "22px" },
    "--z-icon-color": "var(--z-danger)",
    animation: "authHintIn 160ms var(--z-ease-standard, ease)",
    _motionReduce: { animation: "none" },

    "& > .z-icon": { flexShrink: 0, marginTop: "2px" },
    "& a": { color: "var(--z-auth-link, var(--z-link))" },
  },
});

/**
 * Available field types
 */
type Field =
  | "email"
  | "password"
  | "new-password"
  | "log-out"
  | "username"
  | "invite"
  | "display-name"
  | "birth-month";

/**
 * Properties to apply to fields
 */
const useFieldConfiguration = () => {
  const { t } = useLingui();

  return {
    // placeholders are a short example or hint, never a sentence with a
    // full stop (the label above says what the field is)
    email: {
      type: "email" as const,
      name: () => t`Email`,
      // an address looks the same in every language
      placeholder: () => "you@example.com",
      autocomplete: "email",
      autocapitalize: "none" as const,
      spellcheck: false,
      inputmode: "email" as const,
    },
    // no length rule when logging in: older accounts may have shorter
    // passwords, and the server answers for a wrong one anyway
    password: {
      type: "password" as const,
      "toggle-password": true,
      autocomplete: "current-password",
      name: () => t`Password`,
      placeholder: () => t`Your password`,
    },
    // same minimum as the server (MIN_PASSWORD_LENGTH)
    "new-password": {
      minLength: 10,
      type: "password" as const,
      autocomplete: "new-password",
      "toggle-password": true,
      name: () => t`New password`,
      placeholder: () => t`At least 10 characters`,
    },
    "log-out": {
      name: () => t`Log out of all other sessions`,
    },
    username: {
      minLength: 2,
      maxLength: 32,
      // Latin letters, digits, _ and . (the server's rule)
      pattern: USERNAME_PATTERN,
      type: "text" as const,
      autocomplete: "off",
      autocapitalize: "none" as const,
      spellcheck: false,
      name: () => t`Username`,
      placeholder: () => t`Your username`,
    },
    invite: {
      minLength: 1,
      type: "text" as const,
      autocomplete: "off",
      autocapitalize: "none" as const,
      spellcheck: false,
      name: () => t`Invite code`,
      placeholder: () => t`Your invite code`,
    },
    // same limits as the server (2 to 32 characters)
    "display-name": {
      minLength: 2,
      maxLength: 32,
      type: "text" as const,
      autocomplete: "nickname",
      name: () => t`Your name`,
      placeholder: () => t`What should people call you?`,
    },
    "birth-month": {
      name: () => t`Month and year of birth`,
      placeholder: () =>
        t`We keep only the month and year. They decide which content you can see.`,
    },
  };
};

interface FieldProps {
  /**
   * Fields to gather
   */
  fields: (Field | FieldPreset)[];
}

interface FieldPreset {
  field: Field;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value?: any;
  disabled?: boolean;
  /** Replaces the field's autocomplete token (e.g. "username" to log in) */
  autocomplete?: string;
  /** Shown as a note under the field while it has focus */
  hint?: JSX.Element;
  /** On the label's row, at its far end (the "Forgot password?" link) */
  labelAside?: JSX.Element;
}

const HintAnchor = styled("div", {
  base: {
    position: "relative",
    width: "100%",
  },
});

/*
 * The hint never covers the form: it is a quiet note under its field (the
 * space beside the form belongs to the showcase).
 */
const HintCard = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    marginBlockStart: "8px",
    padding: "12px",
    color: "var(--z-fg-primary)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    borderRadius: "var(--z-box-radius)",
    fontSize: "13px",
    lineHeight: "20px",
    animation: "authHintIn 160ms cubic-bezier(0.2, 0, 0, 1)",

    "& strong": {
      display: "block",
      marginBottom: "2px",
      fontWeight: 600,
    },

    "& p": {
      margin: 0,
      color: "var(--z-fg-secondary)",
    },

    "& a": {
      // a 24 px target for the one link in the note
      display: "inline-flex",
      alignItems: "center",
      minHeight: "24px",
      marginTop: "4px",
      fontWeight: 600,
      color: "var(--z-auth-link, var(--z-link))",
    },

    "@media (prefers-reduced-motion: reduce)": {
      animation: "none",
    },
  },
});

/**
 * Wraps a field so its hint shows while the field (or the hint itself, e.g.
 * a link in it) has focus
 */
function FieldWithHint(props: { hint: JSX.Element; children: JSX.Element }) {
  let anchor: HTMLDivElement | undefined;
  const [open, setOpen] = createSignal(false);

  return (
    <HintAnchor
      ref={anchor}
      onFocusIn={() => setOpen(true)}
      onFocusOut={(event) => {
        if (!anchor?.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      {props.children}
      {/* announce to screen readers */}
      <div aria-live="polite">
        <Show when={open()}>
          <HintCard role="note">{props.hint}</HintCard>
        </Show>
      </div>
    </HintAnchor>
  );
}

const PasswordNotes = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    width: "100%",
  },
});

/** Caps Lock warning: a quiet line in the warning colour */
const CapsNote = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-warning-text, var(--z-warning, #e0a100))",
    "--z-icon-color": "currentColor",
    animation: "authHintIn 160ms var(--z-ease-standard, ease)",
    _motionReduce: { animation: "none" },
  },
});

/** Four short segments that fill and colour as the password gets stronger */
const Meter = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",

    "& [data-bars]": {
      display: "grid",
      gridTemplateColumns: "repeat(4, 1fr)",
      gap: "4px",
      flex: 1,
    },
    "& [data-bar]": {
      height: "4px",
      borderRadius: "999px",
      background: "var(--z-border-subtle, rgba(127,127,127,0.25))",
      transition: "background 200ms ease",
    },
    "&[data-level='1'] [data-on]": { background: "var(--z-danger)" },
    "&[data-level='2'] [data-on]": {
      background: "var(--z-warning, #e0a100)",
    },
    "&[data-level='3'] [data-on], &[data-level='4'] [data-on]": {
      background: "var(--z-status-success, #2fb171)",
    },
    "& [data-word]": {
      minWidth: "56px",
      textAlign: "end",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
  },
});

/**
 * Notes under a password field: Caps Lock is on (both password fields) and,
 * for a new password, how strong it looks. Listens on a wrapper, so the
 * field itself stays the shared TextField
 */
function PasswordField(props: { meter: boolean; children: JSX.Element }) {
  const { t } = useLingui();
  const [caps, setCaps] = createSignal(false);
  const [strength, setStrength] = createSignal<Strength>(0);

  const words = () => ["", t`Weak`, t`Fair`, t`Good`, t`Strong`];

  function readCaps(event: KeyboardEvent | MouseEvent) {
    if (typeof event.getModifierState === "function") {
      setCaps(event.getModifierState("CapsLock"));
    }
  }

  return (
    <PasswordNotes
      onKeyDown={readCaps}
      onKeyUp={readCaps}
      onFocusOut={() => setCaps(false)}
      onInput={(event) => {
        const target = event.target as HTMLInputElement;
        if (props.meter && target.type !== "checkbox") {
          setStrength(passwordStrength(target.value));
        }
      }}
    >
      {props.children}
      <div aria-live="polite">
        <Show when={caps()}>
          <CapsNote>
            <Icon name="warning" size={14} />
            {t`Caps Lock is on`}
          </CapsNote>
        </Show>
      </div>
      <Show when={props.meter && strength() > 0}>
        <Meter data-level={strength()} data-testid="password-strength">
          <div data-bars aria-hidden="true">
            <For each={[1, 2, 3, 4]}>
              {(bar) => (
                <span data-bar data-on={bar <= strength() || undefined} />
              )}
            </For>
          </div>
          <span data-word aria-live="polite">
            <span class={visuallyHidden()}>{t`Password strength`}: </span>
            {words()[strength()]}
          </span>
        </Meter>
      </Show>
    </PasswordNotes>
  );
}

/**
 * Where the surrounding <Form> is: ready, waiting on the server, or done
 */
type FormStatus = "ready" | "submitting" | "success";

const FormStatusContext = createContext<() => FormStatus>(
  (): FormStatus => "ready",
);

/**
 * Render a bunch of fields with preset values
 */
export function Fields(props: FieldProps) {
  const fieldConfiguration = useFieldConfiguration();
  const errors = useContext(FieldErrors);

  return (
    <For each={props.fields}>
      {(field) => {
        // If field is just a Field value, convert it to a FieldPreset
        const preset: FieldPreset =
          typeof field === "string" ? { field } : field;

        if (preset.field === "birth-month") {
          const config = fieldConfiguration[preset.field];
          return (
            <BirthMonthField
              label={config.name()}
              helper={config.placeholder()}
              disabled={preset.disabled}
              error={errors?.get("birth-month") ?? errors?.get("birth-year")}
              onChange={() => {
                errors?.clear("birth-month");
                errors?.clear("birth-year");
              }}
            />
          );
        }

        if (preset.field === "log-out") {
          return (
            <Checkbox name={preset.field}>
              {fieldConfiguration[preset.field].name()}
            </Checkbox>
          );
        }

        const { name, placeholder, ...config } =
          fieldConfiguration[preset.field];

        const input = (
          <TextField
            required
            {...config}
            autocomplete={preset.autocomplete ?? config.autocomplete}
            name={preset.field}
            label={name()}
            labelAside={preset.labelAside}
            placeholder={placeholder()}
            disabled={preset.disabled}
            value={preset.value}
            error={errors?.get(preset.field)}
            onInput={() => errors?.clear(preset.field)}
          />
        );

        const wrapped =
          preset.field === "password" || preset.field === "new-password" ? (
            <PasswordField meter={preset.field === "new-password"}>
              {input}
            </PasswordField>
          ) : (
            input
          );

        return preset.hint ? (
          <FieldWithHint hint={preset.hint}>{wrapped}</FieldWithHint>
        ) : (
          wrapped
        );
      }}
    </For>
  );
}

/**
 * The form's one primary action: shows waiting and done, and can't be sent
 * twice while the server is answering
 */
export function SubmitButton(props: { children: JSX.Element }) {
  const status = useContext(FormStatusContext);
  return (
    <AuthButton type="submit" status={status()}>
      {props.children}
    </AuthButton>
  );
}

interface Props {
  /**
   * Form children
   */
  children: JSX.Element;

  /**
   * Actions under the fields, below any error from the server
   */
  actions?: JSX.Element;

  /**
   * Whether to include captcha token
   */
  captcha?: string;

  /**
   * Submission handler
   *
   * Resolve to false when nothing was actually submitted, so no success is shown
   */
  onSubmit: (data: FormData) => Promise<void | boolean> | void | boolean;
}

/**
 * How long the submit button shows "done" if the page stays (most flows
 * move on before that)
 */
const SUCCESS_HOLD_MS = 1600;

/**
 * Small wrapper for HTML form
 */
export function Form(props: Props) {
  const { t } = useLingui();
  const [error, setError] = createSignal();
  const [status, setStatus] = createSignal<FormStatus>("ready");
  const [fieldErrors, setFieldErrors] = createSignal<Record<string, string>>(
    {},
  );
  let turnstile: TurnstileFunctions | undefined;
  let successTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(successTimer));

  /**
   * Browsers only flag a short value after the user typed it, not when a
   * password manager or script filled it in, so check the length directly
   */
  function tooShort(
    field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  ) {
    const minimum = (field as HTMLInputElement).minLength;
    return minimum > 0 && !!field.value && field.value.length < minimum;
  }

  /** One short line for each broken constraint, in the app's language */
  function messageFor(
    field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  ) {
    const validity = field.validity;
    if (validity.customError) return field.validationMessage;
    if (validity.valueMissing && field.type === "checkbox")
      return t`Tick the box to accept before you continue.`;
    if (validity.valueMissing)
      return field.name === "birth-year"
        ? t`Enter the year with 4 digits, for example 1994.`
        : t`Please fill in this field.`;
    if (validity.typeMismatch && field.type === "email")
      return t`Enter a valid email address.`;
    if (field.name === "username" && field.value) {
      const problem = usernameProblem(field.value.trim());
      if (problem === "characters")
        return t`Use Latin letters (a-z), numbers, underscores (_) or dots (.).`;
      if (problem === "dots") return t`No two dots in a row.`;
    }
    if (validity.patternMismatch && field.name === "birth-year")
      return t`Enter the year with 4 digits, for example 1994.`;
    if (validity.tooShort || tooShort(field)) {
      const minimum = (field as HTMLInputElement).minLength;
      return t`Use at least ${minimum} characters.`;
    }
    return field.validationMessage;
  }

  /**
   * Handle submission
   * @param event Form Event
   */
  async function onSubmit(event: Event) {
    event.preventDefault();

    // one request at a time: Enter pressed twice or a double click
    if (status() !== "ready") return;

    const form = event.currentTarget as HTMLFormElement;

    // check every field, show each problem under its field, focus the first
    const invalid = [
      ...form.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >("input[name]:not([type=hidden]), textarea[name], select[name]"),
    ].filter(
      (field) => !field.disabled && (!field.checkValidity() || tooShort(field)),
    );

    // custom controls keep their value in a hidden input (never validated
    // by the browser) and name the element to focus
    const missing = [
      ...form.querySelectorAll<HTMLInputElement>(
        "input[type=hidden][data-required]",
      ),
    ].filter((field) => !field.value);

    const errors: [string, string, HTMLElement | null][] = [
      ...missing.map(
        (field) =>
          [
            field.name,
            t`Please fill in this field.`,
            document.getElementById(field.dataset.focus ?? ""),
          ] as [string, string, HTMLElement | null],
      ),
      ...invalid.map(
        (field) =>
          [field.name, messageFor(field), field] as [
            string,
            string,
            HTMLElement | null,
          ],
      ),
    ];

    setFieldErrors(
      Object.fromEntries(errors.map(([name, message]) => [name, message])),
    );

    if (errors.length) {
      // first problem in reading order
      const first = errors
        .map(([, , element]) => element)
        .filter((element): element is HTMLElement => !!element)
        .sort((a, b) =>
          a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1,
        )[0];
      first?.focus();
      return;
    }

    const formData = new FormData(form);
    setError(undefined);
    setStatus("submitting");
    let succeeded = false;

    try {
      if (props.captcha) {
        // the captcha script didn't load: same message as a failed check
        if (!turnstile) throw { type: "CaptchaFailed" };
        const response = await turnstile.execute();
        formData.set("captcha", response!.response);
      }

      if ((await props.onSubmit(formData)) !== false) {
        succeeded = true;
      }
    } catch (err) {
      console.error(err);
      setError(err);
    } finally {
      if (succeeded) {
        setStatus("success");
        successTimer = setTimeout(() => setStatus("ready"), SUCCESS_HOLD_MS);
      } else {
        setStatus("ready");
      }
    }
  }

  return (
    // noValidate: the checks above replace the browser's pop-up
    <form
      onSubmit={onSubmit}
      noValidate
      aria-busy={status() === "submitting" ? true : undefined}
      style={{ width: "100%" }}
    >
      <FormStatusContext.Provider value={status}>
        <FieldErrors.Provider
          value={{
            get: (name) => fieldErrors()[name],
            clear: (name) =>
              fieldErrors()[name] &&
              setFieldErrors(({ [name]: _, ...rest }) => rest),
          }}
        >
          <FormStack class="z-auth-form">
            {props.children}
            {/* role="alert" reads it out as soon as it appears */}
            <Show when={error()}>
              <ErrorContainer role="alert">
                <Icon name="warning-circle" size={16} />
                <span>
                  <TranslatedError error={error()} />
                </span>
              </ErrorContainer>
            </Show>
            {props.actions}
          </FormStack>
        </FieldErrors.Provider>
      </FormStatusContext.Provider>
      <Show when={props.captcha}>
        <Turnstile
          sitekey={props.captcha!}
          onLoad={(instance) => (turnstile = instance)}
        />
      </Show>
    </form>
  );
}
