"use client";

import { useState } from "react";
import { kalanEtiket, TUR_EMOJI } from "../lib/hatirlatici";
import type { Odeme } from "../lib/hatirlatici";

/**
 * Bildirim merkezi: yaklaşan/gecikmiş ödemeleri zil ikonu altında listeler.
 * Tek tıkla ilgili defterin Finans görünümüne gider.
 */
export function BildirimMerkezi({
  odemeler,
  onSec
}: {
  odemeler: Odeme[];
  onSec: (o: Odeme) => void;
}) {
  const [acik, setAcik] = useState(false);
  const geciken = odemeler.filter((o) => o.kalanGun < 0).length;
  const rozet = odemeler.length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAcik((v) => !v)}
        title="Bildirimler — yaklaşan ödemeler"
        className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"
      >
        <span className="relative w-5 shrink-0 text-center">
          🔔
          {rozet > 0 && (
            <span className="absolute -right-1.5 -top-1 grid h-4 min-w-[16px] place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
              {rozet > 9 ? "9+" : rozet}
            </span>
          )}
        </span>
        <span className="truncate">Bildirimler</span>
        {geciken > 0 && (
          <span className="ml-auto shrink-0 rounded-full bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
            {geciken} gecikti
          </span>
        )}
      </button>

      {acik && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAcik(false)} />
          <div className="absolute left-0 top-full z-50 mt-2 max-h-[70vh] w-[300px] overflow-auto rounded-2xl border border-slate-200 bg-white text-left text-slate-900 shadow-xl">
            <div className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50 px-3 py-2.5">
              <b className="text-[13px]">Yaklaşan ödemeler</b>
              <span className="ml-2 text-[11px] text-slate-500">{odemeler.length} kayıt</span>
            </div>
            {odemeler.length === 0 && (
              <div className="px-3 py-6 text-center text-[12.5px] text-slate-500">
                🎉 Yaklaşan ödeme yok
              </div>
            )}
            {odemeler.map((o) => (
              <button
                key={o.anahtar}
                type="button"
                onClick={() => { onSec(o); setAcik(false); }}
                className="flex w-full items-start gap-2.5 border-b border-slate-100 px-3 py-2.5 text-left transition hover:bg-slate-50"
              >
                <span className="mt-0.5 text-base">{TUR_EMOJI[o.tur]}</span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[12.5px]">{o.baslik}</b>
                  <small className="block truncate text-[11px] text-slate-500">{o.alt}</small>
                </span>
                <span className="shrink-0 text-right">
                  <b className="block text-[12px]">{o.tutar > 0 ? `${o.tutar.toLocaleString("tr-TR")} ₺` : "—"}</b>
                  <small className={`block text-[10.5px] ${o.kalanGun < 0 ? "font-semibold text-red-600" : o.kalanGun <= 1 ? "font-semibold text-amber-600" : "text-slate-500"}`}>
                    {kalanEtiket(o.kalanGun)}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
