-- 形象图片（基础形象和状态图）。平台文件存储确认之前先存在数据库里，用 base64 文本保证 Postgres 和 SQLite 通用。
-- (user_id, state) 是主键，同时用来“认领”一张待生成的图，避免多个请求重复调用付费接口。
-- 这里永远不存用户上传的原始照片。
CREATE TABLE IF NOT EXISTS avatar_image (
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('base', 'happy', 'focus', 'tired', 'stage1', 'stage2', 'stage3')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'ready', 'failed')),
  mime TEXT,
  data TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, state)
);
