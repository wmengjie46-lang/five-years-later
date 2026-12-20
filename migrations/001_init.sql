-- 《五年后的我》表结构的唯一来源。
-- 这份 SQL 同时用于线上 Postgres 和本地 SQLite，只使用两边都支持的语法。
-- JSON 字段统一存成 TEXT，由应用层序列化。
-- 用户表叫 app_user 而不是 user：user 是 Postgres 保留字，Qoder Sites 的授权声明不接受（SPEC 补充 v1.13）。
-- 列名也不用关键字：平台的受限 DDL 不接受带引号的列名，而 end 不带引号又是语法错误，所以时间列叫 start_time / end_time / block_date（SPEC 补充 v1.16）。

CREATE TABLE IF NOT EXISTS app_user (
  id TEXT PRIMARY KEY,
  nickname TEXT,
  grade TEXT,
  major TEXT,
  is_working BOOLEAN NOT NULL DEFAULT FALSE,
  goal_5y TEXT,
  goal_5y_detail TEXT,
  pain_point TEXT,
  first_letter TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
  sleep_window TEXT,
  commute_window TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS avatar (
  user_id TEXT PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  base_image_url TEXT NOT NULL,
  state_images TEXT NOT NULL DEFAULT '{}',
  style_desc TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS skill (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  level INTEGER NOT NULL DEFAULT 0,
  evidence_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_skill_user ON skill (user_id);

CREATE TABLE IF NOT EXISTS course_block (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  title TEXT NOT NULL,
  location TEXT,
  source TEXT NOT NULL CHECK (source IN ('screenshot', 'ics', 'manual')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_course_block_user ON course_block (user_id);

CREATE TABLE IF NOT EXISTS inbox_item (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  raw_text TEXT,
  image_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  parsed BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_inbox_item_user ON inbox_item (user_id);

CREATE TABLE IF NOT EXISTS task (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('english', 'paper', 'review', 'group', 'other')),
  deadline TEXT,
  deadline_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  est_minutes INTEGER NOT NULL,
  skill_id TEXT REFERENCES skill(id) ON DELETE SET NULL,
  source_inbox_id TEXT REFERENCES inbox_item(id) ON DELETE SET NULL,
  quote TEXT,
  is_habit BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_task_user ON task (user_id);
CREATE INDEX IF NOT EXISTS idx_task_skill ON task (skill_id);
CREATE INDEX IF NOT EXISTS idx_task_source_inbox ON task (source_inbox_id);

CREATE TABLE IF NOT EXISTS time_block (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  block_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  starter_pack TEXT,
  pregen_at TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_time_block_task ON time_block (task_id);
CREATE INDEX IF NOT EXISTS idx_time_block_date ON time_block (block_date);

CREATE TABLE IF NOT EXISTS action_log (
  id TEXT PRIMARY KEY,
  time_block_id TEXT NOT NULL REFERENCES time_block(id) ON DELETE CASCADE,
  pushed_at TEXT NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('morning', 'afternoon', 'evening', 'night')),
  type TEXT NOT NULL,
  size_minutes INTEGER NOT NULL,
  started BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TEXT,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  skip_reason TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_action_log_time_block ON action_log (time_block_id);

CREATE TABLE IF NOT EXISTS evidence (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  resume_line TEXT,
  attachment_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_evidence_user ON evidence (user_id);
CREATE INDEX IF NOT EXISTS idx_evidence_task ON evidence (task_id);
CREATE INDEX IF NOT EXISTS idx_evidence_skill ON evidence (skill_id);

CREATE TABLE IF NOT EXISTS weekly_review (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  stats TEXT NOT NULL,
  letter_text TEXT NOT NULL,
  next_three TEXT NOT NULL,
  printed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_weekly_review_user ON weekly_review (user_id);

-- 运维表（SPEC 补充 v1.4）：按天统计 AI 调用次数，用于每日上限。
-- bucket 取值：global、u:<用户 ID>、ip:<加盐哈希>，不存原始 IP。
CREATE TABLE IF NOT EXISTS ai_usage (
  bucket TEXT NOT NULL,
  day TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, day)
);
