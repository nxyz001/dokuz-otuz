import { expect, it } from "vitest";
import { convert, guessMapping, parseCsv, parseTime } from "./csv";

const run = (s: string, tz = "America/New_York", o = {}) => { const t = parseCsv(s); return convert(t, guessMapping(t), tz, o); };
const T = Date.UTC(2026, 11, 10, 14, 30);

it("TradingView (epoch), Databento (ISO), FirstRate (başlıksız ET), MetaTrader", () => {
  expect(run(`time,open,high,low,close,Volume\n${T / 1000},1,3,1,2,5\n${T / 1000 + 60},2,3,1,2,5`)).toMatchObject({ bad: 0, tfMin: 1, bars: [{ t: T, h: 3, v: 5 }, { t: T + 60_000 }] });
  expect(run(`ts_event,rtype,open,high,low,close,volume\n2026-12-10T14:30:00.000000000Z,33,1,3,1,2,5`).bars[0].t).toBe(T);
  expect(run(`2026-12-10 09:30:00,1,3,1,2,5\n2026-12-10 09:31:00,1,3,1,2,5`).bars[0].t).toBe(T);
  expect(run(`<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\n2026.12.10\t16:30:00\t1\t3\t1\t2\t5`, "Europe/Athens").bars[0]).toMatchObject({ t: T, v: 5 });
});
it("noktalı virgül ve ondalık virgül, bozuk satır, kapanış damgası", () => {
  const r = run("date;open;high;low;close\n2026-12-10 09:31;1,5;3;1;2\n2026-12-10 09:32;5;3;1;2\n2026-12-10 09:32;2;3;1;2\n2026-12-10 09:33;2;3;1;2", undefined, { closeStamped: true });
  expect(r.bad).toBe(1); expect(r.bars[0]).toMatchObject({ t: T, o: 1.5 });
});
it("gün/ay sırası", () => {
  expect(parseTime("10/12/2026 14:30", "UTC", true)).toBe(T); expect(parseTime("12/10/2026 14:30", "UTC")).toBe(T); expect(parseTime("abc", "UTC")).toBeNaN();
});
