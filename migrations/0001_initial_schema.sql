PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'officer', 'admin')),
  department_id TEXT,
  phone TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  icon TEXT NOT NULL DEFAULT 'CircleHelp',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  citizen_id TEXT NOT NULL REFERENCES users(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  department_id TEXT REFERENCES departments(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  location TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Normal',
  status TEXT NOT NULL DEFAULT 'Pending Review'
    CHECK (status IN ('Pending Review','Rejected','Assigned','In Progress','Resolved','Reopened','Closed')),
  assigned_officer_id TEXT REFERENCES users(id),
  resolution_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS complaint_updates (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS complaint_attachments (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL UNIQUE REFERENCES complaints(id),
  citizen_id TEXT NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_activity (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_complaints_citizen ON complaints(citizen_id);
CREATE INDEX IF NOT EXISTS idx_complaints_department ON complaints(department_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_updates_complaint ON complaint_updates(complaint_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

INSERT OR IGNORE INTO departments (id, name, description) VALUES
('dept-roads', 'Roads & Infrastructure', 'Road repairs, potholes and public infrastructure'),
('dept-sanitation', 'Sanitation', 'Waste collection and cleanliness'),
('dept-water', 'Water Supply', 'Water leakage and supply issues'),
('dept-electricity', 'Street Lighting', 'Streetlights and public lighting');

INSERT OR IGNORE INTO categories (id, name, icon) VALUES
('cat-roads', 'Road Damage', 'Construction'),
('cat-garbage', 'Garbage & Sanitation', 'Trash2'),
('cat-water', 'Water Leakage', 'Droplets'),
('cat-light', 'Streetlight Issue', 'Lightbulb'),
('cat-drainage', 'Drainage & Sewage', 'Waves'),
('cat-other', 'Other Civic Issue', 'CircleHelp');

-- Fictional demonstration accounts. Change these before any real-world use.
INSERT OR IGNORE INTO users (id, name, email, password, role, department_id) VALUES
('user-admin', 'CivicTrack Administrator', 'admin@civictrack.demo', 'admin123', 'admin', NULL),
('user-officer', 'Aarav Sharma', 'officer@civictrack.demo', 'officer123', 'officer', 'dept-roads'),
('user-citizen', 'Priya Verma', 'citizen@civictrack.demo', 'citizen123', 'citizen', NULL);

INSERT OR IGNORE INTO complaints
(id, reference, citizen_id, category_id, department_id, title, description, location, priority, status, assigned_officer_id)
VALUES
('cmp-demo-001', 'CT-2026-0001', 'user-citizen', 'cat-roads', 'dept-roads', 'Large pothole near the market', 'A deep pothole has developed near the main market entrance and is difficult to avoid.', 'Main Market Road, Central Ward', 'High', 'In Progress', 'user-officer'),
('cmp-demo-002', 'CT-2026-0002', 'user-citizen', 'cat-light', NULL, 'Streetlight not working', 'The streetlight outside the community park has not been working for several days.', 'Community Park, Block B', 'Normal', 'Pending Review', NULL);

INSERT OR IGNORE INTO complaint_updates (id, complaint_id, actor_id, status, note) VALUES
('upd-demo-001', 'cmp-demo-001', 'user-citizen', 'Pending Review', 'Complaint submitted by citizen.'),
('upd-demo-002', 'cmp-demo-001', 'user-admin', 'Assigned', 'Assigned to Roads & Infrastructure.'),
('upd-demo-003', 'cmp-demo-001', 'user-officer', 'In Progress', 'Site inspection has been scheduled.'),
('upd-demo-004', 'cmp-demo-002', 'user-citizen', 'Pending Review', 'Complaint submitted by citizen.');