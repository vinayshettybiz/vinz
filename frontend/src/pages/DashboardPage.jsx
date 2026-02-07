import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dashboardAPI, photoTaskAPI, videoTaskAPI } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Users,
  Camera,
  Video,
  BookOpen,
  HardDrive,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  CalendarCheck,
  Filter,
} from 'lucide-react';
import { formatDate, statusLabels, daysRemaining, getSLAStatus, photoTaskTypes, cn } from '../lib/utils';
import { toast } from 'sonner';

// Month options for filter
const monthOptions = [
  { value: 'all', label: 'All Months' },
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

// Year options (current year and next 2 years)
const currentYear = new Date().getFullYear();
const yearOptions = [
  { value: 'all', label: 'All Years' },
  { value: String(currentYear - 1), label: String(currentYear - 1) },
  { value: String(currentYear), label: String(currentYear) },
  { value: String(currentYear + 1), label: String(currentYear + 1) },
  { value: String(currentYear + 2), label: String(currentYear + 2) },
];

export default function DashboardPage() {
  const { user, isManager, isPhotoEditor, isVideoEditor, isAlbumDesigner } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [overview, setOverview] = useState([]);
  const [editorTasks, setEditorTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Month/Year filter state
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedYear, setSelectedYear] = useState('all');

  // Redirect album designers to their albums page
  useEffect(() => {
    if (isAlbumDesigner()) {
      navigate('/albums', { replace: true });
    }
  }, [isAlbumDesigner, navigate]);

  useEffect(() => {
    // Don't fetch dashboard data for album designers
    if (!isAlbumDesigner()) {
      fetchDashboardData();
    }
  }, []);

  const fetchDashboardData = async () => {
    try {
      // For editors, fetch their specific tasks
      if (isPhotoEditor()) {
        const tasksRes = await photoTaskAPI.getAll();
        setEditorTasks(tasksRes.data);
      } else if (isVideoEditor()) {
        const tasksRes = await videoTaskAPI.getAll();
        setEditorTasks(tasksRes.data);
      } else {
        // For managers, fetch full dashboard data
        const [statsRes, overviewRes] = await Promise.all([
          dashboardAPI.getStats(),
          dashboardAPI.getOverview(),
        ]);
        setStats(statsRes.data);
        setOverview(overviewRes.data);
      }
    } catch (error) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const getSLABadge = (sla) => {
    const config = {
      green: { label: 'On Track', className: 'sla-green' },
      yellow: { label: 'Warning', className: 'sla-yellow' },
      red: { label: 'Overdue', className: 'sla-red' },
    };
    const { label, className } = config[sla] || config.green;
    return <span className={cn('sla-badge', className)}>{label}</span>;
  };

  const getStatusBadge = (status) => {
    if (!status || status === 'N/A') {
      return <span className="text-muted-foreground text-sm">-</span>;
    }
    const label = statusLabels[status] || status;
    const isComplete = status === 'completed' || status === 'final_submission';
    return (
      <Badge variant={isComplete ? 'default' : 'secondary'} className="text-xs">
        {label}
      </Badge>
    );
  };

  // Get task type label for photo tasks
  const getTaskTypeLabel = (taskName) => {
    const type = photoTaskTypes.find(t => t.value === taskName);
    return type ? type.label : taskName || '-';
  };

  // Filter projects by event/wedding date month and year
  const filterProjectsByDate = (projects) => {
    if (selectedMonth === 'all' && selectedYear === 'all') {
      return projects;
    }
    
    return projects.filter(project => {
      const weddingDate = project.wedding_date;
      if (!weddingDate) return false;
      
      const date = new Date(weddingDate);
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const year = String(date.getFullYear());
      
      const monthMatch = selectedMonth === 'all' || month === selectedMonth;
      const yearMatch = selectedYear === 'all' || year === selectedYear;
      
      return monthMatch && yearMatch;
    });
  };

  // Get filtered overview
  const filteredOverview = filterProjectsByDate(overview);

  // Calculate editor-specific stats
  const getEditorStats = () => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    
    const totalTasks = editorTasks.length;
    const pendingTasks = editorTasks.filter(t => t.status !== 'completed' && t.status !== 'final_submission').length;
    const completedTasks = editorTasks.filter(t => t.status === 'completed' || t.status === 'final_submission').length;
    const overdueTasks = editorTasks.filter(t => {
      if (t.status === 'completed' || t.status === 'final_submission') return false;
      return getSLAStatus(t.delivery_deadline) === 'red';
    }).length;
    const completedThisMonth = editorTasks.filter(t => {
      if (t.status !== 'completed' && t.status !== 'final_submission') return false;
      if (!t.completed_date) return false;
      const completedDate = new Date(t.completed_date);
      return completedDate >= startOfMonth;
    }).length;
    
    return { totalTasks, pendingTasks, completedTasks, overdueTasks, completedThisMonth };
  };

  // Get SLA badge for editor tasks
  const getEditorSLABadge = (deadline, status) => {
    if (status === 'completed' || status === 'final_submission') return null;
    const sla = getSLAStatus(deadline);
    const days = daysRemaining(deadline);
    if (days === null) return null;
    const config = {
      green: { className: 'sla-green', icon: CheckCircle2 },
      yellow: { className: 'sla-yellow', icon: Clock },
      red: { className: 'sla-red', icon: Clock },
    };
    const { className, icon: Icon } = config[sla];
    return (
      <span className={cn('sla-badge', className)}>
        <Icon className="w-3 h-3" />
        {days >= 0 ? `${days}d left` : `${Math.abs(days)}d overdue`}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Photo Editor Dashboard
  if (isPhotoEditor()) {
    const editorStats = getEditorStats();
    return (
      <div className="space-y-8 animate-fade-in" data-testid="dashboard-page">
        <div className="page-header">
          <h1 className="page-title">My Dashboard</h1>
          <p className="page-description">
            Welcome back, {user?.name}. Here's your photo editing overview.
          </p>
        </div>

        {/* Editor Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">My Tasks</p>
                  <p className="stat-value mt-1">{editorStats.pendingTasks}</p>
                  <p className="text-xs text-muted-foreground mt-1">pending</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
                  <Camera className="w-6 h-6 text-blue-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Completed</p>
                  <p className="stat-value mt-1">{editorStats.completedTasks}</p>
                  <p className="text-xs text-muted-foreground mt-1">total</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">This Month</p>
                  <p className="stat-value mt-1">{editorStats.completedThisMonth}</p>
                  <p className="text-xs text-muted-foreground mt-1">completed</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
                  <CalendarCheck className="w-6 h-6 text-purple-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Overdue</p>
                  <p className="stat-value mt-1">{editorStats.overdueTasks}</p>
                  <p className="text-xs mt-1">
                    {editorStats.overdueTasks > 0 ? (
                      <span className="text-rose-400">needs attention</span>
                    ) : (
                      <span className="text-emerald-400">all on track</span>
                    )}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center">
                  <Clock className="w-6 h-6 text-rose-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Overdue Alert */}
        {editorStats.overdueTasks > 0 && (
          <Card className="border-rose-500/20 bg-rose-500/5">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
                <div>
                  <p className="text-sm font-medium text-rose-400">Attention Required</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    You have {editorStats.overdueTasks} overdue task(s). Please prioritize these.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* My Tasks Table */}
        <Card>
          <CardHeader className="border-b border-border/50">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">My Assigned Tasks</CardTitle>
              <Button variant="outline" size="sm" onClick={() => navigate('/photo-editing')}>
                View All <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {editorTasks.length === 0 ? (
              <div className="empty-state py-16">
                <Camera className="empty-state-icon" />
                <p className="empty-state-title">No tasks assigned</p>
                <p className="empty-state-description">You don't have any tasks assigned yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Client</TableHead>
                      <TableHead>Set Type</TableHead>
                      <TableHead>Photos</TableHead>
                      <TableHead>Deadline</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>SLA</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {editorTasks.slice(0, 10).map((task) => (
                      <TableRow key={task.id} className="table-row-hover">
                        <TableCell className="font-medium">{task.client_name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-xs">
                            {getTaskTypeLabel(task.task_name)}
                          </Badge>
                        </TableCell>
                        <TableCell>{task.photos_selected}</TableCell>
                        <TableCell>{formatDate(task.delivery_deadline)}</TableCell>
                        <TableCell>{getStatusBadge(task.status)}</TableCell>
                        <TableCell>{getEditorSLABadge(task.delivery_deadline, task.status)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Video Editor Dashboard
  if (isVideoEditor()) {
    const editorStats = getEditorStats();
    return (
      <div className="space-y-8 animate-fade-in" data-testid="dashboard-page">
        <div className="page-header">
          <h1 className="page-title">My Dashboard</h1>
          <p className="page-description">
            Welcome back, {user?.name}. Here's your video editing overview.
          </p>
        </div>

        {/* Editor Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">My Tasks</p>
                  <p className="stat-value mt-1">{editorStats.pendingTasks}</p>
                  <p className="text-xs text-muted-foreground mt-1">pending</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
                  <Video className="w-6 h-6 text-purple-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Completed</p>
                  <p className="stat-value mt-1">{editorStats.completedTasks}</p>
                  <p className="text-xs text-muted-foreground mt-1">total</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">This Month</p>
                  <p className="stat-value mt-1">{editorStats.completedThisMonth}</p>
                  <p className="text-xs text-muted-foreground mt-1">completed</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
                  <CalendarCheck className="w-6 h-6 text-purple-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-hover">
            <CardContent className="p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Overdue</p>
                  <p className="stat-value mt-1">{editorStats.overdueTasks}</p>
                  <p className="text-xs mt-1">
                    {editorStats.overdueTasks > 0 ? (
                      <span className="text-rose-400">needs attention</span>
                    ) : (
                      <span className="text-emerald-400">all on track</span>
                    )}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center">
                  <Clock className="w-6 h-6 text-rose-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* My Tasks Table */}
        <Card>
          <CardHeader className="border-b border-border/50">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">My Assigned Tasks</CardTitle>
              <Button variant="outline" size="sm" onClick={() => navigate('/video-editing')}>
                View All <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {editorTasks.length === 0 ? (
              <div className="empty-state py-16">
                <Video className="empty-state-icon" />
                <p className="empty-state-title">No tasks assigned</p>
                <p className="empty-state-description">You don't have any tasks assigned yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Client</TableHead>
                      <TableHead>Video Type</TableHead>
                      <TableHead>Deadline</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>SLA</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {editorTasks.slice(0, 10).map((task) => (
                      <TableRow key={task.id} className="table-row-hover">
                        <TableCell className="font-medium">{task.client_name}</TableCell>
                        <TableCell className="capitalize">{task.video_type?.replace('_', ' ')}</TableCell>
                        <TableCell>{formatDate(task.delivery_deadline)}</TableCell>
                        <TableCell>{getStatusBadge(task.status)}</TableCell>
                        <TableCell>{getEditorSLABadge(task.delivery_deadline, task.status)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Manager/Admin Dashboard (Original)
  return (
    <div className="space-y-8 animate-fade-in" data-testid="dashboard-page">
      {/* Header */}
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-description">
          Welcome back, {user?.name}. Here's your post-production overview.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="card-hover" data-testid="stat-active-clients">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active Clients</p>
                <p className="stat-value mt-1">{stats?.active_clients || 0}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  of {stats?.total_clients || 0} total
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <Users className="w-6 h-6 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="card-hover" data-testid="stat-photo-pending">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Photo Editing</p>
                <p className="stat-value mt-1">{stats?.photo_pending || 0}</p>
                <p className="text-xs mt-1">
                  {stats?.photo_overdue > 0 ? (
                    <span className="text-rose-400">{stats.photo_overdue} overdue</span>
                  ) : (
                    <span className="text-emerald-400">All on track</span>
                  )}
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
                <Camera className="w-6 h-6 text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="card-hover" data-testid="stat-video-pending">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Video Editing</p>
                <p className="stat-value mt-1">{stats?.video_pending || 0}</p>
                <p className="text-xs mt-1">
                  {stats?.video_overdue > 0 ? (
                    <span className="text-rose-400">{stats.video_overdue} overdue</span>
                  ) : (
                    <span className="text-emerald-400">All on track</span>
                  )}
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
                <Video className="w-6 h-6 text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="card-hover" data-testid="stat-albums-pending">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Albums Pending</p>
                <p className="stat-value mt-1">{stats?.albums_pending || 0}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {stats?.hdd_pending_return || 0} HDD pending return
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-amber-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Alerts */}
      {(stats?.photo_overdue > 0 || stats?.video_overdue > 0 || stats?.upcoming_deletions > 0) && (
        <Card className="border-rose-500/20 bg-rose-500/5">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
              <div className="flex-1">
                <p className="text-sm font-medium text-rose-400">Attention Required</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {stats?.photo_overdue > 0 && `${stats.photo_overdue} photo tasks overdue. `}
                  {stats?.video_overdue > 0 && `${stats.video_overdue} video tasks overdue. `}
                  {stats?.upcoming_deletions > 0 && `${stats.upcoming_deletions} data deletions upcoming.`}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Overview Table */}
      <Card>
        <CardHeader className="border-b border-border/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <CardTitle className="text-lg">Post-Production Overview</CardTitle>
              <Badge variant="secondary" className="text-xs">
                {filteredOverview.length} projects
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              {/* Month Filter */}
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-muted-foreground" />
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="w-32 h-8" data-testid="month-filter">
                    <SelectValue placeholder="Month" />
                  </SelectTrigger>
                  <SelectContent>
                    {monthOptions.map((month) => (
                      <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={selectedYear} onValueChange={setSelectedYear}>
                  <SelectTrigger className="w-28 h-8" data-testid="year-filter">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((year) => (
                      <SelectItem key={year.value} value={year.value}>{year.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {isManager() && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/clients')}
                  data-testid="view-all-clients-btn"
                >
                  View All Clients
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {filteredOverview.length === 0 ? (
            <div className="empty-state py-12">
              <Users className="empty-state-icon" />
              <p className="empty-state-title">
                {selectedMonth !== 'all' || selectedYear !== 'all' 
                  ? 'No projects for selected period' 
                  : 'No clients yet'}
              </p>
              <p className="empty-state-description">
                {selectedMonth !== 'all' || selectedYear !== 'all'
                  ? 'Try selecting a different month or year'
                  : 'Add your first client to start tracking post-production'}
              </p>
              {(selectedMonth !== 'all' || selectedYear !== 'all') && (
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => { setSelectedMonth('all'); setSelectedYear('all'); }}
                >
                  Clear Filters
                </Button>
              )}
              {selectedMonth === 'all' && selectedYear === 'all' && isManager() && (
                <Button
                  className="mt-4"
                  onClick={() => navigate('/clients')}
                  data-testid="add-first-client-btn"
                >
                  Add Client
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Event Date</TableHead>
                    <TableHead>Deliverables Pending</TableHead>
                    <TableHead>Photo Status</TableHead>
                    <TableHead>Video Status</TableHead>
                    <TableHead>Album Status</TableHead>
                    <TableHead>HDD</TableHead>
                    <TableHead>SLA</TableHead>
                    <TableHead>Project Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOverview.map((item) => (
                    <TableRow
                      key={item.client_id}
                      className="cursor-pointer table-row-hover"
                      onClick={() => navigate(`/clients/${item.client_id}`)}
                      data-testid={`client-row-${item.client_id}`}
                    >
                      <TableCell className="font-medium">{item.client_name}</TableCell>
                      <TableCell>{formatDate(item.wedding_date)}</TableCell>
                      <TableCell>
                        {item.deliverables_pending.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {item.deliverables_pending.map((d) => (
                              <Badge key={d} variant="destructive" className="text-xs">
                                {d}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <Badge variant="default" className="bg-emerald-500 text-xs">
                            All Done
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {getStatusBadge(item.photo_status)}
                          {item.photo_status !== 'N/A' && item.photo_status !== 'completed' && (
                            <span
                              className={cn(
                                'w-2 h-2 rounded-full',
                                item.photo_sla === 'green' && 'bg-emerald-400',
                                item.photo_sla === 'yellow' && 'bg-amber-400',
                                item.photo_sla === 'red' && 'bg-rose-400'
                              )}
                            />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {getStatusBadge(item.video_status)}
                          {item.video_status !== 'N/A' && item.video_status !== 'completed' && (
                            <span
                              className={cn(
                                'w-2 h-2 rounded-full',
                                item.video_sla === 'green' && 'bg-emerald-400',
                                item.video_sla === 'yellow' && 'bg-amber-400',
                                item.video_sla === 'red' && 'bg-rose-400'
                              )}
                            />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{getStatusBadge(item.album_status)}</TableCell>
                      <TableCell>
                        {item.hdd_delivered ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Clock className="w-4 h-4 text-muted-foreground" />
                        )}
                      </TableCell>
                      <TableCell>{getSLABadge(item.overall_sla)}</TableCell>
                      <TableCell>
                        {item.project_complete ? (
                          <Badge className="bg-emerald-500 text-white text-xs">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            COMPLETE
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">
                            In Progress
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
