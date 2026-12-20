-- 生活画像（开头改版，SPEC 补充 v1.22）：JSON 文本，存版本号、第 1 题和第 3 题的选择、三个关键词、画像描述。
-- 第 7 题自己写的内容不存。可空：老用户没有画像。
ALTER TABLE app_user ADD COLUMN life_portrait TEXT;
