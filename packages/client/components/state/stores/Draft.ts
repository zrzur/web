import { Accessor, Setter, batch, createSignal } from "solid-js";

import { API, Channel, Client, Message } from "@zrzur/sdk/solid";
import { ulid } from "ulid";

import { insecureUniqueId } from "@revolt/common";
import { useInstance } from "@revolt/instance";

import { encryptedChats, knowsEncrypted } from "@revolt/client/e2ee/registry";
import { E2eeSendError } from "@revolt/client/e2ee/sendError";
import { AbstractStore } from ".";
import { State } from "..";
import {
  flagsFor,
  takeSilentPrefix,
} from "../../app/interface/scheduled/silent";
import { LAYOUT_SECTIONS } from "./Layout";

import { outboxRetryDelay, outcomeOfError, waitsToBeSent } from "./outboxRules";

export interface DraftData {
  /**
   * Message content
   */
  content?: string;

  /**
   * Message IDs being replied to
   */
  replies?: API.ReplyIntent[];

  /**
   * IDs of cached files
   */
  files?: string[];

  /**
   * Send without notifying anyone ("Send silently" in the composer's menu;
   * a leading `@silent` does the same)
   */
  silent?: boolean;
}

export type UnsentMessage = {
  /**
   * Idempotency key
   */
  idempotencyKey: string;

  /**
   * Status
   */
  status: "sending" | "unsent" | "failed";

  /**
   * API error type of the last failed attempt, shown under the message
   */
  error?: string;
} & DraftData;

export interface TextSelection {
  /**
   * Draft we should update
   */
  channelId: string;

  /**
   * Start index of text selection
   */
  start: number;

  /**
   * End index of text selection
   */
  end: number;
}

export type TypeDraft = {
  /**
   * All active message drafts
   */
  drafts: Record<string, DraftData>;

  /**
   * Unsent messages
   */
  outbox: Record<string, UnsentMessage[]>;

  /**
   * Current message being edited
   * or used as a marker to load newest message as editor
   */
  editingMessageId?: string | true;

  /**
   * Value of message currently being edited
   */
  editingMessageContent?: string;
};

/**
 * List of image content types
 */
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

/**
 * Message drafts store
 */
export class Draft extends AbstractStore<"draft", TypeDraft> {
  /**
   * Keep track of cached files
   */
  private fileCache: Record<
    string,
    {
      file: File;
      dataUri?: string;
      dimensions?: [number, number];
      autumnId?: string;
      uploadProgress: [Accessor<number>, Setter<number>];
      spoiler: [Accessor<boolean>, Setter<boolean>];
    }
  >;

  /**
   * Current text selection
   */
  private textSelection?: TextSelection;

  _setNodeReplacement?: Setter<readonly [string | "_focus"] | undefined>;

  private instance;

  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "draft");
    this.fileCache = {};

    this.getFile = this.getFile.bind(this);
    this.isFileSpoiler = this.isFileSpoiler.bind(this);
    this.toggleFileSpoiler = this.toggleFileSpoiler.bind(this);
    this.setEditingMessageContent = this.setEditingMessageContent.bind(this);
    this.instance = useInstance();
  }

  /**
   * Hydrate external context
   */
  hydrate(): void {
    /** nothing needs to be done */
  }

  /**
   * Generate default values
   */
  default(): TypeDraft {
    return {
      drafts: {},
      outbox: {},
    };
  }

  /**
   * Drafts and unsent messages of end-to-end encrypted chats (0023) never
   * reach the device's storage: their text exists only in this page
   */
  forDisk(value: TypeDraft): TypeDraft {
    const drafts = { ...value.drafts };
    const outbox = { ...value.outbox };
    for (const channel of encryptedChats) {
      delete drafts[channel];
      delete outbox[channel];
    }
    return { ...value, drafts, outbox };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeDraft>): TypeDraft {
    const drafts: TypeDraft["drafts"] = {};
    const outbox: TypeDraft["outbox"] = {};

    /**
     * Validate replies array is correct
     * @param replies Replies array
     * @returns Validity
     */
    const validateReplies = (replies?: API.ReplyIntent[]) =>
      Array.isArray(replies) &&
      replies.length &&
      !replies.find(
        (x) =>
          typeof x !== "object" ||
          typeof x.id !== "string" ||
          typeof x.mention !== "boolean",
      );

    const messageDrafts = input.drafts;
    if (typeof messageDrafts === "object") {
      for (const channelId of Object.keys(messageDrafts)) {
        const entry = messageDrafts?.[channelId];
        const draft: DraftData = {};

        if (typeof entry?.content === "string" && entry.content) {
          draft.content = entry.content;
        }

        if (validateReplies(entry?.replies)) {
          draft.replies = entry!.replies;
        }

        if (Object.keys(draft).length) {
          drafts[channelId] = draft;
        }
      }
    }

    const pendingMessages = input.outbox;
    if (typeof pendingMessages === "object") {
      for (const channelId of Object.keys(pendingMessages)) {
        const entry = pendingMessages[channelId];
        const messages: UnsentMessage[] = [];

        if (Array.isArray(entry)) {
          for (const message of entry) {
            if (
              typeof message === "object" &&
              ["sending", "unsent", "failed"].includes(message.status) &&
              typeof message.idempotencyKey === "string" &&
              typeof message.content === "string" // shouldn't be enforced once we support caching files
            ) {
              // a message the server refused stays refused across a
              // restart; everything else waits to be sent again
              const refused =
                message.status === "failed" &&
                typeof message.error === "string";
              const msg: UnsentMessage = {
                idempotencyKey: message.idempotencyKey,
                content: message.content,
                status: refused ? "failed" : "unsent",
                // TODO: support storing unsent files in local storage
                // files: [..]
              };
              if (refused) msg.error = message.error;

              if (validateReplies(message.replies)) {
                msg.replies = message.replies;
              }

              messages.push(msg);
            }
          }
        }

        outbox[channelId] = messages;
      }
    }

    return {
      drafts,
      outbox,
    };
  }

  /**
   * Get draft for a channel.
   * @param channelId Channel ID
   */
  getDraft(channelId: string): DraftData {
    return this.get().drafts[channelId] ?? {};
  }

  /**
   * Check whether a channel has a draft.
   * @param channelId Channel ID
   */
  hasDraft(channelId: string) {
    const entry = this.get().drafts[channelId];
    return entry && entry.content!.length > 0;
  }

  /**
   * Set draft for a channel.
   * @param channelId Channel ID
   * @param data Draft content
   */
  setDraft(
    channelId: string,
    data?: DraftData | ((data: DraftData) => DraftData),
  ) {
    if (typeof data === "function") data = data(this.getDraft(channelId));
    if (!data) return this.clearDraft(channelId);
    this.set("drafts", channelId, data);
  }

  /**
   * Logout: what the account was writing (drafts, messages that wait to be
   * sent) does not stay on the device for whoever signs in next.
   */
  forgetAccount() {
    if (this.#flushTimer) clearTimeout(this.#flushTimer);
    this.#flushTimer = undefined;
    this.#flushFailures = 0;
    this.fileCache = {};
    batch(() => {
      for (const channelId of Object.keys(this.get().drafts))
        this.set("drafts", channelId, undefined!);
      for (const channelId of Object.keys(this.get().outbox))
        this.set("outbox", channelId, undefined!);
    });
  }

  /**
   * Clear draft from a channel.
   * @param channelId Channel ID
   */
  clearDraft(channelId: string) {
    const files = this.getDraft(channelId)?.files ?? [];
    for (const file of files) {
      delete this.fileCache[file];
    }

    this.setDraft(channelId, {
      content: "",
      replies: [],
      files: [],
    });
  }

  /**
   * Get the draft for a channel and send it
   * @param client Client
   * @param channel Channel
   * @param existingDraft The existing draft to send
   */
  async sendDraft(client: Client, channel: Channel, existingDraft?: DraftData) {
    const draft = existingDraft ?? this.popDraft(channel.id);

    // Check if this is something we can even send (a bare "@silent" is not)
    if (!takeSilentPrefix(draft.content).content.trim() && !draft.files?.length)
      return;

    // Add message to the outbox. A message keeps its key for life: a retry
    // posts under the same one, so the server never takes it twice.
    const idempotencyKey =
      (existingDraft as Partial<UnsentMessage> | undefined)?.idempotencyKey ??
      ulid();
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    this.set("outbox", channel.id, [
      ...this.getPendingMessages(channel.id).filter(
        (entry) => entry.idempotencyKey !== idempotencyKey,
      ),
      {
        ...draft,
        idempotencyKey,
        // without a connection it waits; flushOutbox sends it later
        status: offline ? "unsent" : "sending",
        error: undefined,
      } as UnsentMessage,
    ]);
    if (offline) return;

    // Try sending the message
    const { replies, files } = draft;
    // `@silent` at the start, or the composer's choice: no notifications
    const typed = takeSilentPrefix(draft.content);
    const content = draft.content === undefined ? undefined : typed.content;
    const flags = flagsFor(!!draft.silent || typed.silent);

    // Construct message object
    const attachments: string[] = [];
    const data: API.DataMessageSend = {
      content,
      replies,
      attachments,
      ...(flags ? { flags } : {}),
    };

    // Add any files if attached
    let uploadFailure: unknown;
    if (files?.length && knowsEncrypted(client, channel.id)) {
      // files cannot be encrypted yet: not even uploaded
      uploadFailure = new E2eeSendError("files");
    } else if (files?.length) {
      // TODO: keep track of % upload progress
      // we could visually show this in chat like
      // on Discord mobile and allow individual
      // files to be cancelled
      for (const fileId of files) {
        // Prepare for upload
        const body = new FormData();
        const { file, autumnId, uploadProgress } = this.getFile(fileId);

        // Use ID if already uploaded
        if (autumnId) {
          attachments.push(autumnId);
          continue;
        }

        body.set(
          "file",
          file,
          this.isFileSpoiler(fileId) ? `SPOILER_${file.name}` : file.name,
        );

        // We have to use XMLHttpRequest because modern fetch duplex streams require QUIC or HTTP/2
        const xhr = new XMLHttpRequest();

        const [success, response] = await new Promise<
          [boolean, { id?: string; type?: string } | null]
        >((resolve) => {
          xhr.upload.addEventListener("progress", (event) => {
            if (event.lengthComputable) {
              uploadProgress[1](event.loaded / event.total);
            }
          });

          xhr.addEventListener("loadend", () => {
            uploadProgress[1](1);
            resolve([xhr.readyState === 4 && xhr.status === 200, xhr.response]);
          });

          // In a server, its supercharge level may allow bigger files
          const server = channel.serverId
            ? `?server=${encodeURIComponent(channel.serverId)}`
            : "";
          xhr.open(
            "POST",
            `${this.instance.mediaUrl}/attachments${server}`,
            true,
          );

          const [authHeader, authHeaderValue] = client.authenticationHeader;
          xhr.setRequestHeader(authHeader, authHeaderValue);
          xhr.responseType = "json";

          xhr.send(body);
        });

        if (!success || !response?.id) {
          // an answer from the server ({ type }) marks the message failed
          // with its reason (MediaBlocked, FileTooLarge…); no answer means
          // the network failed and it waits like any other message
          uploadFailure = response?.type ? response : "Upload Error";
          break;
        }

        attachments.push(response.id);
        this.fileCache[fileId].autumnId = response.id;
      }
    }

    // TODO: fix bug with backend
    if (!attachments.length) {
      delete data.attachments;
    }

    // Send the message and clear the draft
    try {
      if (uploadFailure) throw uploadFailure;
      await channel.sendMessage(data, idempotencyKey);

      if (files) {
        for (const file of files) {
          this.removeFile(channel.id, file);
        }
      }

      this.set(
        "outbox",
        channel.id,
        this.getPendingMessages(channel.id).filter(
          (entry) => entry.idempotencyKey !== idempotencyKey,
        ),
      );
    } catch (error) {
      const outcome = outcomeOfError(error);
      if (outcome.kind === "sent") {
        // an earlier attempt reached the server: this message is posted
        this.set(
          "outbox",
          channel.id,
          this.getPendingMessages(channel.id).filter(
            (entry) => entry.idempotencyKey !== idempotencyKey,
          ),
        );
        return;
      }
      this.set(
        "outbox",
        channel.id,
        this.getPendingMessages(channel.id).map((entry) =>
          entry.idempotencyKey === idempotencyKey
            ? outcome.kind === "wait"
              ? // the network failed: it waits and goes out by itself
                { ...entry, status: "unsent" as const, error: undefined }
              : { ...entry, status: "failed" as const, error: outcome.error }
            : entry,
        ),
      );
      if (outcome.kind === "wait") this.#scheduleFlush(client);
    }
  }

  /** Passes of the queue that failed in a row */
  #flushFailures = 0;
  #flushTimer: ReturnType<typeof setTimeout> | undefined;
  #flushing = false;

  /** Try the queue again after a pause that grows with each failure */
  #scheduleFlush(client: Client) {
    if (this.#flushTimer) return;
    this.#flushFailures++;
    this.#flushTimer = setTimeout(() => {
      this.#flushTimer = undefined;
      void this.flushOutbox(client);
    }, outboxRetryDelay(this.#flushFailures));
  }

  /**
   * Send what waits in the outbox: called when the connection is back and
   * after a failed attempt. One message at a time and in the order written,
   * so a conversation keeps its order; a channel whose message fails keeps
   * the rest for the next pass.
   * @param client Client
   */
  async flushOutbox(client: Client) {
    if (this.#flushing) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    this.#flushing = true;
    let failed = false;
    try {
      for (const channelId of Object.keys(this.get().outbox)) {
        const channel = client.channels.get(channelId);
        if (!channel) continue;
        for (const entry of [...this.getPendingMessages(channelId)]) {
          if (!waitsToBeSent(entry)) continue;
          await this.sendDraft(client, channel, entry);
          const after = this.getPendingMessages(channelId).find(
            (now) => now.idempotencyKey === entry.idempotencyKey,
          );
          if (after && waitsToBeSent(after)) {
            failed = true;
            break;
          }
        }
      }
    } finally {
      this.#flushing = false;
    }
    if (!failed) this.#flushFailures = 0;
  }

  /**
   * Remove required objects for sending a new message
   * @param channelId Channel ID
   * @returns Object with all required data
   */
  popDraft(channelId: string) {
    const { content, replies, files, silent } = this.getDraft(channelId);
    const maxAttachments = this.instance.limits().message_attachments;

    // "Send silently" is for one message: the next one notifies again
    this.setDraft(channelId, {
      content: "",
      replies: [],
      files: files?.splice(maxAttachments),
      silent: false,
    });

    return {
      content,
      replies,
      files: files?.slice(0, maxAttachments),
      silent,
    };
  }

  /**
   * Retry sending a message in a channel
   * @param client Client
   * @param channel Channel
   * @param idempotencyKey Idempotency key
   */
  retrySend(client: Client, channel: Channel, idempotencyKey: string) {
    batch(() => {
      const draft = this.get().outbox[channel.id]?.find(
        (entry) => entry.idempotencyKey === idempotencyKey,
      );
      if (!draft) return;
      // the same key again: if the first attempt did reach the server, it
      // answers that it has this message and nothing is posted twice
      void this.sendDraft(client, channel, draft);
    });
  }

  /**
   * Cancel sending a message in a channel
   * @param channel Channel
   * @param idempotencyKey Idempotency key
   */
  cancelSend(channel: Channel, idempotencyKey: string) {
    this.set(
      "outbox",
      channel.id,
      this.getPendingMessages(channel.id).filter(
        (entry) => entry.idempotencyKey !== idempotencyKey,
      ),
    );
  }

  /**
   * Get all pending messages
   * @param channelId Channel Id
   * @returns Pending messages
   */
  getPendingMessages(channelId: string) {
    return this.get().outbox[channelId] ?? [];
  }

  /**
   * Set the current text selection
   * @param channelId Channel Id
   * @param start Start index
   * @param end End index
   */
  setSelection(channelId: string, start: number, end: number) {
    this.textSelection = {
      channelId,
      start,
      end,
    };
  }

  /**
   * Insert text into the current selection
   * @param string Text
   */
  insertText(string: string) {
    // the open message box inserts at its own cursor, like the emoji picker
    if (this._setNodeReplacement) {
      this._setNodeReplacement([string]);
      return;
    }
    if (this.textSelection) {
      const content = this.getDraft(this.textSelection.channelId).content ?? "";
      const startStr = content.slice(0, this.textSelection.start);
      const endStr = content.slice(this.textSelection.end, content.length);

      this.setDraft(this.textSelection.channelId, (draft) => ({
        ...draft,
        content: startStr + string + endStr,
      }));

      const pasteEndIdx = startStr.length + string.length;
      this.textSelection = {
        ...this.textSelection,
        start: pasteEndIdx,
        end: pasteEndIdx,
      };
    }
  }

  /**
   * Reset and clear all drafts.
   */
  reset() {
    this.set("drafts", {});
  }

  /**
   * Add a reply to the given message
   * @param message Message
   * @param selfId Own user ID
   */
  addReply(message: Message, selfId: string) {
    this._setNodeReplacement?.(["_focus"]);

    // Ignore if reply already exists
    if (
      this.getDraft(message.channelId).replies?.find(
        (reply) => reply.id === message.id,
      )
    ) {
      return;
    }

    if (
      (this.getDraft(message.channelId).replies?.length ?? 0) >=
      this.instance.globalLimits.message_replies
    ) {
      return;
    }

    // We should not mention ourselves, otherwise use previous mention state
    const shouldMention =
      message.authorId !== selfId &&
      this.state.layout.getSectionState(LAYOUT_SECTIONS.MENTION_REPLY);

    // Update the draft with new reply
    this.setDraft(message.channelId, (data) => ({
      replies: [
        ...(data.replies ?? []),
        {
          id: message.id,
          mention: shouldMention,
        },
      ],
    }));
  }

  /**
   * Toggle reply mention
   *
   * This has a side-effect of updating the MENTION_REPLY section state!
   * @param channelId Channel ID
   * @param messageId Message ID
   */
  toggleReplyMention(channelId: string, messageId: string) {
    this.setDraft(channelId, (data) => ({
      replies: data.replies?.map((reply) => {
        if (reply.id === messageId) {
          // Save current mention reply state as new default
          this.state.layout.setSectionState(
            LAYOUT_SECTIONS.MENTION_REPLY,
            !reply.mention,
          );

          return { ...reply, mention: !reply.mention };
        }

        return reply;
      }),
    }));
  }

  /**
   * Remove a reply by message ID from a channel draft
   * @param channelId Channel ID
   * @param messageId Message ID
   */
  removeReply(channelId: string, messageId: string) {
    this.setDraft(channelId, (data) => ({
      replies: data.replies?.filter((reply) => reply.id !== messageId),
    }));
  }

  /**
   * Add a file to a draft
   * @param channelId Channel ID
   * @param file File to add
   */
  async addFile(channelId: string, file: File) {
    const id = insecureUniqueId();
    this.fileCache[id] = {
      file,
      dataUri: ALLOWED_IMAGE_TYPES.includes(file.type)
        ? URL.createObjectURL(file)
        : undefined,
      // we know what we're doing here...
      // eslint-disable-next-line solid/reactivity
      uploadProgress: createSignal(0),
      // eslint-disable-next-line solid/reactivity
      spoiler: createSignal(false),
    };

    if (this.fileCache[id].dataUri) {
      await new Promise((resolve, reject) => {
        const image = new Image();

        image.onload = () => {
          this.fileCache[id].dimensions = [image.width, image.height];
          resolve(void 0);
        };

        image.onerror = reject;
        image.src = this.fileCache[id].dataUri!;
      })
        // ignore errors
        .catch(() => {});
    }

    this.setDraft(channelId, (data) => ({
      files: [...(data.files ?? []), id],
    }));
  }

  /**
   * Delete a file from cache
   * @param fileId File ID
   */
  private deleteFile(fileId: string) {
    const file = this.fileCache[fileId];
    if (file?.dataUri) {
      URL.revokeObjectURL(file.dataUri);
    }

    delete this.fileCache[fileId];
  }

  /**
   * Remove a file from a draft
   * @param channelId Channel ID
   * @param fileId File ID
   */
  removeFile(channelId: string, fileId: string) {
    this.deleteFile(fileId);
    this.setDraft(channelId, (data) => ({
      files: data.files?.filter((entry) => entry !== fileId),
    }));
  }

  /**
   * Get cache File by its ID
   * @param fileId File ID
   * @returns Cached File
   */
  getFile(fileId: string) {
    return this.fileCache[fileId];
  }

  /**
   * Whether a file is currently marked as a spoiler
   * @param fileId File ID
   */
  isFileSpoiler(fileId: string): boolean {
    return this.fileCache[fileId]?.spoiler[0]() ?? false;
  }

  /**
   * Toggle spoiler state for a file
   * @param fileId File ID
   */
  toggleFileSpoiler(fileId: string) {
    const entry = this.fileCache[fileId];
    if (!entry) return;
    entry.spoiler[1]((value) => !value);
  }

  /**
   * Whether additional elements (attachment/reply) are present
   * @param channelId Channel ID
   * @returns Whether information is present
   */
  hasAdditionalElements(channelId: string): boolean {
    const draft = this.getDraft(channelId);
    return !!(draft.replies?.length || draft.files?.length);
  }

  /**
   * Remove additional information from a draft (file or reply)
   * @param channelId Channel ID
   * @returns Whether information was removed
   */
  popFromDraft(channelId: string): boolean {
    const draft = this.getDraft(channelId);

    if (draft.replies?.length) {
      this.setDraft(channelId, {
        replies: draft.replies.slice(0, draft.replies.length - 1),
      });

      return true;
    }

    if (draft.files?.length) {
      this.setDraft(channelId, {
        files: draft.files.slice(0, draft.files.length - 1),
      });

      return true;
    }

    return false;
  }

  /**
   * Set message ID
   * @param message Message ID
   */
  setEditingMessage(message: Message | true | undefined) {
    batch(() => {
      if (message instanceof Message)
        this.set("editingMessageContent", message.content);
      else this.set("editingMessageContent", undefined);

      this.set(
        "editingMessageId",
        message instanceof Message ? message.id : message,
      );
    });
  }

  /**
   * Set editing message content
   * @param content Content
   */
  setEditingMessageContent(content: string) {
    this.set("editingMessageContent", content);
  }

  /**
   * Message that is currently being edited
   */
  get editingMessageId() {
    return this.get().editingMessageId;
  }

  /**
   * Message edit content
   */
  get editingMessageContent() {
    return this.get().editingMessageContent;
  }
}
