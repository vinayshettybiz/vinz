import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { photoTaskAPI, userAPI } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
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
import { Camera, Clock, CheckCircle2, CalendarCheck, AlertTriangle } from 'lucide-react';
import { formatDate, statusLabels, daysRemaining, getSLAStatus, photoTaskTypes, cn } from '../lib/utils';
import { toast } from 'sonner';

const photoStatuses = ['not_started', 'in_progress', 'review', 'completed'];

export default function PhotoEditingPage() {
  const { user, isManager, isPhotoEditor } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [editors, setEditors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  
  // Remarks dialog state for overdue submissions
  const [showRemarksDialog, setShowRemarksDialog] = useState(false);
  const [pendingTask, setPendingTask] = useState(null);
  const [slaRemarks, setSlaRemarks] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [tasksRes, editorsRes] = await Promise.all([
        photoTaskAPI.getAll(),
        userAPI.getEditors(),
      ]);
      setTasks(tasksRes.data);
      setEditors(editorsRes.data.filter(e => e.role === 'photo_editor'));
    } catch (error) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTask = async (taskId, updates) => {
    try {
      await photoTaskAPI.update(taskId, updates);
      toast.success('Task updated');
      fetchData();
    } catch (error) {
      const msg = error.response?.data?.detail || 'Failed to update task';
      toast.error(msg);
    }
  };

  // Handle status change - check if overdue before completing
  const handleStatusChange = (task, newStatus) => {
    if (newStatus === 'completed') {
      // Check if task is overdue
      const today = new Date().toISOString().split('T')[0];
      const isOverdue = task.delivery_deadline && task.delivery_deadline < today;
      
      if (isOverdue) {
        // Show remarks dialog
        setPendingTask({ ...task, newStatus });
        setSlaRemarks('');
        setShowRemarksDialog(true);
        return;
      }
    }
    // Not overdue or not completing - proceed directly
    handleUpdateTask(task.id, { status: newStatus });
  };

  // Submit with remarks for overdue task
  const handleSubmitWithRemarks = async () => {
    if (!pendingTask || !slaRemarks.trim()) {
      toast.error('Please enter remarks for the delayed submission');
      return;
    }
    
    try {
      await photoTaskAPI.update(pendingTask.id, {
        status: 'completed',
        sla_miss_remarks: slaRemarks
      });
      toast.success('Task completed with remarks');
      setShowRemarksDialog(false);
      setPendingTask(null);
      setSlaRemarks('');
      fetchData();
    } catch (error) {
      const msg = error.response?.data?.detail || 'Failed to update task';
      toast.error(msg);
    }
  };

  const getSLABadge = (deadline, status) => {
    if (status === 'completed') return null;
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

  const filteredTasks = tasks.filter(task => {
    if (filter === 'all') return true;
    if (filter === 'overdue') return getSLAStatus(task.delivery_deadline) === 'red' && task.status !== 'completed';
    return task.status === filter;
  });

  // Stats
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const overdueTasks = tasks.filter(t => getSLAStatus(t.delivery_deadline) === 'red' && t.status !== 'completed').length;
  
  // Completed this month
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const completedThisMonth = tasks.filter(t => {
    if (t.status !== 'completed' || !t.completed_date) return false;
    const completedDate = new Date(t.completed_date);
    return completedDate >= startOfMonth;
  }).length;

  // Get task type label
  const getTaskTypeLabel = (taskName) => {
    const type = photoTaskTypes.find(t => t.value === taskName);
    return type ? type.label : taskName || '-';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in" data-testid="photo-editing-page">
      {/* Header */}
      <div className="page-header">
        <h1 className="page-title">Photo Editing</h1>
        <p className="page-description">
          {isPhotoEditor() ? 'Your assigned photo editing tasks' : 'Manage all photo editing tasks'}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Camera className="w-6 h-6 text-blue-400" />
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
              <p className="text-sm text-muted-foreground">Completed This Month</p>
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
          <SelectTrigger className="w-48" data-testid="photo-filter-select">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Tasks</SelectItem>
            <SelectItem value="not_started">Not Started</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="review">In Review</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Tasks Table */}
      <Card>
        <CardContent className="p-0">
          {filteredTasks.length === 0 ? (
            <div className="empty-state py-16">
              <Camera className="empty-state-icon" />
              <p className="empty-state-title">No tasks found</p>
              <p className="empty-state-description">
                {filter !== 'all' ? 'Try a different filter' : 'No photo editing tasks yet'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Set Type</TableHead>
                    <TableHead>Wedding Date</TableHead>
                    <TableHead>Photos to Edit</TableHead>
                    {isManager() && <TableHead>Assigned To</TableHead>}
                    <TableHead>Deadline</TableHead>
                    <TableHead>Submit Date</TableHead>
                    <TableHead>Current Status</TableHead>
                    <TableHead>SLA</TableHead>
                    <TableHead>Update Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTasks.map((task) => (
                    <TableRow key={task.id} className="table-row-hover" data-testid={`photo-task-${task.id}`}>
                      <TableCell className="font-medium">{task.client_name}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-xs">
                          {getTaskTypeLabel(task.task_name)}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDate(task.wedding_date)}</TableCell>
                      <TableCell>
                        <span className="font-medium">{task.photos_selected}</span>
                        <span className="text-xs text-muted-foreground"> of {task.total_photos_shot} shot</span>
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
                            <SelectTrigger className="w-36 h-8" data-testid={`assign-editor-${task.id}`}>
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
                        <Badge variant="outline" className="text-xs">
                          {statusLabels[task.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>{getSLABadge(task.delivery_deadline, task.status)}</TableCell>
                      <TableCell>
                        <Select
                          value={task.status}
                          onValueChange={(value) => handleStatusChange(task, value)}
                        >
                          <SelectTrigger className="w-32 h-8" data-testid={`update-status-${task.id}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {photoStatuses.map((status) => (
                              <SelectItem key={status} value={status}>{statusLabels[status]}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* SLA Miss Remarks Dialog */}
      <Dialog open={showRemarksDialog} onOpenChange={setShowRemarksDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-400">
              <AlertTriangle className="w-5 h-5" />
              SLA Missed - Remarks Required
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
              <p className="text-sm text-amber-400">
                This project has missed its SLA deadline. Please provide remarks explaining the delay before submitting.
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                <strong>Client:</strong> {pendingTask?.client_name}
              </p>
              <p className="text-sm text-muted-foreground">
                <strong>Deadline:</strong> {formatDate(pendingTask?.delivery_deadline)}
              </p>
            </div>
            <div className="space-y-2">
              <Label>Remarks for Delay *</Label>
              <Textarea
                value={slaRemarks}
                onChange={(e) => setSlaRemarks(e.target.value)}
                placeholder="Please explain the reason for the delay..."
                className="min-h-[100px]"
                data-testid="sla-remarks-input"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRemarksDialog(false)}>Cancel</Button>
            <Button onClick={handleSubmitWithRemarks} data-testid="submit-with-remarks-btn">
              Submit Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
