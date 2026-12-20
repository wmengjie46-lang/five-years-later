-- 桌宠配对：网页上生成 6 位配对码，桌宠输入后认出是谁。10 分钟内有效，用一次就删。
-- expires_at 存 ISO 时间文本，Postgres 和 SQLite 通用，过期判断在代码里做。
CREATE TABLE IF NOT EXISTS pair_code (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 提醒和宠物的设置（JSON 文本）。网页里改，桌宠读。
ALTER TABLE app_user ADD COLUMN settings TEXT;
