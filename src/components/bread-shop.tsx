import { useState, type CSSProperties } from "react";
import { Steam } from "./bread-doodles";
import { AtlasPhoto } from "./product-photo";
import "./bread-shop.css";

const breads = ["Unyil Cokelat", "Unyil Keju", "Unyil Sosis", "Unyil Abon", "Unyil Susu", "Roti Kering"];

/** The shelves of a bakery with the six sample breads. They are decorative, so the text beside them has to carry the message. */
export function BreadShop() {
  const [paused, setPaused] = useState(false);
  return (
    <div className="bread-shop" data-paused={paused}>
      <p className="bread-shop__sign" aria-hidden="true">Baru matang</p>
      <div className="bread-shop__shelves" aria-hidden="true">
        {breads.map((name, index) => (
          <div className="bread-shop__bread" key={name} style={{ "--order": index } as CSSProperties}>
            <Steam />
            <AtlasPhoto index={index} alt="" priority={index === 0} />
            <p><span>{name}</span></p>
          </div>
        ))}
      </div>
      <button className="bread-shop__pause" type="button" onClick={() => setPaused(!paused)}
        aria-label={paused ? "Jalankan gerak etalase" : "Jeda gerak etalase"} />
    </div>
  );
}
