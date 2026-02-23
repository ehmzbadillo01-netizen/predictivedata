# DataGuard AI - Predictive Data Integrity Checker

An AI-powered system that automatically detects potential data inconsistencies before they occur. Designed for healthcare and elderly care facilities to maintain pristine data quality.

![DataGuard AI Dashboard](https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200)

## Features

### 🔍 Predictive Anomaly Detection
- **Duplicate Detection**: Identifies duplicate resident entries using fuzzy matching
- **Conflict Detection**: Flags conflicting vaccination dates and impossible sequences
- **Abnormal Reading Detection**: Alerts on vital signs outside normal ranges
- **Missing Data Detection**: Identifies incomplete records and missing critical information
- **Pattern Recognition**: Detects unusual data entry patterns

### 📊 Real-Time Dashboard
- Data quality score visualization
- Severity-based anomaly categorization
- Interactive anomaly cards with detailed information
- Filter and search capabilities
- Real-time updates via Supabase

### 🤖 AI-Powered Analysis
- Machine learning-based pattern recognition
- Confidence scoring for duplicate detection
- Context-aware validation rules
- Automated suggested actions

## Tech Stack

- **Frontend**: React + TypeScript + Vite
- **Styling**: Tailwind CSS + shadcn/ui
- **Backend**: Supabase (PostgreSQL + Realtime)
- **Icons**: Lucide React

## Quick Start

### 1. Clone and Install

```bash
git clone <repository-url>
cd dataguard-ai
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to the SQL Editor
3. Run the schema from `supabase-schema.sql`
4. Copy your project URL and anon key

### 3. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` with your Supabase credentials:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 4. Run the Application

```bash
npm run dev
```

Visit `http://localhost:5173` to see the dashboard.

## Database Schema

### Residents
```sql
- id: UUID (primary key)
- first_name: TEXT
- last_name: TEXT
- date_of_birth: DATE
- email: TEXT
- phone: TEXT
- address: TEXT
- created_at: TIMESTAMP
```

### Health Records
```sql
- id: UUID (primary key)
- resident_id: UUID (foreign key)
- record_type: ENUM (vital_signs, medication, vaccination, allergy, diagnosis)
- data: JSONB
- recorded_at: TIMESTAMP
- recorded_by: TEXT
```

### Vaccinations
```sql
- id: UUID (primary key)
- resident_id: UUID (foreign key)
- vaccine_name: TEXT
- dose_number: INTEGER
- administered_date: DATE
- administered_by: TEXT
- facility: TEXT
```

### Anomalies
```sql
- id: UUID (primary key)
- type: ENUM (duplicate, conflict, missing, abnormal, pattern)
- severity: ENUM (low, medium, high, critical)
- entity_type: ENUM (resident, health_record, vaccination, system)
- entity_id: TEXT
- title: TEXT
- description: TEXT
- status: ENUM (open, investigating, resolved, dismissed)
- suggested_action: TEXT
- metadata: JSONB
```

## Anomaly Detection Algorithms

### 1. Duplicate Detection
- Exact match on name + date of birth
- Fuzzy string matching (Levenshtein distance) for similar names
- Confidence scoring (85%+ similarity flagged)

### 2. Vaccination Conflict Detection
- Same dose number on different dates
- Impossible sequences (dose 2 before dose 1)
- Critical severity for vaccination conflicts

### 3. Abnormal Health Reading Detection
- Temperature: 95-104°F normal range
- Heart Rate: 45-150 BPM normal range
- Blood Pressure: 80-180/50-110 mmHg normal range
- Sudden weight changes (>10%)

### 4. Missing Data Detection
- Missing contact information (email, phone, address)
- No health records in last 30 days
- Missing required vaccinations (Influenza, COVID-19, Tetanus)

### 5. Pattern Detection
- Unusual recording activity (statistical outliers)
- After-hours data entry patterns

## Usage

### Running a Scan
1. Click "Run Full Scan" on the dashboard
2. The system will analyze all data sources
3. New anomalies will appear in real-time
4. Review and take action on detected issues

### Managing Anomalies
- **View Details**: Click on any anomaly card
- **Resolve**: Mark as resolved with optional notes
- **Dismiss**: Remove false positives with a reason
- **Filter**: By severity, type, or status

### Data Quality Score
The score is calculated as:
```
quality_score = (resolved_anomalies / total_anomalies) * 100
```

## API Reference

### AnomalyDetectionEngine

```typescript
// Perform full system scan
const result = await anomalyEngine.performFullScan();

// Get current metrics
const metrics = await anomalyEngine.getDataQualityMetrics();

// Resolve an anomaly
await anomalyEngine.resolveAnomaly(anomalyId, 'Fixed the issue');

// Dismiss an anomaly
await anomalyEngine.dismissAnomaly(anomalyId, 'False positive');

// Subscribe to new anomalies
const unsubscribe = anomalyEngine.onAnomalyDetected((anomaly) => {
  console.log('New anomaly detected:', anomaly);
});
```

## Deployment

### Build for Production

```bash
npm run build
```

### Deploy to Vercel

```bash
npm i -g vercel
vercel --prod
```

### Deploy to Netlify

```bash
npm i -g netlify-cli
netlify deploy --prod --dir=dist
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For questions or support, please open an issue on GitHub.

---

Built with ❤️ for better data integrity in healthcare.
