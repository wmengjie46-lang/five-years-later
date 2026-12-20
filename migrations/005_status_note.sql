-- 状态选了“其他”时自己填的内容（建档改版，SPEC 补充 v1.14）。可空，没有默认值。
ALTER TABLE app_user ADD COLUMN status_note TEXT;
