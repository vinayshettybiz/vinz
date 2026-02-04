import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dashboardAPI, photoTaskAPI, videoTaskAPI } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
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
} from 'lucide-react';
import { formatDate, statusLabels, daysRemaining, getSLAStatus, photoTaskTypes, cn } from '../lib/utils';
import { toast } from 'sonner';

export default function DashboardPage() {
  const { user, isManager, isPhotoEditor, isVideoEditor } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [overview, setOverview] = useState([]);
  const [editorTasks, setEditorTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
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
    const isComplete = status === 'completed';
    return (
      <Badge variant={isComplete ? 'default' : 'secondary'} className="text-xs">
        {label}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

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
            <CardTitle className="text-lg">Post-Production Overview</CardTitle>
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
        </CardHeader>
        <CardContent className="p-0">
          {overview.length === 0 ? (
            <div className="empty-state">
              <Users className="empty-state-icon" />
              <p className="empty-state-title">No clients yet</p>
              <p className="empty-state-description">
                Add your first client to start tracking post-production
              </p>
              {isManager() && (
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
                    <TableHead>Wedding Date</TableHead>
                    <TableHead>Pending</TableHead>
                    <TableHead>Photo</TableHead>
                    <TableHead>Video</TableHead>
                    <TableHead>Album</TableHead>
                    <TableHead>HDD</TableHead>
                    <TableHead>SLA</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.map((item) => (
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
                              <Badge key={d} variant="outline" className="text-xs">
                                {d}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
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
