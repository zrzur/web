import type { BoxView } from "@revolt/activities/views";
import {
  API,
  Bot,
  Channel,
  Client,
  Emoji,
  ImageEmbed,
  Message,
  MFA,
  MFATicket,
  ProtocolV1,
  PublicBot,
  PublicChannelInvite,
  Server,
  ServerMember,
  ServerRole,
  Session,
  File as StoatFile,
  User,
  VideoEmbed,
} from "@zrzur/sdk/solid";
import type { TrackReference } from "solid-livekit-components";

import type { SettingsConfigurations } from "@revolt/app/interface/settings";
import { ServerFolder } from "@revolt/state/stores/ServerFolders";
import {
  ScreenShareContent,
  ScreenShareQualityName,
} from "@revolt/state/stores/Voice";

import type { ReportTargetSpec } from "@revolt/app/interface/safety/safetyApi";
import type { OrderCheckout, Supercharge } from "@revolt/client/billing";
import type { MfaLoginOutcome } from "@revolt/client/mfaLogin";
import type { ProfileGames } from "@revolt/ui/components/features/profiles/linkedGames";

import type { PromoteTarget } from "./modals/PromoteServer";

import type { ChangelogResponse } from "./modals/changelogFeed";
import { CropProcessOptions } from "./modals/CropProcess";

export type Modals =
  | {
      type: "add_bot";
      invite: PublicBot;
      /**
       * Permissions the bot's invite link asks for (bit field)
       */
      permissions?: number;
    }
  | {
      type: "add_friend";
      client: Client;
    }
  | {
      type: "add_members_to_group";
      client: Client;
      group: Channel;
    }
  | {
      type: "ban_member";
      member: ServerMember;
    }
  | {
      type: "ban_non_member";
      user: User;
      server: Server;
    }
  | {
      type: "changelog";
      changelog: ChangelogResponse;
    }
  | {
      type: "channel_info";
      channel: Channel;
    }
  | {
      type: "channel_toggle_mature";
      channel: Channel;
    }
  | {
      type: "create_bot";
      client: Client;
      onCreate: (bot: Bot) => void;
    }
  | {
      type: "create_category";
      server: Server;
    }
  | {
      type: "create_channel";
      server: Server;
      initialType?: "Text" | "Voice";
      categoryId?: string;
      cb?: (channel: Channel) => void;
    }
  | {
      type: "create_group";
      client: Client;
    }
  | {
      type: "create_role";
      server: Server;
      callback: (id: string) => void;
    }
  | {
      type: "create_or_join_server";
      client: Client;
    }
  | {
      type: "create_group_or_server";
      client: Client;
    }
  | {
      type: "create_invite";
      channel: Channel;
    }
  | {
      type: "create_server";
      client: Client;
    }
  | {
      type: "custom_status";
      client: Client;
    }
  | {
      /** Add (or, with its id, change) an entry of your own in your calendar */
      type: "calendar_entry";
      id?: string;
      /** The day a new one goes on */
      day?: Date;
    }
  | {
      /** Put the app on the phone's home screen (components/pwa) */
      type: "install_app";
    }
  | {
      /** Phones: a voice room before joining (who is in, microphone, Join) */
      type: "voice_room";
      channel: Channel;
    }
  | {
      type: "delete_bot";
      bot: Bot;
      onDelete?: () => void;
    }
  | {
      type: "delete_channel";
      channel: Channel;
    }
  | {
      type: "close_ticket";
      channel: Channel;
    }
  | {
      type: "apply_application";
      server: Server;
      /** The channel the form's pickers belong to (a panel's) */
      channelId?: string;
    }
  | {
      type: "my_applications";
    }
  | {
      type: "open_ticket";
      server: Server;
      /** The kind a panel's button chose: only its questions are asked */
      kind?: string;
    }
  | {
      type: "room_controls";
      channel: Channel;
    }
  | {
      type: "delete_category";
      server: Server;
      categoryId: string;
      /** Called once the category is gone (its settings close themselves) */
      onDeleted?: () => void;
    }
  | {
      type: "delete_message";
      message: Message;
    }
  | {
      type: "remove_link_previews";
      message: Message;
    }
  | {
      type: "bulk_delete_messages";
      channel: Channel;
      /** The selected messages; left out = pick recent messages */
      ids?: string[];
    }
  | {
      type: "pin_message";
      message: Message;
    }
  | {
      /** The boxes of the activities (components/activities) */
      type: "activity";
      view: BoxView;
      /** the answer, or undefined when it was closed without one */
      reply?: (answer: unknown) => void;
    }
  | {
      /** Ask before ringing people in a direct message or group */
      type: "start_call";
      channel: Channel;
      video?: boolean;
      /** Starts the call (the caller's voice.connect) */
      onStart: () => void;
    }
  | {
      type: "create_poll";
      channel: Channel;
    }
  | {
      type: "remind_message";
      message: Message;
      /** Change the time of this waiting reminder instead of setting one */
      reminder?: { _id: string; due_at: number };
    }
  | {
      type: "schedule_message";
      channel: Channel;
      /** The composer's text (or the scheduled message's when editing) */
      content: string;
      replies?: { id: string; mention: boolean }[];
      /** "Send silently" was on in the composer */
      silent?: boolean;
      /** Edit this scheduled message instead of making one */
      scheduled?: import("@revolt/app/interface/scheduled/scheduledModel").ScheduledMessage;
      /** Called once the message is scheduled */
      onScheduled?: () => void;
    }
  | {
      type: "scheduled_messages";
      channel: Channel;
    }
  | {
      type: "poll_voters";
      message: Message;
    }
  | {
      type: "end_poll";
      message: Message;
    }
  | {
      type: "forward_message";
      message: Message;
    }
  | {
      type: "quick_switcher";
    }
  | {
      type: "delete_server";
      server: Server;
    }
  | {
      type: "delete_role";
      role: ServerRole;
      cb: () => void;
    }
  | {
      type: "edit_email";
      client: Client;
    }
  | {
      type: "edit_password";
      client: Client;
    }
  | {
      type: "edit_username";
      client: Client;
    }
  | {
      type: "emoji_preview";
      emoji: Emoji;
    }
  | {
      type: "error2";

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      error: any;
    }
  | {
      type: "image_viewer";
      embed?: ImageEmbed;
      gif?: VideoEmbed;
      file?: StoatFile;
    }
  | {
      type: "join_server";
      client: Client;
    }
  | {
      type: "kick_member";
      member: ServerMember;
    }
  | {
      type: "leave_server";
      server: Server;
    }
  | {
      type: "plus_checkout";
    }
  | {
      type: "billing_checkout_status";
      /** order being paid at the payment provider */
      orderId: string;
      /** what creating it returned, shown until the first refresh */
      checkout?: OrderCheckout;
    }
  | {
      /** buy a gift link (P7-14) */
      type: "gift_link";
      kind?: "Plus" | "Wings";
    }
  | {
      /** a gift link opened by its address */
      type: "gift_redeem";
      code: string;
    }
  | {
      type: "gift_plus";
      /** preselected friend */
      user?: User;
    }
  | {
      type: "supercharge_server";
      server: Server;
    }
  | {
      /** Wings for a team (proposal 0008) */
      type: "supercharge_team";
      team: import("@revolt/client/teams").Team;
      /** Called after Wings were given or taken back */
      onChanged?: () => void;
    }
  | {
      type: "move_supercharge";
      supercharge: Supercharge;
    }
  | {
      type: "promote_server";
      server: Server;
    }
  | {
      type: "promote_bot";
      target: PromoteTarget;
    }
  | {
      type: "mfa_enable_totp";
      identifier: string;
      secret: string;
      callback: (code?: string) => Promise<void>;
      reject?: (reason?: string) => void;
    }
  | ({
      type: "mfa_flow";
    } & (
      | {
          mfa: MFA;
          state: "known";
          callback: (ticket?: MFATicket) => void;
        }
      | {
          /** Signing in: the dialog sends each answer and shows the error */
          state: "login";
          available_methods: API.MFAMethod[];
          /** Throws an error to show in the dialog, which stays open */
          submit: (response: API.MFAResponse) => Promise<MfaLoginOutcome>;
          /** How the step ended; nothing when the person closed the dialog */
          callback: (outcome?: MfaLoginOutcome) => void;
        }
    ))
  | { type: "mfa_recovery"; codes: string[]; mfa: MFA }
  | {
      type: "onboarding";
      callback: (username: string, loginAfterSuccess?: true) => Promise<void>;
    }
  | {
      type: "policy_change";
      changes: ProtocolV1["types"]["policyChange"][];
      acknowledge: () => Promise<void>;
    }
  | {
      /** Unlock end-to-end encryption on this device (0023) */
      type: "e2ee_unlock";
      e2ee: import("@revolt/client/e2ee").E2ee;
    }
  | {
      type: "rename_session";
      session: Session;
    }
  | {
      type: "report_content";
      client: Client;
      target: Server | User | Message | ReportTargetSpec;
      contextMessage?: Message;
    }
  | {
      type: "server_identity";
      member: ServerMember;
    }
  | {
      type: "server_info";
      server: Server;
    }
  | {
      type: "server_event";
      server: Server;
      /** the event to change; a new one when absent */
      event?: API.ServerEvent;
    }
  | {
      type: "invite";
      invite: PublicChannelInvite;
    }
  | {
      type: "interests";
      server: Server;
    }
  | {
      type: "settings";
      config: keyof typeof SettingsConfigurations;
      /** Open a settings page without mutating its context object. */
      initialPage?: string;
      // eslint-disable-next-line
      context?: any;
    }
  | {
      type: "signed_out";
    }
  | {
      /** The accounts signed in on this device: open, add, log out */
      type: "switch_accounts";
    }
  | {
      type: "sign_out_sessions";
      client: Client;
      /** One session to close; without it, all others */
      session?: Session;
    }
  // unimplemented: (modals.tsx#L58)
  | {
      type: "report_success";
      user?: User;
    }
  | {
      type: "out_of_date";
      version: string;
    }
  | {
      type: "reset_bot_token";
      bot: Bot;
    }
  | {
      type: "interactions_endpoint";
      bot: Bot;
    }
  | {
      type: "link_warning";
      url: URL;
      display: string;
      /** Continue opens it here, beside the chat (the browser is on) */
      beside?: () => void;
    }
  // | {
  //     type: "pending_friend_requests";
  //     users: User[];
  //   }
  | {
      type: "user_picker";
      omit?: string[];
      callback: (users: string[]) => Promise<void>;
    }
  | {
      type: "user_profile";
      user: User;
      isPlaceholder?: boolean;
      placeholderProfile?: API.UserProfile;
      member?: ServerMember;
    }
  | {
      /** Everything copied from a linked Steam account */
      type: "steam_games";
      games: ProfileGames;
    }
  | {
      type: "user_profile_roles";
      member: ServerMember;
    }
  | {
      type: "user_profile_mutual_friends";
      users: User[];
      server?: Server;
    }
  | {
      type: "user_profile_mutual_groups";
      groups: (Server | Channel)[];
    }
  | {
      type: "leave_group";
      channel: Channel;
    }
  | {
      type: "close_dm";
      channel: Channel;
    }
  | {
      type: "unfriend_user";
      user: User;
    }
  | {
      type: "block_user";
      user: User;
    }
  | {
      type: "import_theme";
    }
  | {
      type: "rename_thread";
      channel: Channel;
    }
  | {
      type: "create_thread";
      channel: Channel;
      /** start the thread from this message */
      message?: Message;
      /** suggested name */
      name?: string;
    }
  | {
      type: "edit_server_folder";
      folder: ServerFolder;
    }
  | {
      type: "remove_member";
      group: Channel;
      user: User;
    }
  | {
      type: "screen_share_settings";
      trackReference: TrackReference;
      qualities: { name: string; fullName: string }[];
      audio: boolean;
      callback: (
        qualityName: ScreenShareQualityName,
        audio: boolean,
        content: ScreenShareContent,
      ) => void;
      onCancel: () => void;
    }
  | {
      type: "screen_share_picker";
      callback: (
        idx: number,
        qualityName: ScreenShareQualityName,
        audio: boolean,
        content: ScreenShareContent,
      ) => void;
      qualities: { name: string; fullName: string }[];
      sources: {
        idx: number;
        kind?: "screen" | "window";
        name: string;
        isFullScreen: boolean;
        screenNumber?: number;
        screenCount?: number;
        thumbnail?: string;
        image?: string;
      }[];
      onCancel: () => void;
    }
  | {
      type: "timeout_member";
      member: ServerMember;
    }
  | {
      type: "remove_timeout";
      member: ServerMember;
    }
  | {
      type: "edit_bot_username";
      bot: Bot;
    }
  | {
      type: "edit_emoji";
      emoji: Emoji;
    }
  | {
      type: "delete_emoji";
      emoji: Emoji;
    }
  | {
      type: "crop";
      options: CropProcessOptions;
      files: File[];
      resolve: (files: File[] | null) => void;
      maxSize: number | undefined;
    };
