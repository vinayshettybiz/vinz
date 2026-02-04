import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { videoTaskAPI, userAPI } from '../lib/api';
import { Card, CardContent } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../components/ui/collapsible';
import { Video, Clock, CheckCircle2, CalendarCheck, ChevronDown, ChevronRight, AlertTriangle, PauseCircle, PlayCircle } from 'lucide-react';
import { formatDate, statusLabels, daysRemaining, getSLAStatus, videoStatusOrder, cn } from '../lib/utils';
import { toast } from 'sonner';

// New video statuses matching backend
const videoStatuses = [
  'not_started',
  'in_progress',
  'first_draft_sent',
  'awaiting_client_response',
  'correction_in_progress',
  'client_correction_awaiting',
  'color_grade_in_progress',
  'final_submission'
];

export default function VideoEditingPage() {
  const { isManager, isVideoEditor } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [editors, setEditors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [expandedTasks, setExpandedTasks] = useState({});
  
  // Duration dialog for final submission
  const [showDurationDialog, setShowDurationDialog] = useState(false);
  const [pendingTask, setPendingTask] = useState(null);
  const [finalDuration, setFinalDuration] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [tasksRes, editorsRes] = await Promise.all([
        videoTaskAPI.getAll(),
        userAPI.getEditors(),
      ]);
      setTasks(tasksRes.data);
      setEditors(editorsRes.data.filter(e => e.role === 'video_editor'));
    } catch (error) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTask = async (taskId, updates) => {
    try {
      await videoTaskAPI.update(taskId, updates);
      toast.success('Task updated');
      fetchData();
    } catch (error) {
      const msg = error.response?.data?.detail || 'Failed to update task';
      toast.error(msg);
    }
  };

  // Handle status change - check if final_submission needs duration
  const handleStatusChange = (task, newStatus) => {
    if (newStatus === 'final_submission') {
      // Need duration for final submission
      setPendingTask({ ...task, newStatus });
      setFinalDuration(task.final_duration_minutes || '');
      setShowDurationDialog(true);
      return;
    }
    handleUpdateTask(task.id, { status: newStatus });
  };

  // Submit with duration
  const handleSubmitWithDuration = async () => {
    if (!pendingTask || !finalDuration) {
      toast.error('Please enter the final video duration');
      return;
    }
    
    try {
      await videoTaskAPI.update(pendingTask.id, {
        status: 'final_submission',
        final_duration_minutes: parseInt(finalDuration)
      });
      toast.success('Video task completed');
      setShowDurationDialog(false);
      setPendingTask(null);
      setFinalDuration('');
      fetchData();
    } catch (error) {
      const msg = error.response?.data?.detail || 'Failed to update task';
      toast.error(msg);
    }
  };

  // Toggle expanded state for a task
  const toggleExpanded = (taskId) => {
    setExpandedTasks(prev => ({
      ...prev,
      [taskId]: !prev[taskId]
    }));
  };

  // Get SLA badge with pause/resume logic
  const getVideoSLABadge = (task) => {
    if (task.status === 'final_submission') {
      return <Badge className="bg-emerald-500/15 text-emerald-400">Completed</Badge>;
    }
    
    // SLA Met indicator (after first_draft_sent)
    if (task.sla_met) {
      return (
        <div className="flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
          <Badge className="bg-emerald-500/15 text-emerald-400">SLA Met</Badge>
        </div>
      );
    }
    
    // SLA Paused indicator
    if (task.status === 'awaiting_client_response' || task.status === 'client_correction_awaiting') {
      return (
        <div className="flex items-center gap-1">
          <PauseCircle className="w-3 h-3 text-amber-400" />
          <Badge className="bg-amber-500/15 text-amber-400">SLA Paused</Badge>
        </div>
      );
    }
    
    // Color grade SLA (3 days)
    if (task.status === 'color_grade_in_progress' && task.color_grade_sla_deadline) {
      const days = daysRemaining(task.color_grade_sla_deadline);
      if (days < 0) {
        return <Badge className="bg-red-500/15 text-red-400">Color SLA Overdue</Badge>;
      }
      return <Badge className="bg-blue-500/15 text-blue-400">{days}d Color SLA</Badge>;
    }
    
    // Regular SLA
    if (task.status === 'not_started') {
      return <span className="text-muted-foreground text-xs">-</span>;
    }
    
    const deadline = task.delivery_deadline;
    if (!deadline) return null;
    
    const days = daysRemaining(deadline);
    if (days === null) return null;
    
    const sla = getSLAStatus(deadline);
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

  const filteredTasks = tasks.filter(task => {
    if (filter === 'all') return true;
    if (filter === 'overdue') {
      return getSLAStatus(task.delivery_deadline) === 'red' && 
             task.status !== 'final_submission' && 
             !task.sla_met;
    }
    return task.status === filter;
  });

  // Stats
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'final_submission').length;
  const overdueTasks = tasks.filter(t => {
    return getSLAStatus(t.delivery_deadline) === 'red' && 
           t.status !== 'final_submission' && 
           !t.sla_met;
  }).length;
  
  // Completed this month
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const completedThisMonth = tasks.filter(t => {
    if (t.status !== 'final_submission' || !t.completed_date) return false;
    const completedDate = new Date(t.completed_date);
    return completedDate >= startOfMonth;
  }).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in" data-testid="video-editing-page">
      <div className="page-header">
        <h1 className="page-title">Video Editing</h1>
        <p className="page-description">
          {isVideoEditor() ? 'Your assigned video editing tasks' : 'Manage all video editing tasks'}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <Video className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{totalTasks}</p>
              <p className="text-sm text-muted-foreground">Total Tasks</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{completedTasks}</p>
              <p className="text-sm text-muted-foreground">Completed</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <CalendarCheck className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{completedThisMonth}</p>
              <p className="text-sm text-muted-foreground">This Month</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-rose-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{overdueTasks}</p>
              <p className="text-sm text-muted-foreground">Overdue</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-4">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-56" data-testid="video-filter-select">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Tasks</SelectItem>
            <SelectItem value="not_started">Not Started</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="first_draft_sent">First Draft Sent</SelectItem>
            <SelectItem value="awaiting_client_response">Awaiting Client</SelectItem>
            <SelectItem value="correction_in_progress">Correction In Progress</SelectItem>
            <SelectItem value="color_grade_in_progress">Color Grade</SelectItem>
            <SelectItem value="final_submission">Completed</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Tasks Table */}
      <Card>
        <CardContent className="p-0">
          {filteredTasks.length === 0 ? (
            <div className="empty-state py-16">
              <Video className="empty-state-icon" />
              <p className="empty-state-title">No tasks found</p>
              <p className="empty-state-description">
                {filter !== 'all' ? 'Try a different filter' : 'No video editing tasks yet'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8"></TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Video Type</TableHead>
                    {isManager() && <TableHead>Assigned To</TableHead>}
                    <TableHead>Deadline</TableHead>
                    <TableHead>Submit Date</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Current Status</TableHead>
                    <TableHead>SLA</TableHead>
                    <TableHead>Update Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTasks.map((task) => (
                    <React.Fragment key={task.id}>
                      <TableRow className="table-row-hover" data-testid={`video-task-${task.id}`}>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => toggleExpanded(task.id)}
                          >
                            {expandedTasks[task.id] ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </Button>
                        </TableCell>
                        <TableCell className="font-medium">{task.client_name}</TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge variant="secondary" className="capitalize w-fit">
                              {task.video_type?.replace('_', ' ')}
                            </Badge>
                            {task.expected_duration_minutes && (
                              <span className="text-xs text-muted-foreground">
                                Expected: {Math.floor(task.expected_duration_minutes / 60)}h {task.expected_duration_minutes % 60}m
                              </span>
                            )}
                          </div>
                        </TableCell>
                        {isManager() && (
                          <TableCell>
                            <Select
                              value={task.assigned_editor_id || ''}
                              onValueChange={(value) => {
                                const editor = editors.find(e => e.id === value);
                                handleUpdateTask(task.id, {
                                  assigned_editor_id: value,
                                  assigned_editor_name: editor?.name,
                                });
                              }}
                            >
                              <SelectTrigger className="w-36 h-8" data-testid={`assign-video-editor-${task.id}`}>
                                <SelectValue placeholder="Assign Editor" />
                              </SelectTrigger>
                              <SelectContent>
                                {editors.map((editor) => (
                                  <SelectItem key={editor.id} value={editor.id}>{editor.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                        )}
                        <TableCell>{formatDate(task.delivery_deadline)}</TableCell>
                        <TableCell>
                          {task.completed_date ? (
                            <span className="text-sm">{formatDate(task.completed_date)}</span>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {task.final_duration_minutes ? (
                            <span className="text-sm font-medium">
                              {Math.floor(task.final_duration_minutes / 60)}h {task.final_duration_minutes % 60}m
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {statusLabels[task.status] || task.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{getVideoSLABadge(task)}</TableCell>
                        <TableCell>
                          <Select
                            value={task.status}
                            onValueChange={(value) => handleStatusChange(task, value)}
                            disabled={task.status === 'final_submission'}
                          >
                            <SelectTrigger className="w-40 h-8" data-testid={`update-video-status-${task.id}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {videoStatuses.map((status) => (
                                <SelectItem 
                                  key={status} 
                                  value={status}
                                  disabled={task.correction_blocked && status === 'correction_in_progress'}
                                >
                                  {statusLabels[status] || status}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                      
                      {/* Expanded Row - Task Details */}
                      {expandedTasks[task.id] && (
                        <TableRow className="bg-secondary/20">
                          <TableCell colSpan={isManager() ? 10 : 9} className="p-4">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                              <div>
                                <p className="text-xs text-muted-foreground">Wedding Date</p>
                                <p className="text-sm font-medium">{formatDate(task.wedding_date)}</p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Assigned Date</p>
                                <p className="text-sm font-medium">{formatDate(task.assigned_date) || '-'}</p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">SLA Started</p>
                                <p className="text-sm font-medium">{formatDate(task.sla_start_date) || '-'}</p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">SLA Met Date</p>
                                <p className="text-sm font-medium">
                                  {task.sla_met ? formatDate(task.sla_met_date) : '-'}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Corrections Used</p>
                                <p className="text-sm font-medium">
                                  <span className={task.correction_count >= 2 ? 'text-red-400' : ''}>
                                    {task.correction_count || 0}/2
                                  </span>
                                  {task.correction_blocked && (
                                    <Badge variant="destructive" className="ml-2 text-xs">MAX</Badge>
                                  )}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Paused Days</p>
                                <p className="text-sm font-medium">{task.sla_total_paused_days || 0} days</p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Color Grade Deadline</p>
                                <p className="text-sm font-medium">
                                  {formatDate(task.color_grade_sla_deadline) || '-'}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Final Duration</p>
                                <p className="text-sm font-medium">
                                  {task.final_duration_minutes ? (
                                    `${Math.floor(task.final_duration_minutes / 60)}h ${task.final_duration_minutes % 60}m`
                                  ) : '-'}
                                </p>
                              </div>
                            </div>
                            {task.notes && (
                              <div className="mt-4">
                                <p className="text-xs text-muted-foreground">Notes</p>
                                <p className="text-sm">{task.notes}</p>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Duration Dialog for Final Submission */}
      <Dialog open={showDurationDialog} onOpenChange={setShowDurationDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="w-5 h-5" />
              Complete Video Task
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-secondary/30">
              <p className="text-sm"><strong>Client:</strong> {pendingTask?.client_name}</p>
              <p className="text-sm"><strong>Video Type:</strong> {pendingTask?.video_type?.replace('_', ' ')}</p>
            </div>
            <div className="space-y-2">
              <Label className="text-amber-400">Final Video Duration (minutes) *</Label>
              <Input
                type="number"
                value={finalDuration}
                onChange={(e) => setFinalDuration(e.target.value)}
                placeholder="e.g., 45 for 45 minutes"
                data-testid="final-duration-input"
              />
              {finalDuration && (
                <p className="text-xs text-muted-foreground">
                  Duration: {Math.floor(parseInt(finalDuration) / 60)}h {parseInt(finalDuration) % 60}m
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDurationDialog(false)}>Cancel</Button>
            <Button onClick={handleSubmitWithDuration} data-testid="submit-video-btn">
              Complete Task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
