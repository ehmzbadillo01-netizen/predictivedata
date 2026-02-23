import { useEffect, useState, useCallback } from 'react';
import { 
  Shield, 
  AlertTriangle, 
  CheckCircle, 
  Activity, 
  Users, 
  Database,
  RefreshCw,
  Search,
  Filter,
  ChevronDown,
  X,
  AlertCircle,
  Zap,
  TrendingUp,
  FileText,
  Brain
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { anomalyEngine } from '@/lib/anomalyDetector';
import { supabase, type Anomaly } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import './App.css';

// Types
interface DashboardStats {
  totalResidents: number;
  totalRecords: number;
  openAnomalies: number;
  resolvedAnomalies: number;
  qualityScore: number;
}

interface ScanStatus {
  isScanning: boolean;
  progress: number;
  message: string;
}

// Severity colors and icons
const severityConfig = {
  critical: { color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/30', icon: AlertCircle },
  high: { color: 'text-orange-500', bg: 'bg-orange-500/10', border: 'border-orange-500/30', icon: AlertTriangle },
  medium: { color: 'text-yellow-500', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', icon: AlertTriangle },
  low: { color: 'text-blue-500', bg: 'bg-blue-500/10', border: 'border-blue-500/30', icon: Info },
};

const anomalyTypeConfig = {
  duplicate: { label: 'Duplicate', icon: Users },
  conflict: { label: 'Conflict', icon: AlertTriangle },
  missing: { label: 'Missing Data', icon: FileText },
  abnormal: { label: 'Abnormal', icon: Activity },
  pattern: { label: 'Pattern', icon: TrendingUp },
};

// Info icon component
function Info({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

// Navigation Component
function Navigation() {
  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-slate-900/80 backdrop-blur-xl border-b border-slate-700/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-semibold text-white">DataGuard AI</span>
          </div>
          <div className="flex items-center gap-6">
            <span className="text-sm text-slate-400">Predictive Data Integrity</span>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs text-emerald-400">System Active</span>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}

// Stats Card Component
function StatCard({ 
  title, 
  value, 
  icon: Icon, 
  trend, 
  trendUp,
  color = 'blue'
}: { 
  title: string; 
  value: string | number; 
  icon: React.ElementType;
  trend?: string;
  trendUp?: boolean;
  color?: 'blue' | 'green' | 'amber' | 'red';
}) {
  const colorClasses = {
    blue: 'from-cyan-500/20 to-blue-500/20 text-cyan-400',
    green: 'from-emerald-500/20 to-green-500/20 text-emerald-400',
    amber: 'from-amber-500/20 to-yellow-500/20 text-amber-400',
    red: 'from-red-500/20 to-rose-500/20 text-red-400',
  };

  return (
    <Card className="bg-slate-800/50 border-slate-700/50 backdrop-blur-sm overflow-hidden">
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-slate-400 mb-1">{title}</p>
            <p className="text-3xl font-bold text-white">{value}</p>
            {trend && (
              <div className={cn("flex items-center gap-1 mt-2 text-sm", trendUp ? 'text-emerald-400' : 'text-red-400')}>
                {trendUp ? <TrendingUp className="w-4 h-4" /> : <TrendingUp className="w-4 h-4 rotate-180" />}
                <span>{trend}</span>
              </div>
            )}
          </div>
          <div className={cn("w-12 h-12 rounded-xl bg-gradient-to-br flex items-center justify-center", colorClasses[color])}>
            <Icon className="w-6 h-6" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Anomaly Card Component
function AnomalyCard({ 
  anomaly, 
  onResolve, 
  onDismiss,
  onClick 
}: { 
  anomaly: Anomaly; 
  onResolve: (id: string) => void;
  onDismiss: (id: string) => void;
  onClick: (anomaly: Anomaly) => void;
}) {
  const config = severityConfig[anomaly.severity];
  const typeConfig = anomalyTypeConfig[anomaly.type];
  const SeverityIcon = config.icon;
  const TypeIcon = typeConfig.icon;

  return (
    <Card 
      className={cn(
        "bg-slate-800/50 border-slate-700/50 backdrop-blur-sm cursor-pointer transition-all duration-300 hover:scale-[1.02] hover:shadow-lg",
        "hover:border-cyan-500/30 group"
      )}
      onClick={() => onClick(anomaly)}
    >
      <CardContent className="p-4">
        <div className="flex items-start gap-4">
          <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", config.bg, config.color)}>
            <SeverityIcon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="outline" className={cn("text-xs", config.color, config.border)}>
                {anomaly.severity.toUpperCase()}
              </Badge>
              <Badge variant="outline" className="text-xs text-slate-400 border-slate-600">
                <TypeIcon className="w-3 h-3 mr-1" />
                {typeConfig.label}
              </Badge>
            </div>
            <h4 className="text-sm font-medium text-white truncate group-hover:text-cyan-400 transition-colors">
              {anomaly.title}
            </h4>
            <p className="text-xs text-slate-400 mt-1 line-clamp-2">{anomaly.description}</p>
            <div className="flex items-center justify-between mt-3">
              <span className="text-xs text-slate-500">
                {new Date(anomaly.detected_at).toLocaleDateString()}
              </span>
              <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="h-7 text-xs text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                  onClick={() => onResolve(anomaly.id)}
                >
                  <CheckCircle className="w-3 h-3 mr-1" />
                  Resolve
                </Button>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="h-7 text-xs text-slate-400 hover:text-slate-300"
                  onClick={() => onDismiss(anomaly.id)}
                >
                  <X className="w-3 h-3 mr-1" />
                  Dismiss
                </Button>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Data Quality Gauge Component
function DataQualityGauge({ score }: { score: number }) {
  const getColor = () => {
    if (score >= 90) return 'text-emerald-400';
    if (score >= 70) return 'text-yellow-400';
    if (score >= 50) return 'text-orange-400';
    return 'text-red-400';
  };

  const getLabel = () => {
    if (score >= 90) return 'Excellent';
    if (score >= 70) return 'Good';
    if (score >= 50) return 'Fair';
    return 'Poor';
  };

  return (
    <Card className="bg-slate-800/50 border-slate-700/50 backdrop-blur-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-cyan-400" />
          Data Quality Score
        </CardTitle>
      </CardHeader>
      <CardContent className="p-6">
        <div className="flex flex-col items-center">
          <div className="relative w-40 h-40">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="80"
                cy="80"
                r="70"
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                className="text-slate-700"
              />
              <circle
                cx="80"
                cy="80"
                r="70"
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 70}`}
                strokeDashoffset={`${2 * Math.PI * 70 * (1 - score / 100)}`}
                className={cn("transition-all duration-1000", getColor())}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={cn("text-4xl font-bold", getColor())}>{score}%</span>
              <span className="text-sm text-slate-400">{getLabel()}</span>
            </div>
          </div>
          <div className="mt-4 text-center">
            <p className="text-sm text-slate-400">
              Based on {score >= 90 ? 'excellent' : score >= 70 ? 'good' : 'concerning'} data integrity metrics
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Scan Progress Component
function ScanProgress({ status }: { status: ScanStatus }) {
  if (!status.isScanning) return null;

  return (
    <Card className="bg-slate-800/80 border-cyan-500/30 backdrop-blur-sm fixed bottom-6 right-6 w-80 z-50">
      <CardContent className="p-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/20 flex items-center justify-center">
            <RefreshCw className="w-4 h-4 text-cyan-400 animate-spin" />
          </div>
          <div>
            <p className="text-sm font-medium text-white">Scanning Data...</p>
            <p className="text-xs text-slate-400">{status.message}</p>
          </div>
        </div>
        <Progress value={status.progress} className="h-2 bg-slate-700" />
      </CardContent>
    </Card>
  );
}

// Anomaly Detail Dialog
function AnomalyDetailDialog({ 
  anomaly, 
  open, 
  onClose, 
  onResolve, 
  onDismiss 
}: { 
  anomaly: Anomaly | null; 
  open: boolean; 
  onClose: () => void;
  onResolve: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  if (!anomaly) return null;

  const config = severityConfig[anomaly.severity];
  const typeConfig = anomalyTypeConfig[anomaly.type];
  const SeverityIcon = config.icon;
  const TypeIcon = typeConfig.icon;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-slate-900 border-slate-700 max-w-2xl max-h-[90vh] overflow-hidden">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", config.bg, config.color)}>
              <SeverityIcon className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-xl text-white">{anomaly.title}</DialogTitle>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="outline" className={cn("text-xs", config.color, config.border)}>
                  {anomaly.severity.toUpperCase()}
                </Badge>
                <Badge variant="outline" className="text-xs text-slate-400 border-slate-600">
                  <TypeIcon className="w-3 h-3 mr-1" />
                  {typeConfig.label}
                </Badge>
              </div>
            </div>
          </div>
        </DialogHeader>
        
        <ScrollArea className="max-h-[60vh]">
          <div className="space-y-6 pr-4">
            <div>
              <h4 className="text-sm font-medium text-slate-300 mb-2">Description</h4>
              <p className="text-sm text-slate-400">{anomaly.description}</p>
            </div>

            {anomaly.suggested_action && (
              <div className="bg-cyan-500/10 border border-cyan-500/20 rounded-lg p-4">
                <h4 className="text-sm font-medium text-cyan-400 mb-2 flex items-center gap-2">
                  <Zap className="w-4 h-4" />
                  Suggested Action
                </h4>
                <p className="text-sm text-slate-300">{anomaly.suggested_action}</p>
              </div>
            )}

            {anomaly.metadata && (
              <div>
                <h4 className="text-sm font-medium text-slate-300 mb-2">Additional Details</h4>
                <div className="bg-slate-800/50 rounded-lg p-4">
                  <pre className="text-xs text-slate-400 overflow-auto">
                    {JSON.stringify(anomaly.metadata, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Detected: {new Date(anomaly.detected_at).toLocaleString()}</span>
              <span>Entity: {anomaly.entity_type}</span>
            </div>
          </div>
        </ScrollArea>

        <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-slate-700">
          <Button 
            variant="outline" 
            className="border-slate-600 text-slate-300 hover:bg-slate-800"
            onClick={onClose}
          >
            Close
          </Button>
          <Button 
            variant="outline" 
            className="border-slate-600 text-slate-300 hover:bg-slate-800"
            onClick={() => {
              onDismiss(anomaly.id);
              onClose();
            }}
          >
            <X className="w-4 h-4 mr-2" />
            Dismiss
          </Button>
          <Button 
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
            onClick={() => {
              onResolve(anomaly.id);
              onClose();
            }}
          >
            <CheckCircle className="w-4 h-4 mr-2" />
            Resolve
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Main Dashboard Component
function Dashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    totalResidents: 0,
    totalRecords: 0,
    openAnomalies: 0,
    resolvedAnomalies: 0,
    qualityScore: 0,
  });
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [scanStatus, setScanStatus] = useState<ScanStatus>({
    isScanning: false,
    progress: 0,
    message: '',
  });
  const [selectedAnomaly, setSelectedAnomaly] = useState<Anomaly | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [filterSeverity, setFilterSeverity] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');

  // Load initial data
  const loadData = useCallback(async () => {
    try {
      // Load stats
      const metrics = await anomalyEngine.getDataQualityMetrics();
      setStats(metrics);

      // Load anomalies
      const { data: anomaliesData } = await supabase
        .from('anomalies')
        .select('*')
        .order('detected_at', { ascending: false });

      if (anomaliesData) {
        setAnomalies(anomaliesData as Anomaly[]);
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }
  }, []);

  useEffect(() => {
    loadData();

    // Subscribe to real-time anomaly updates
    const subscription = supabase
      .channel('anomalies')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'anomalies' }, () => {
        loadData();
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [loadData]);

  // Run scan
  const runScan = async () => {
    setScanStatus({ isScanning: true, progress: 0, message: 'Initializing scan...' });

    try {
      setScanStatus(prev => ({ ...prev, progress: 20, message: 'Checking for duplicates...' }));
      await new Promise(resolve => setTimeout(resolve, 500));

      setScanStatus(prev => ({ ...prev, progress: 40, message: 'Analyzing vaccination records...' }));
      await new Promise(resolve => setTimeout(resolve, 500));

      setScanStatus(prev => ({ ...prev, progress: 60, message: 'Checking health readings...' }));
      await new Promise(resolve => setTimeout(resolve, 500));

      setScanStatus(prev => ({ ...prev, progress: 80, message: 'Detecting pattern anomalies...' }));
      
      const result = await anomalyEngine.performFullScan();
      
      setScanStatus(prev => ({ ...prev, progress: 100, message: `Scan complete! Found ${result.anomalies.length} issues.` }));
      
      await loadData();

      setTimeout(() => {
        setScanStatus({ isScanning: false, progress: 0, message: '' });
      }, 2000);
    } catch (error) {
      console.error('Scan error:', error);
      setScanStatus({ isScanning: false, progress: 0, message: '' });
    }
  };

  // Resolve anomaly
  const handleResolve = async (id: string) => {
    await anomalyEngine.resolveAnomaly(id);
    await loadData();
  };

  // Dismiss anomaly
  const handleDismiss = async (id: string) => {
    await anomalyEngine.dismissAnomaly(id);
    await loadData();
  };

  // Filter anomalies
  const filteredAnomalies = anomalies.filter(a => {
    if (filterSeverity !== 'all' && a.severity !== filterSeverity) return false;
    if (filterType !== 'all' && a.type !== filterType) return false;
    return a.status === 'open';
  });

  // Get severity counts
  const severityCounts = anomalies.reduce((acc, a) => {
    if (a.status === 'open') {
      acc[a.severity] = (acc[a.severity] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="min-h-screen bg-slate-950">
      <Navigation />
      
      <main className="pt-20 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <h1 className="text-3xl font-bold text-white">Data Integrity Dashboard</h1>
              <p className="text-slate-400 mt-1">AI-powered predictive data quality monitoring</p>
            </div>
            <Button 
              onClick={runScan}
              disabled={scanStatus.isScanning}
              className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white"
            >
              <RefreshCw className={cn("w-4 h-4 mr-2", scanStatus.isScanning && "animate-spin")} />
              {scanStatus.isScanning ? 'Scanning...' : 'Run Full Scan'}
            </Button>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard
              title="Total Residents"
              value={stats.totalResidents}
              icon={Users}
              color="blue"
            />
            <StatCard
              title="Health Records"
              value={stats.totalRecords}
              icon={Database}
              color="green"
            />
            <StatCard
              title="Open Issues"
              value={stats.openAnomalies}
              icon={AlertTriangle}
              trend={stats.openAnomalies > 0 ? `${stats.openAnomalies} need attention` : 'All clear'}
              trendUp={stats.openAnomalies === 0}
              color={stats.openAnomalies > 5 ? 'red' : stats.openAnomalies > 0 ? 'amber' : 'green'}
            />
            <StatCard
              title="Resolved Issues"
              value={stats.resolvedAnomalies}
              icon={CheckCircle}
              color="green"
            />
          </div>

          {/* Main Content */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column - Quality Score & Severity Breakdown */}
            <div className="space-y-6">
              <DataQualityGauge score={stats.qualityScore} />
              
              <Card className="bg-slate-800/50 border-slate-700/50 backdrop-blur-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-400" />
                    Issues by Severity
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="space-y-4">
                    {(['critical', 'high', 'medium', 'low'] as const).map((severity) => (
                      <div key={severity} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={cn("w-3 h-3 rounded-full", {
                            'bg-red-500': severity === 'critical',
                            'bg-orange-500': severity === 'high',
                            'bg-yellow-500': severity === 'medium',
                            'bg-blue-500': severity === 'low',
                          })} />
                          <span className="text-sm text-slate-300 capitalize">{severity}</span>
                        </div>
                        <span className="text-sm font-medium text-white">
                          {severityCounts[severity] || 0}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-slate-800/50 border-slate-700/50 backdrop-blur-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <Brain className="w-5 h-5 text-purple-400" />
                    AI Detection Status
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-400">Duplicate Detection</span>
                      <Badge className="bg-emerald-500/20 text-emerald-400">Active</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-400">Conflict Analysis</span>
                      <Badge className="bg-emerald-500/20 text-emerald-400">Active</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-400">Abnormal Reading Detection</span>
                      <Badge className="bg-emerald-500/20 text-emerald-400">Active</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-400">Pattern Recognition</span>
                      <Badge className="bg-emerald-500/20 text-emerald-400">Active</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column - Anomalies List */}
            <div className="lg:col-span-2">
              <Card className="bg-slate-800/50 border-slate-700/50 backdrop-blur-sm h-full">
                <CardHeader className="pb-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <CardTitle className="text-lg text-white flex items-center gap-2">
                      <Search className="w-5 h-5 text-cyan-400" />
                      Detected Anomalies
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="border-slate-600 text-slate-300">
                            <Filter className="w-4 h-4 mr-2" />
                            Severity
                            <ChevronDown className="w-4 h-4 ml-2" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="bg-slate-800 border-slate-700">
                          <DropdownMenuItem onClick={() => setFilterSeverity('all')} className="text-slate-300">
                            All Severities
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterSeverity('critical')} className="text-red-400">
                            Critical
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterSeverity('high')} className="text-orange-400">
                            High
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterSeverity('medium')} className="text-yellow-400">
                            Medium
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterSeverity('low')} className="text-blue-400">
                            Low
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="border-slate-600 text-slate-300">
                            <Filter className="w-4 h-4 mr-2" />
                            Type
                            <ChevronDown className="w-4 h-4 ml-2" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="bg-slate-800 border-slate-700">
                          <DropdownMenuItem onClick={() => setFilterType('all')} className="text-slate-300">
                            All Types
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterType('duplicate')} className="text-slate-300">
                            Duplicates
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterType('conflict')} className="text-slate-300">
                            Conflicts
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterType('missing')} className="text-slate-300">
                            Missing Data
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setFilterType('abnormal')} className="text-slate-300">
                            Abnormal Readings
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="outline" className="text-xs text-slate-400 border-slate-600">
                      {filteredAnomalies.length} issues found
                    </Badge>
                    {filterSeverity !== 'all' && (
                      <Badge variant="outline" className="text-xs border-slate-600">
                        {filterSeverity}
                        <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => setFilterSeverity('all')} />
                      </Badge>
                    )}
                    {filterType !== 'all' && (
                      <Badge variant="outline" className="text-xs border-slate-600">
                        {filterType}
                        <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => setFilterType('all')} />
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <ScrollArea className="h-[600px]">
                    <div className="p-4 space-y-3">
                      {filteredAnomalies.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                          <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
                            <CheckCircle className="w-8 h-8 text-emerald-400" />
                          </div>
                          <h3 className="text-lg font-medium text-white mb-2">All Clear!</h3>
                          <p className="text-sm text-slate-400 max-w-sm">
                            No anomalies detected with the current filters. Your data looks healthy!
                          </p>
                        </div>
                      ) : (
                        filteredAnomalies.map((anomaly) => (
                          <AnomalyCard
                            key={anomaly.id}
                            anomaly={anomaly}
                            onResolve={handleResolve}
                            onDismiss={handleDismiss}
                            onClick={(a) => {
                              setSelectedAnomaly(a);
                              setDetailOpen(true);
                            }}
                          />
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>

      <ScanProgress status={scanStatus} />
      
      <AnomalyDetailDialog
        anomaly={selectedAnomaly}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onResolve={handleResolve}
        onDismiss={handleDismiss}
      />
    </div>
  );
}

export default Dashboard;
