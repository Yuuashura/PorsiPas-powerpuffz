import { AtlasPhoto } from "./product-photo";
import "./bread-tray.css";

const breads = [0, 1, 2, 3, 4, 5];

/** A baking tray filled with the six sample breads. It is decorative, so the text beside it has to carry the message. */
export function BreadTray() {
  return (
    <div className="bread-tray" aria-hidden="true">
      {breads.map((index) => <AtlasPhoto key={index} index={index} alt="" priority={index === 0} />)}
    </div>
  );
}
