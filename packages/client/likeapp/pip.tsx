import { PictureInPicture } from "@revolt/ui/components/features/voice/callCard/LiveRoom";
import { CARD_SIZES, cardSize } from "@revolt/ui/components/features/voice/callCard/callView";
export default function () { const c = () => CARD_SIZES[cardSize()]; return <div style={{ padding: "40px" }}><div data-pip-box style={{ width: c().width + "px", height: c().height + "px" }}><PictureInPicture /></div></div>; }
