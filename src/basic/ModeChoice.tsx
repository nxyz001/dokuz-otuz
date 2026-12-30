"use client";
import { useApp } from "@/components/providers";
import { Seg } from "@/components/ui";

const B = ({ x, y, w, h, o = 1, c = "var(--line)" }: { x: number; y: number; w: number; h: number; o?: number; c?: string }) => <rect x={x} y={y} width={w} height={h} rx="2" fill={c} opacity={o} />;
const Pic = ({ full }: { full: boolean }) => (
  <svg viewBox="0 0 160 90" className="w-full rounded-lg border border-line bg-bg" aria-hidden>
    <rect width="34" height="90" fill="var(--panel)" />{Array.from({ length: full ? 9 : 5 }, (_, i) => <B key={i} x={6} y={8 + i * (full ? 8.5 : 14)} w={full ? 20 : 22} h={full ? 3 : 5} />)}
    {full ? <><rect x="40" y="6" width="114" height="12" rx="2" fill="var(--panel)" /><rect x="40" y="22" width="78" height="38" rx="2" fill="var(--panel)" /><rect x="122" y="22" width="32" height="38" rx="2" fill="var(--panel)" /><rect x="40" y="64" width="114" height="22" rx="2" fill="var(--panel)" />
      <B x={44} y={34} w={70} h={5} o={0.4} c="var(--fvg)" /><B x={60} y={46} w={54} h={6} o={0.35} c="var(--ob)" />{[52, 45, 48, 40, 34, 38, 30, 33, 27, 31].map((y, i) => <B key={i} x={46 + i * 6.6} y={y} w={3} h={9} c={i % 3 ? "var(--bull)" : "var(--bear)"} />)}
      {[27, 33, 39, 45, 51].map((y) => <B key={y} x={126} y={y} w={24} h={2.5} />)}{[69, 74, 79].map((y) => <B key={y} x={44} y={y} w={106} h={2} />)}</>
      : <><rect x="42" y="8" width="110" height="52" rx="4" fill="var(--panel)" /><path d="M42 48 L60 40 L76 44 L94 28 L112 33 L130 20 L152 25 V60 H42Z" fill="var(--accent)" opacity=".16" /><path d="M42 48 L60 40 L76 44 L94 28 L112 33 L130 20 L152 25" fill="none" stroke="var(--accent)" strokeWidth="2" />{[42, 81, 120].map((x) => <B key={x} x={x} y={69} w={28} h={7} />)}</>}
  </svg>
);
const OPT = [["basic", "Basit", "Beş sayfa, tek grafik, kısa cümleler. Yeni başlayanlar için."], ["detailed", "Detaylı", "Bütün sayfalar, tablolar, bölgeler ve kural ayarları. ICT bilenler için."]] as const;
/** Sitenin tamamının görünümü. Ayarlar sayfasının en üstünde durur. */
export function ModeChoice() {
  const { s, update } = useApp();
  return (
    <fieldset className="mb-8"><legend className="mb-3 text-xl font-semibold">Site görünümü</legend>
      <div className="grid max-w-3xl gap-4 sm:grid-cols-2">{OPT.map(([v, t, x]) => (
        <label key={v} className={`cursor-pointer max-sm:grid max-sm:grid-cols-[104px_1fr] max-sm:items-center max-sm:gap-x-4 max-sm:!p-3 rounded-xl border-2 bg-panel p-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${s.mode === v ? "border-accent" : "border-line hover:border-soft"}`}>
          <Pic full={v === "detailed"} /><span className="block"><span className="mt-3 flex max-sm:mt-0 items-center gap-2 text-lg font-semibold"><input type="radio" name="mode" className="size-4 accent-accent" checked={s.mode === v} onChange={() => update({ mode: v })} />{t}</span><span className="block text-soft">{x}</span></span></label>))}</div>
    </fieldset>
  );
}
const Row = ({ l, children }: { l: string; children: React.ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-4"><span className="font-medium">{l}</span>{children}</div>;
export function BasicSettings() {
  const { s, update } = useApp();
  return (
    <>
      <div className="mb-6"><h1>Ayarlar</h1><p className="mt-1 text-soft">Değişiklikler hemen kaydedilir.</p></div>
      <ModeChoice />
      <div className="max-w-3xl">
        <Row l="Grafik çizimi"><Seg label="Grafik çizimi" value={s.basicChart} onChange={(v) => update({ basicChart: v })} options={[["line", "Çizgi"], ["candles", "Mum"]]} /></Row>
        <Row l="Renkler"><Seg label="Renkler" value={s.theme} onChange={(v) => update({ theme: v })} options={[["light", "Açık"], ["dark", "Koyu"], ["system", "Cihazla aynı"]]} /></Row>
        <p className="border-t border-line pt-4 text-soft">Veri kaynağı, uyarılar ve kural ayarları Detaylı görünümde açılır.</p>
      </div>
    </>
  );
}
