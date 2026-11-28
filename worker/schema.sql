-- 卡密库存表：一码一用，激活后绑定设备
CREATE TABLE IF NOT EXISTS licenses (
  code TEXT PRIMARY KEY,
  serial INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'unused', -- unused | used | revoked
  device TEXT,
  activated_at TEXT,
  note TEXT
);

CREATE INDEX IF NOT EXISTS idx_licenses_device ON licenses (device);
CREATE INDEX IF NOT EXISTS idx_licenses_status ON licenses (status);
