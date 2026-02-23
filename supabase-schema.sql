-- DataGuard AI - Supabase Database Schema
-- Run this in your Supabase SQL Editor to set up the database

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Residents table
CREATE TABLE IF NOT EXISTS residents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  email TEXT,
  phone TEXT,
  address TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Health records table
CREATE TABLE IF NOT EXISTS health_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL CHECK (record_type IN ('vital_signs', 'medication', 'vaccination', 'allergy', 'diagnosis', 'note')),
  data JSONB NOT NULL DEFAULT '{}',
  recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  recorded_by TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Vaccinations table
CREATE TABLE IF NOT EXISTS vaccinations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
  vaccine_name TEXT NOT NULL,
  dose_number INTEGER NOT NULL DEFAULT 1,
  administered_date DATE NOT NULL,
  administered_by TEXT NOT NULL,
  facility TEXT,
  lot_number TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Anomalies table - stores detected data integrity issues
CREATE TABLE IF NOT EXISTS anomalies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  type TEXT NOT NULL CHECK (type IN ('duplicate', 'conflict', 'missing', 'abnormal', 'pattern')),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('resident', 'health_record', 'vaccination', 'system')),
  entity_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  detected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  suggested_action TEXT,
  resolution TEXT,
  resolution_notes TEXT,
  resolved_at TIMESTAMP WITH TIME ZONE,
  dismissed_at TIMESTAMP WITH TIME ZONE,
  dismissal_reason TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Data quality metrics history
CREATE TABLE IF NOT EXISTS data_quality_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  total_residents INTEGER DEFAULT 0,
  total_records INTEGER DEFAULT 0,
  open_anomalies INTEGER DEFAULT 0,
  resolved_anomalies INTEGER DEFAULT 0,
  data_quality_score INTEGER DEFAULT 100,
  scan_duration_ms INTEGER,
  scanned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_residents_name ON residents(last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_residents_dob ON residents(date_of_birth);
CREATE INDEX IF NOT EXISTS idx_health_records_resident ON health_records(resident_id);
CREATE INDEX IF NOT EXISTS idx_health_records_type ON health_records(record_type);
CREATE INDEX IF NOT EXISTS idx_health_records_recorded_at ON health_records(recorded_at);
CREATE INDEX IF NOT EXISTS idx_vaccinations_resident ON vaccinations(resident_id);
CREATE INDEX IF NOT EXISTS idx_vaccinations_name ON vaccinations(vaccine_name);
CREATE INDEX IF NOT EXISTS idx_anomalies_status ON anomalies(status);
CREATE INDEX IF NOT EXISTS idx_anomalies_severity ON anomalies(severity);
CREATE INDEX IF NOT EXISTS idx_anomalies_type ON anomalies(type);
CREATE INDEX IF NOT EXISTS idx_anomalies_detected_at ON anomalies(detected_at);

-- Enable Row Level Security (RLS)
ALTER TABLE residents ENABLE ROW LEVEL SECURITY;
ALTER TABLE health_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE vaccinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE anomalies ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_quality_metrics ENABLE ROW LEVEL SECURITY;

-- Create policies (adjust for your authentication setup)
CREATE POLICY "Allow all access" ON residents FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access" ON health_records FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access" ON vaccinations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access" ON anomalies FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access" ON data_quality_metrics FOR ALL USING (true) WITH CHECK (true);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers for updated_at
CREATE TRIGGER update_residents_updated_at BEFORE UPDATE ON residents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_anomalies_updated_at BEFORE UPDATE ON anomalies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert sample data for testing
INSERT INTO residents (first_name, last_name, date_of_birth, email, phone, address) VALUES
  ('John', 'Smith', '1950-03-15', 'john.smith@email.com', '555-0101', '123 Main St'),
  ('Mary', 'Johnson', '1945-07-22', 'mary.j@email.com', '555-0102', '456 Oak Ave'),
  ('Robert', 'Williams', '1938-11-08', 'bob.w@email.com', '555-0103', '789 Pine Rd'),
  ('Patricia', 'Brown', '1952-01-30', 'pat.brown@email.com', '555-0104', '321 Elm St'),
  ('James', 'Davis', '1942-09-12', 'james.davis@email.com', '555-0105', '654 Maple Dr'),
  ('John', 'Smith', '1950-03-15', 'johnsmith2@email.com', '555-0106', '987 Cedar Ln')  -- Duplicate for testing
ON CONFLICT DO NOTHING;

-- Insert sample health records
INSERT INTO health_records (resident_id, record_type, data, recorded_by, notes)
SELECT 
  id,
  'vital_signs',
  jsonb_build_object(
    'temperature', 98.6,
    'heart_rate', 72,
    'blood_pressure_systolic', 120,
    'blood_pressure_diastolic', 80,
    'weight', 170
  ),
  'Dr. Sarah Chen',
  'Regular checkup'
FROM residents
WHERE first_name = 'John' AND last_name = 'Smith'
LIMIT 1;

-- Insert sample vaccinations
INSERT INTO vaccinations (resident_id, vaccine_name, dose_number, administered_date, administered_by, facility)
SELECT 
  id,
  'Influenza',
  1,
  '2024-01-15',
  'Nurse Johnson',
  'City Health Center'
FROM residents
WHERE first_name = 'John' AND last_name = 'Smith'
LIMIT 1;

-- Insert sample conflict for testing (same person, different vaccine dates)
INSERT INTO vaccinations (resident_id, vaccine_name, dose_number, administered_date, administered_by, facility)
SELECT 
  id,
  'COVID-19',
  1,
  '2024-02-01',
  'Nurse Johnson',
  'City Health Center'
FROM residents
WHERE first_name = 'John' AND last_name = 'Smith'
LIMIT 1;

INSERT INTO vaccinations (resident_id, vaccine_name, dose_number, administered_date, administered_by, facility)
SELECT 
  id,
  'COVID-19',
  1,
  '2024-02-15',  -- Same dose, different date (conflict!)
  'Nurse Williams',
  'County Clinic'
FROM residents
WHERE first_name = 'John' AND last_name = 'Smith'
LIMIT 1;

-- Insert abnormal reading for testing
INSERT INTO health_records (resident_id, record_type, data, recorded_by, notes)
SELECT 
  id,
  'vital_signs',
  jsonb_build_object(
    'temperature', 106.2,  -- Abnormally high!
    'heart_rate', 145,
    'blood_pressure_systolic', 180,
    'blood_pressure_diastolic', 110,
    'weight', 165
  ),
  'Dr. Sarah Chen',
  'Emergency visit'
FROM residents
WHERE first_name = 'Mary' AND last_name = 'Johnson'
LIMIT 1;

-- Create realtime publication for anomalies
DROP PUBLICATION IF EXISTS supabase_realtime;
CREATE PUBLICATION supabase_realtime;

ALTER PUBLICATION supabase_realtime ADD TABLE anomalies;
ALTER PUBLICATION supabase_realtime ADD TABLE residents;
ALTER PUBLICATION supabase_realtime ADD TABLE health_records;
ALTER PUBLICATION supabase_realtime ADD TABLE vaccinations;
