import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://crzohnhethzkpshxfuwv.supabase.co';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNyem9obmhldGh6a3BzaHhmdXd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE4NTM2MjcsImV4cCI6MjA4NzQyOTYyN30.kea8RQnPlm-nfzve4Qd4xPR563u-Gy70xCu45DFrqdA';

export const supabase = createClient(supabaseUrl, supabaseKey);

// Database types for our data integrity checker
export interface Resident {
  id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  email?: string;
  phone?: string;
  address?: string;
  created_at: string;
  updated_at: string;
}

export interface HealthRecord {
  id: string;
  resident_id: string;
  record_type: 'vital_signs' | 'medication' | 'vaccination' | 'allergy' | 'diagnosis';
  data: Record<string, any>;
  recorded_at: string;
  recorded_by: string;
  created_at: string;
}

export interface Vaccination {
  id: string;
  resident_id: string;
  vaccine_name: string;
  dose_number: number;
  administered_date: string;
  administered_by: string;
  facility: string;
  notes?: string;
  created_at: string;
}

export interface Anomaly {
  id: string;
  type: 'duplicate' | 'conflict' | 'missing' | 'abnormal' | 'pattern';
  severity: 'low' | 'medium' | 'high' | 'critical';
  entity_type: 'resident' | 'health_record' | 'vaccination' | 'system';
  entity_id: string;
  title: string;
  description: string;
  detected_at: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  suggested_action?: string;
  metadata?: Record<string, any>;
}

export interface DataQualityMetrics {
  total_records: number;
  anomalies_detected: number;
  anomalies_resolved: number;
  data_quality_score: number;
  last_scan_at: string;
}
