import { supabase, type Resident, type Vaccination, type Anomaly } from './supabase';

// Anomaly detection types
export interface DetectionResult {
  anomalies: Omit<Anomaly, 'id' | 'detected_at'>[];
  metrics: {
    scanned: number;
    issues: number;
    scanDuration: number;
  };
}

export interface DuplicateGroup {
  type: string;
  confidence: number;
  records: Resident[];
  matchingFields: string[];
}

export interface ConflictCheck {
  entityId: string;
  conflicts: {
    field: string;
    values: any[];
    sources: string[];
  }[];
}

// Main Anomaly Detection Engine
export class AnomalyDetectionEngine {
  private static instance: AnomalyDetectionEngine;
  private isScanning: boolean = false;
  private scanCallbacks: ((anomaly: Anomaly) => void)[] = [];

  static getInstance(): AnomalyDetectionEngine {
    if (!AnomalyDetectionEngine.instance) {
      AnomalyDetectionEngine.instance = new AnomalyDetectionEngine();
    }
    return AnomalyDetectionEngine.instance;
  }

  // Subscribe to real-time anomaly detection
  onAnomalyDetected(callback: (anomaly: Anomaly) => void) {
    this.scanCallbacks.push(callback);
    return () => {
      this.scanCallbacks = this.scanCallbacks.filter(cb => cb !== callback);
    };
  }

  private notifyAnomaly(anomaly: Anomaly) {
    this.scanCallbacks.forEach(cb => cb(anomaly));
  }

  // Main scan function - runs all detection algorithms
  async performFullScan(): Promise<DetectionResult> {
    if (this.isScanning) {
      throw new Error('Scan already in progress');
    }

    this.isScanning = true;
    const startTime = Date.now();
    const allAnomalies: Omit<Anomaly, 'id' | 'detected_at'>[] = [];
    let totalScanned = 0;

    try {
      // 1. Detect duplicate residents
      const duplicateAnomalies = await this.detectDuplicateResidents();
      allAnomalies.push(...duplicateAnomalies);
      totalScanned += duplicateAnomalies.length;

      // 2. Detect conflicting vaccination dates
      const vaccinationAnomalies = await this.detectVaccinationConflicts();
      allAnomalies.push(...vaccinationAnomalies);
      totalScanned += vaccinationAnomalies.length;

      // 3. Detect abnormal health readings
      const healthAnomalies = await this.detectAbnormalHealthReadings();
      allAnomalies.push(...healthAnomalies);
      totalScanned += healthAnomalies.length;

      // 4. Detect missing critical data
      const missingDataAnomalies = await this.detectMissingCriticalData();
      allAnomalies.push(...missingDataAnomalies);
      totalScanned += missingDataAnomalies.length;

      // 5. Detect pattern anomalies
      const patternAnomalies = await this.detectPatternAnomalies();
      allAnomalies.push(...patternAnomalies);
      totalScanned += patternAnomalies.length;

      // Save anomalies to database
      for (const anomaly of allAnomalies) {
        await this.saveAnomaly(anomaly);
      }

      return {
        anomalies: allAnomalies,
        metrics: {
          scanned: totalScanned,
          issues: allAnomalies.length,
          scanDuration: Date.now() - startTime,
        },
      };
    } finally {
      this.isScanning = false;
    }
  }

  // 1. Duplicate Resident Detection
  async detectDuplicateResidents(): Promise<Omit<Anomaly, 'id' | 'detected_at'>[]> {
    const anomalies: Omit<Anomaly, 'id' | 'detected_at'>[] = [];
    
    const { data: residents, error } = await supabase
      .from('residents')
      .select('*');

    if (error || !residents) return anomalies;

    // Group by normalized name + DOB
    const groups = new Map<string, Resident[]>();
    
    for (const resident of residents) {
      const normalizedName = `${resident.first_name.toLowerCase().trim()} ${resident.last_name.toLowerCase().trim()}`;
      const key = `${normalizedName}|${resident.date_of_birth}`;
      
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(resident);
    }

    // Find duplicates
    for (const [, group] of groups) {
      if (group.length > 1) {
        anomalies.push({
          type: 'duplicate',
          severity: 'high',
          entity_type: 'resident',
          entity_id: group[0].id,
          title: `Duplicate Resident: ${group[0].first_name} ${group[0].last_name}`,
          description: `Found ${group.length} records for the same person with identical name and date of birth (${group[0].date_of_birth}).`,
          status: 'open',
          suggested_action: 'Review and merge duplicate records. Keep the most complete record.',
          metadata: {
            duplicate_ids: group.map(r => r.id),
            matching_fields: ['first_name', 'last_name', 'date_of_birth'],
            confidence: 95,
          },
        });
      }
    }

    // Also check for similar names (fuzzy matching)
    const fuzzyDuplicates = this.findFuzzyDuplicates(residents);
    anomalies.push(...fuzzyDuplicates);

    return anomalies;
  }

  private findFuzzyDuplicates(residents: Resident[]): Omit<Anomaly, 'id' | 'detected_at'>[] {
    const anomalies: Omit<Anomaly, 'id' | 'detected_at'>[] = [];
    const checked = new Set<string>();

    for (let i = 0; i < residents.length; i++) {
      for (let j = i + 1; j < residents.length; j++) {
        const r1 = residents[i];
        const r2 = residents[j];
        const pairKey = [r1.id, r2.id].sort().join('-');
        
        if (checked.has(pairKey)) continue;
        checked.add(pairKey);

        const similarity = this.calculateNameSimilarity(r1, r2);
        
        if (similarity > 0.85 && similarity < 1) {
          anomalies.push({
            type: 'duplicate',
            severity: 'medium',
            entity_type: 'resident',
            entity_id: r1.id,
            title: `Potential Duplicate: ${r1.first_name} ${r1.last_name} / ${r2.first_name} ${r2.last_name}`,
            description: `Two records have very similar names (${Math.round(similarity * 100)}% match) and may represent the same person.`,
            status: 'open',
            suggested_action: 'Verify if these are the same person by checking additional details.',
            metadata: {
              resident_1: { id: r1.id, name: `${r1.first_name} ${r1.last_name}` },
              resident_2: { id: r2.id, name: `${r2.first_name} ${r2.last_name}` },
              similarity_score: similarity,
            },
          });
        }
      }
    }

    return anomalies;
  }

  private calculateNameSimilarity(r1: Resident, r2: Resident): number {
    const name1 = `${r1.first_name} ${r1.last_name}`.toLowerCase();
    const name2 = `${r2.first_name} ${r2.last_name}`.toLowerCase();
    
    // Simple Levenshtein distance-based similarity
    const distance = this.levenshteinDistance(name1, name2);
    const maxLength = Math.max(name1.length, name2.length);
    return 1 - distance / maxLength;
  }

  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];
    
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    
    return matrix[str2.length][str1.length];
  }

  // 2. Vaccination Conflict Detection
  async detectVaccinationConflicts(): Promise<Omit<Anomaly, 'id' | 'detected_at'>[]> {
    const anomalies: Omit<Anomaly, 'id' | 'detected_at'>[] = [];
    
    const { data: vaccinations, error } = await supabase
      .from('vaccinations')
      .select('*')
      .order('administered_date', { ascending: false });

    if (error || !vaccinations) return anomalies;

    // Group by resident and vaccine
    const groups = new Map<string, Vaccination[]>();
    
    for (const vax of vaccinations) {
      const key = `${vax.resident_id}|${vax.vaccine_name.toLowerCase()}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(vax);
    }

    // Check for conflicts
    for (const [, group] of groups) {
      // Check for same dose number on different dates
      const doseMap = new Map<number, Vaccination[]>();
      
      for (const vax of group) {
        if (!doseMap.has(vax.dose_number)) {
          doseMap.set(vax.dose_number, []);
        }
        doseMap.get(vax.dose_number)!.push(vax);
      }

      for (const [doseNum, doses] of doseMap) {
        if (doses.length > 1) {
          const dates = doses.map(d => d.administered_date).join(', ');
          anomalies.push({
            type: 'conflict',
            severity: 'critical',
            entity_type: 'vaccination',
            entity_id: doses[0].id,
            title: `Conflicting Vaccination Dates: ${doses[0].vaccine_name}`,
            description: `Resident has ${doses.length} conflicting records for ${doses[0].vaccine_name} dose ${doseNum} on different dates: ${dates}.`,
            status: 'open',
            suggested_action: 'Verify the correct vaccination date from medical records and remove the incorrect entry.',
            metadata: {
              vaccine_name: doses[0].vaccine_name,
              dose_number: doseNum,
              conflicting_records: doses.map(d => ({
                id: d.id,
                date: d.administered_date,
                facility: d.facility,
              })),
            },
          });
        }
      }

      // Check for impossible date sequences (dose 2 before dose 1)
      const sortedDoses = group.sort((a, b) => a.dose_number - b.dose_number);
      for (let i = 1; i < sortedDoses.length; i++) {
        const prev = sortedDoses[i - 1];
        const curr = sortedDoses[i];
        
        if (new Date(curr.administered_date) < new Date(prev.administered_date)) {
          anomalies.push({
            type: 'conflict',
            severity: 'high',
            entity_type: 'vaccination',
            entity_id: curr.id,
            title: `Impossible Vaccination Sequence: ${curr.vaccine_name}`,
            description: `Dose ${curr.dose_number} was administered on ${curr.administered_date}, but dose ${prev.dose_number} was administered later on ${prev.administered_date}.`,
            status: 'open',
            suggested_action: 'Check vaccination records for data entry errors.',
            metadata: {
              vaccine_name: curr.vaccine_name,
              dose_sequence: sortedDoses.map(d => ({ dose: d.dose_number, date: d.administered_date })),
            },
          });
        }
      }
    }

    return anomalies;
  }

  // 3. Abnormal Health Reading Detection
  async detectAbnormalHealthReadings(): Promise<Omit<Anomaly, 'id' | 'detected_at'>[]> {
    const anomalies: Omit<Anomaly, 'id' | 'detected_at'>[] = [];
    
    const { data: records, error } = await supabase
      .from('health_records')
      .select('*')
      .eq('record_type', 'vital_signs');

    if (error || !records) return anomalies;

    for (const record of records) {
      const data = record.data as Record<string, unknown>;
      
      // Check vital signs against normal ranges
      if (data.temperature) {
        const temp = parseFloat(String(data.temperature));
        if (temp > 104 || temp < 95) {
          anomalies.push({
            type: 'abnormal',
            severity: temp > 105 || temp < 93 ? 'critical' : 'high',
            entity_type: 'health_record',
            entity_id: record.id,
            title: `Abnormal Temperature Reading: ${temp}°F`,
            description: `Temperature reading of ${temp}°F is outside the normal range (95-104°F). Please verify this reading.`,
            status: 'open',
            suggested_action: 'Verify the reading and check if the resident needs medical attention.',
            metadata: {
              reading_type: 'temperature',
              value: temp,
              unit: '°F',
              normal_range: '95-104°F',
              recorded_at: record.recorded_at,
            },
          });
        }
      }

      if (data.heart_rate) {
        const hr = parseInt(String(data.heart_rate));
        if (hr > 150 || hr < 45) {
          anomalies.push({
            type: 'abnormal',
            severity: hr > 180 || hr < 35 ? 'critical' : 'high',
            entity_type: 'health_record',
            entity_id: record.id,
            title: `Abnormal Heart Rate: ${hr} BPM`,
            description: `Heart rate of ${hr} BPM is outside the normal range (45-150 BPM).`,
            status: 'open',
            suggested_action: 'Verify the reading and assess resident condition.',
            metadata: {
              reading_type: 'heart_rate',
              value: hr,
              unit: 'BPM',
              normal_range: '45-150 BPM',
              recorded_at: record.recorded_at,
            },
          });
        }
      }

      if (data.blood_pressure_systolic && data.blood_pressure_diastolic) {
        const sys = parseInt(String(data.blood_pressure_systolic));
        const dia = parseInt(String(data.blood_pressure_diastolic));
        
        if (sys > 180 || sys < 80 || dia > 110 || dia < 50) {
          anomalies.push({
            type: 'abnormal',
            severity: sys > 200 || sys < 70 || dia > 120 || dia < 40 ? 'critical' : 'high',
            entity_type: 'health_record',
            entity_id: record.id,
            title: `Abnormal Blood Pressure: ${sys}/${dia}`,
            description: `Blood pressure reading of ${sys}/${dia} is outside the normal range (80-180/50-110).`,
            status: 'open',
            suggested_action: 'Verify the reading and consider medical evaluation.',
            metadata: {
              reading_type: 'blood_pressure',
              value: `${sys}/${dia}`,
              unit: 'mmHg',
              normal_range: '80-180/50-110',
              recorded_at: record.recorded_at,
            },
          });
        }
      }

      // Detect sudden changes from previous readings
      const { data: previousRecords } = await supabase
        .from('health_records')
        .select('*')
        .eq('resident_id', record.resident_id)
        .eq('record_type', 'vital_signs')
        .lt('recorded_at', record.recorded_at)
        .order('recorded_at', { ascending: false })
        .limit(1);

      if (previousRecords && previousRecords.length > 0) {
        const prev = previousRecords[0].data as Record<string, unknown>;
        
        if (data.weight && prev.weight) {
          const currentWeight = parseFloat(String(data.weight));
          const prevWeight = parseFloat(String(prev.weight));
          const change = Math.abs(currentWeight - prevWeight);
          const changePercent = (change / prevWeight) * 100;
          
          if (changePercent > 10) {
            anomalies.push({
              type: 'abnormal',
              severity: changePercent > 20 ? 'high' : 'medium',
              entity_type: 'health_record',
              entity_id: record.id,
              title: `Significant Weight Change: ${change.toFixed(1)} lbs`,
              description: `Resident's weight changed by ${changePercent.toFixed(1)}% (${change.toFixed(1)} lbs) since last recording.`,
              status: 'open',
              suggested_action: 'Verify the measurement and investigate potential causes.',
              metadata: {
                reading_type: 'weight',
                previous_value: prevWeight,
                current_value: currentWeight,
                change: change,
                change_percent: changePercent,
              },
            });
          }
        }
      }
    }

    return anomalies;
  }

  // 4. Missing Critical Data Detection
  async detectMissingCriticalData(): Promise<Omit<Anomaly, 'id' | 'detected_at'>[]> {
    const anomalies: Omit<Anomaly, 'id' | 'detected_at'>[] = [];
    
    // Check residents missing critical info
    const { data: residents, error } = await supabase
      .from('residents')
      .select('*');

    if (error || !residents) return anomalies;

    for (const resident of residents) {
      const missingFields: string[] = [];
      
      if (!resident.email) missingFields.push('email');
      if (!resident.phone) missingFields.push('phone');
      if (!resident.address) missingFields.push('address');
      
      if (missingFields.length > 0) {
        anomalies.push({
          type: 'missing',
          severity: missingFields.length > 2 ? 'high' : 'medium',
          entity_type: 'resident',
          entity_id: resident.id,
          title: `Missing Contact Information: ${resident.first_name} ${resident.last_name}`,
          description: `Resident record is missing ${missingFields.join(', ')}.`,
          status: 'open',
          suggested_action: 'Collect missing contact information from the resident or their family.',
          metadata: {
            missing_fields: missingFields,
            has_contact_info: missingFields.length < 2,
          },
        });
      }

      // Check for missing recent health records
      const { data: recentRecords } = await supabase
        .from('health_records')
        .select('*')
        .eq('resident_id', resident.id)
        .gte('recorded_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());

      if (!recentRecords || recentRecords.length === 0) {
        anomalies.push({
          type: 'missing',
          severity: 'medium',
          entity_type: 'health_record',
          entity_id: resident.id,
          title: `No Recent Health Records: ${resident.first_name} ${resident.last_name}`,
          description: 'No health records have been recorded for this resident in the last 30 days.',
          status: 'open',
          suggested_action: 'Schedule a wellness check and update health records.',
          metadata: {
            days_since_last_record: 30,
            resident_id: resident.id,
          },
        });
      }

      // Check for missing vaccination records
      const { data: vaccinations } = await supabase
        .from('vaccinations')
        .select('*')
        .eq('resident_id', resident.id);

      const requiredVaccines = ['Influenza', 'COVID-19', 'Tetanus'];
      const receivedVaccines = vaccinations?.map(v => v.vaccine_name) || [];
      const missingVaccines = requiredVaccines.filter(v => !receivedVaccines.includes(v));

      if (missingVaccines.length > 0) {
        anomalies.push({
          type: 'missing',
          severity: 'medium',
          entity_type: 'vaccination',
          entity_id: resident.id,
          title: `Missing Vaccination Records: ${resident.first_name} ${resident.last_name}`,
          description: `No records found for required vaccines: ${missingVaccines.join(', ')}.`,
          status: 'open',
          suggested_action: 'Check vaccination history and schedule missing vaccinations.',
          metadata: {
            missing_vaccines: missingVaccines,
            received_vaccines: receivedVaccines,
          },
        });
      }
    }

    return anomalies;
  }

  // 5. Pattern Anomaly Detection
  async detectPatternAnomalies(): Promise<Omit<Anomaly, 'id' | 'detected_at'>[]> {
    const anomalies: Omit<Anomaly, 'id' | 'detected_at'>[] = [];
    
    // Detect unusual recording patterns
    const { data: records, error } = await supabase
      .from('health_records')
      .select('*')
      .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString());

    if (error || !records) return anomalies;

    // Group by recorder
    const recorderStats = new Map<string, number>();
    for (const record of records) {
      const count = recorderStats.get(record.recorded_by) || 0;
      recorderStats.set(record.recorded_by, count + 1);
    }

    // Check for unusual patterns
    const counts = Array.from(recorderStats.values());
    const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
    const stdDev = Math.sqrt(counts.map(c => Math.pow(c - avg, 2)).reduce((a, b) => a + b, 0) / counts.length);

    for (const [recorder, count] of recorderStats) {
      if (count > avg + 2 * stdDev) {
        anomalies.push({
          type: 'pattern',
          severity: 'low',
          entity_type: 'system',
          entity_id: recorder,
          title: `Unusual Recording Activity`,
          description: `${recorder} has recorded ${count} entries in the last 7 days, which is significantly above average.`,
          status: 'open',
          suggested_action: 'Review entries for data quality and verify workload distribution.',
          metadata: {
            recorder: recorder,
            entry_count: count,
            average: Math.round(avg),
            standard_deviation: Math.round(stdDev),
          },
        });
      }
    }

    // Detect after-hours data entry (potential data entry errors)
    for (const record of records) {
      const hour = new Date(record.created_at).getHours();
      if (hour < 6 || hour > 22) {
        anomalies.push({
          type: 'pattern',
          severity: 'low',
          entity_type: 'health_record',
          entity_id: record.id,
          title: `After-Hours Data Entry`,
          description: `Record was entered at ${hour}:00, outside normal operating hours.`,
          status: 'open',
          suggested_action: 'Verify the timestamp is correct and not a system error.',
          metadata: {
            recorded_at: record.recorded_at,
            entry_hour: hour,
            recorded_by: record.recorded_by,
          },
        });
      }
    }

    return anomalies;
  }

  // Save anomaly to database
  private async saveAnomaly(anomaly: Omit<Anomaly, 'id' | 'detected_at'>): Promise<void> {
    // Check if similar anomaly already exists and is still open
    const { data: existing } = await supabase
      .from('anomalies')
      .select('*')
      .eq('entity_id', anomaly.entity_id)
      .eq('type', anomaly.type)
      .eq('status', 'open')
      .limit(1);

    if (existing && existing.length > 0) {
      // Update existing anomaly
      await supabase
        .from('anomalies')
        .update({
          ...anomaly,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing[0].id);
    } else {
      // Create new anomaly
      const { data, error } = await supabase
        .from('anomalies')
        .insert({
          ...anomaly,
          detected_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (data && !error) {
        this.notifyAnomaly(data as Anomaly);
      }
    }
  }

  // Get data quality metrics
  async getDataQualityMetrics(): Promise<{
    totalResidents: number;
    totalRecords: number;
    openAnomalies: number;
    resolvedAnomalies: number;
    qualityScore: number;
  }> {
    const [{ count: residents }, { count: records }, { count: openAnomalies }, { count: resolvedAnomalies }] = await Promise.all([
      supabase.from('residents').select('*', { count: 'exact', head: true }),
      supabase.from('health_records').select('*', { count: 'exact', head: true }),
      supabase.from('anomalies').select('*', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('anomalies').select('*', { count: 'exact', head: true }).eq('status', 'resolved'),
    ]);

    const totalAnomalies = (openAnomalies || 0) + (resolvedAnomalies || 0);
    const qualityScore = totalAnomalies > 0 
      ? Math.round(((resolvedAnomalies || 0) / totalAnomalies) * 100)
      : 100;

    return {
      totalResidents: residents || 0,
      totalRecords: records || 0,
      openAnomalies: openAnomalies || 0,
      resolvedAnomalies: resolvedAnomalies || 0,
      qualityScore,
    };
  }

  // Resolve an anomaly
  async resolveAnomaly(anomalyId: string, resolution?: string): Promise<void> {
    await supabase
      .from('anomalies')
      .update({
        status: 'resolved',
        resolution,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', anomalyId);
  }

  // Dismiss an anomaly
  async dismissAnomaly(anomalyId: string, reason?: string): Promise<void> {
    await supabase
      .from('anomalies')
      .update({
        status: 'dismissed',
        dismissal_reason: reason,
        dismissed_at: new Date().toISOString(),
      })
      .eq('id', anomalyId);
  }
}

export const anomalyEngine = AnomalyDetectionEngine.getInstance();
