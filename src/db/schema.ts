import { integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const instruments = sqliteTable("instruments", {
  id: text("id").primaryKey(), symbol: text("symbol").notNull(), kind: text("kind", { enum: ["futures", "cfd", "etf"] }).notNull(),
  tickSize: real("tick_size").notNull(), pointValue: real("point_value").notNull(),
});
/** Kaynak anahtarın parçasıdır: farklı kaynakların fiyatları (ör. back-adjusted CSV ve Yahoo) karışmaz. */
export const candles = sqliteTable("candles", {
  instrumentId: text("instrument_id").notNull(), source: text("source").notNull(), tf: text("tf").notNull(), ts: integer("ts_utc").notNull(),
  o: real("open").notNull(), h: real("high").notNull(), l: real("low").notNull(), c: real("close").notNull(), v: real("volume").notNull(),
}, (t) => [primaryKey({ columns: [t.instrumentId, t.source, t.tf, t.ts] })]);
export const openStats = sqliteTable("open_stats", {
  instrumentId: text("instrument_id").notNull(), source: text("source").notNull(), tf: text("tf").notNull(), dayNy: text("day_ny").notNull(), ref: text("ref").notNull(),
  weekday: integer("weekday").notNull(), firstMoveDir: text("first_move_dir"), firstMoveTime: integer("first_move_time"), sweptRef: real("swept_ref"),
  reversal: integer("reversal", { mode: "boolean" }).notNull(), reversalTime: integer("reversal_time"), mfePts: real("mfe_pts"), maePts: real("mae_pts"),
  paramsHash: text("params_hash").notNull(), dataSig: text("data_sig").notNull(), rowJson: text("row_json").notNull(),
}, (t) => [primaryKey({ columns: [t.instrumentId, t.source, t.tf, t.dayNy, t.ref] })]);
export const journal = sqliteTable("journal_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }), createdAt: integer("created_at").notNull(), dayNy: text("day_ny").notNull(), instrumentId: text("instrument_id").notNull(),
  visitorId: text("visitor_id").notNull().default(""), setup: text("setup").notNull(), tags: text("tags").notNull(), notes: text("notes").notNull(), direction: text("direction"), screenshot: text("screenshot"),
  plannedEntry: real("planned_entry"), plannedStop: real("planned_stop"), plannedTarget: real("planned_target"), resultR: real("result_r"),
});
/** Basit grafikte kullanıcının koyduğu işaretler. */
export const userMarks = sqliteTable("user_marks", { id: text("id").primaryKey(), visitorId: text("visitor_id").notNull().default(""), instrumentId: text("instrument_id").notNull(), ts: integer("ts_utc").notNull(), price: real("price").notNull(), note: text("note").notNull() });
/** Yanlış erişim kodu denemeleri; bir günden eskisi silinir. */
export const loginFails = sqliteTable("login_fails", { id: integer("id").primaryKey({ autoIncrement: true }), ip: text("ip").notNull(), ts: integer("ts_utc").notNull() });
export const settingsTable = sqliteTable("settings", { key: text("key").primaryKey(), valueJson: text("value_json").notNull() });

/** Eski kurulumlarda visitor_id sütunu yoktur; DDL'den sonra eklenir ve dizinler ancak o zaman kurulur. */
export const AFTER = [
  `CREATE INDEX IF NOT EXISTS user_marks_visitor ON user_marks(visitor_id, instrument_id, ts_utc)`,
  `CREATE INDEX IF NOT EXISTS journal_visitor ON journal_entries(visitor_id, day_ny)`,
];
/** İlk açılışta çalışan kurulum. Şema değişirse burası da güncellenmeli. */
export const DDL = [
  `CREATE TABLE IF NOT EXISTS instruments(id TEXT PRIMARY KEY, symbol TEXT NOT NULL, kind TEXT NOT NULL, tick_size REAL NOT NULL, point_value REAL NOT NULL)`,
  `INSERT OR IGNORE INTO instruments VALUES('NQ','NQ sürekli kontrat','futures',0.25,20),('NAS100','NAS100 CFD','cfd',0.1,1),('ES','ES sürekli kontrat','futures',0.25,50),('YM','YM sürekli kontrat','futures',1,5)`,
  `CREATE TABLE IF NOT EXISTS candles(instrument_id TEXT NOT NULL, source TEXT NOT NULL, tf TEXT NOT NULL, ts_utc INTEGER NOT NULL, open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume REAL NOT NULL, PRIMARY KEY(instrument_id, source, tf, ts_utc)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS open_stats(instrument_id TEXT NOT NULL, source TEXT NOT NULL, tf TEXT NOT NULL, day_ny TEXT NOT NULL, ref TEXT NOT NULL, weekday INTEGER NOT NULL, first_move_dir TEXT, first_move_time INTEGER, swept_ref REAL, reversal INTEGER NOT NULL, reversal_time INTEGER, mfe_pts REAL, mae_pts REAL, params_hash TEXT NOT NULL, data_sig TEXT NOT NULL, row_json TEXT NOT NULL, PRIMARY KEY(instrument_id, source, tf, day_ny, ref))`,
  `CREATE TABLE IF NOT EXISTS journal_entries(id INTEGER PRIMARY KEY AUTOINCREMENT, visitor_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, day_ny TEXT NOT NULL, instrument_id TEXT NOT NULL, setup TEXT NOT NULL, tags TEXT NOT NULL, notes TEXT NOT NULL, direction TEXT, screenshot TEXT, planned_entry REAL, planned_stop REAL, planned_target REAL, result_r REAL)`,
  `CREATE TABLE IF NOT EXISTS user_marks(id TEXT PRIMARY KEY, visitor_id TEXT NOT NULL DEFAULT '', instrument_id TEXT NOT NULL, ts_utc INTEGER NOT NULL, price REAL NOT NULL, note TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_fails(id INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT NOT NULL, ts_utc INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value_json TEXT NOT NULL)`,
];
