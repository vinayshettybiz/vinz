import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { videoTaskAPI, userAPI } from '../lib/api';
import { Card, CardContent } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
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
import { Video, Clock, CheckCircle2 } from 'lucide-react';
import { formatDate, statusLabels, daysRemaining, getSLAStatus, cn } from '../lib/utils';
import { toast } from 'sonner';

const videoStatuses = ['not_started', 'rough_cut', 'music_lock', 'color_grade', 'final_export', 'completed'];

export default function VideoEditingPage() {
  const { isManager, isVideoEditor } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [editors, setEditors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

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
      toast.error('Failed to update task');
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

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const overdueTasks = tasks.filter(t => getSLAStatus(t.delivery_deadline) === 'red' && t.status !== 'completed').length;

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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
          <SelectTrigger className="w-48" data-testid="video-filter-select">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Tasks</SelectItem>
            <SelectItem value="not_started">Not Started</SelectItem>
            <SelectItem value="rough_cut">Rough Cut</SelectItem>
            <SelectItem value="music_lock">Music Lock</SelectItem>
            <SelectItem value="color_grade">Color Grade</SelectItem>
            <SelectItem value="final_export">Final Export</SelectItem>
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
                    <TableHead>Client</TableHead>
                    <TableHead>Wedding Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Editor</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>SLA</TableHead>
                    {(isManager() || isVideoEditor()) && <TableHead>Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTasks.map((task) => (
                    <TableRow key={task.id} className="table-row-hover" data-testid={`video-task-${task.id}`}>
                      <TableCell className="font-medium">{task.client_name}</TableCell>
                      <TableCell>{formatDate(task.wedding_date)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize">
                          {task.video_type.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {isManager() ? (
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
                            <SelectTrigger className="w-32 h-8" data-testid={`assign-video-editor-${task.id}`}>
                              <SelectValue placeholder="Assign" />
                            </SelectTrigger>
                            <SelectContent>
                              {editors.map((editor) => (
                                <SelectItem key={editor.id} value={editor.id}>{editor.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          task.assigned_editor_name || '-'
                        )}
                      </TableCell>
                      <TableCell>{formatDate(task.delivery_deadline)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {statusLabels[task.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>{getSLABadge(task.delivery_deadline, task.status)}</TableCell>
                      {(isManager() || isVideoEditor()) && (
                        <TableCell>
                          <Select
                            value={task.status}
                            onValueChange={(value) => handleUpdateTask(task.id, { status: value })}
                          >
                            <SelectTrigger className="w-32 h-8" data-testid={`update-video-status-${task.id}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {videoStatuses.map((status) => (
                                <SelectItem key={status} value={status}>{statusLabels[status]}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      )}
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
