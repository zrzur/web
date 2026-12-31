import { createContext, For, useContext } from "solid-js";
import { voice } from "./rtc";
const C = createContext<any>();
export const RoomContext = { Provider: (p: any) => <>{p.children}</> };
export const TrackLoop = (p: any) => <For each={p.tracks()}>{(t) => <C.Provider value={t}>{p.children()}</C.Provider>}</For>;
export const useTrackRefContext = () => useContext(C);
export const useEnsureParticipant = () => useContext(C).participant;
export const useIsMuted = (o: any) => () => o.source === "camera" ? true : o.source === "screen_share" ? false : ["Omar", "Mei"].includes(o.participant?.identity);
export const useTracks = () => () => voice.vidTracks().filter((t: any) => t.source === "camera");
export const useMediaDeviceSelect = () => ({ devices: () => [], activeDeviceId: () => "" });
export const useMaybeRoomContext = () => undefined;
export const VideoTrack = (p: any) => <div style={{ ...p.style, background: "linear-gradient(120deg,#234,#456)", display: "grid", "place-items": "center" }}>screen</div>;
// auto
export const AudioTrack: any = class {};
export const TrackReference: any = class {};
export const isTrackReference: any = () => undefined;
export const useEnsureTrackRef: any = () => undefined;
export const useIsSpeaking: any = () => undefined;
