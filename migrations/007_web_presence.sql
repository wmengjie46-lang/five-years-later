-- 网页在不在（SPEC 补充 v1.45）：网页在前台时每 30 秒记一次时间，切走或关掉时清空。
-- 桌宠读它：网页在就藏起来，离开网页再出来。ISO 时间文本，Postgres 和 SQLite 通用。
ALTER TABLE app_user ADD COLUMN web_seen_at TEXT;
