import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { clientAPI, photoTaskAPI, videoTaskAPI, albumAPI, hddAPI, userAPI } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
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
  ArrowLeft,
  Camera,
  Video,
  BookOpen,
  HardDrive,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MapPin,
  Calendar,
  Users,
  ClipboardList,
  Edit,
  History,
  PlayCircle,
  PauseCircle,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import { formatDate, statusLabels, daysRemaining, getSLAStatus, videoTypes, albumTypes, photoTaskTypes, videoStatusOrder, cn } from '../lib/utils';
import { toast } from 'sonner';
import { Textarea } from '../components/ui/textarea';
import { DatePicker } from '../components/ui/date-picker';

export default function ClientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isManager } = useAuth();
  const [client, setClient] = useState(null);
  const [photoTasks, setPhotoTasks] = useState([]);
  const [videoTasks, setVideoTasks] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [hddRecord, setHddRecord] = useState(null);
  const [editors, setEditors] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Dialog states
  const [showPhotoDialog, setShowPhotoDialog] = useState(false);
  const [showVideoDialog, setShowVideoDialog] = useState(false);
  const [showAlbumDialog, setShowAlbumDialog] = useState(false);
  
  // Get today's date in YYYY-MM-DD format
  const getTodayDate = () => new Date().toISOString().split('T')[0];
  
  const [photoForm, setPhotoForm] = useState({ task_name: '', photos_selected: '', assigned_editor_id: '', assigned_date: getTodayDate() });
  const [videoForm, setVideoForm] = useState({ video_type: 'film', expected_duration_minutes: '', assigned_editor_id: '', assigned_date: getTodayDate(), delivery_deadline: '' });
  const [albumForm, setAlbumForm] = useState({ album_type: 'Premium', album_size: '12x36', pages: 40, assigned_designer_id: '' });
  
  // Edit task states
  const [editingTask, setEditingTask] = useState(null); // { type: 'photo'|'video', task: {...} }
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editForm, setEditForm] = useState({ assigned_date: '', delivery_deadline: '', deadline_change_reason: '' });
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [historyTask, setHistoryTask] = useState(null);
  
  // Video status change states
  const [showVideoStatusDialog, setShowVideoStatusDialog] = useState(false);
  const [videoStatusTask, setVideoStatusTask] = useState(null);
  const [newVideoStatus, setNewVideoStatus] = useState('');
  const [finalDuration, setFinalDuration] = useState('');

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    try {
      const [clientRes, photoRes, videoRes, albumRes, hddRes, editorsRes] = await Promise.all([
        clientAPI.getOne(id),
        photoTaskAPI.getAll(),
        videoTaskAPI.getAll(),
        albumAPI.getAll(),
        hddAPI.getAll(),
        userAPI.getEditors(),
      ]);
      
      setClient(clientRes.data);
      setPhotoTasks(photoRes.data.filter(t => t.client_id === id));
      setVideoTasks(videoRes.data.filter(t => t.client_id === id));
      setAlbums(albumRes.data.filter(a => a.client_id === id));
      setHddRecord(hddRes.data.find(r => r.client_id === id));
      setEditors(editorsRes.data);
    } catch (error) {
      toast.error('Failed to load client data');
      navigate('/clients');
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePhotoTask = async (e) => {
    e.preventDefault();
    try {
      const editor = editors.find(e => e.id === photoForm.assigned_editor_id);
      // Use assigned_date or today as base, then add 25 days for deadline
      const baseDate = photoForm.assigned_date ? new Date(photoForm.assigned_date) : new Date();
      const deadline = new Date(baseDate);
      deadline.setDate(deadline.getDate() + 25);
      const deadlineStr = deadline.toISOString().split('T')[0];
      const assignedDateStr = photoForm.assigned_date || getTodayDate();
      
      await photoTaskAPI.create({
        client_id: id,
        task_name: photoForm.task_name,
        total_photos_shot: parseInt(photoForm.photos_selected),
        photos_selected: parseInt(photoForm.photos_selected),
        assigned_editor_id: photoForm.assigned_editor_id,
        assigned_editor_name: editor?.name,
        assigned_date: assignedDateStr,
        delivery_deadline: deadlineStr,
      });
      toast.success('Photo task created');
      setShowPhotoDialog(false);
      setPhotoForm({ task_name: '', photos_selected: '', assigned_editor_id: '', assigned_date: getTodayDate() });
      fetchData();
    } catch (error) {
      toast.error('Failed to create photo task');
    }
  };

  const handleCreateVideoTask = async (e) => {
    e.preventDefault();
    try {
      const editor = editors.find(e => e.id === videoForm.assigned_editor_id);
      // Use assigned_date or today as base, then add 60 days for deadline if not provided
      const assignedDateStr = videoForm.assigned_date || getTodayDate();
      let deadlineStr = videoForm.delivery_deadline;
      if (!deadlineStr) {
        const baseDate = videoForm.assigned_date ? new Date(videoForm.assigned_date) : new Date();
        const deadline = new Date(baseDate);
        deadline.setDate(deadline.getDate() + 60);
        deadlineStr = deadline.toISOString().split('T')[0];
      }
      
      await videoTaskAPI.create({
        video_type: videoForm.video_type,
        expected_duration_minutes: videoForm.expected_duration_minutes ? parseInt(videoForm.expected_duration_minutes) : null,
        client_id: id,
        assigned_editor_id: videoForm.assigned_editor_id,
        assigned_editor_name: editor?.name,
        assigned_date: assignedDateStr,
        delivery_deadline: deadlineStr,
      });
      toast.success('Video task created');
      setShowVideoDialog(false);
      setVideoForm({ video_type: 'film', expected_duration_minutes: '', assigned_editor_id: '', assigned_date: getTodayDate(), delivery_deadline: '' });
      fetchData();
    } catch (error) {
      toast.error('Failed to create video task');
    }
  };

  const handleCreateAlbum = async (e) => {
    e.preventDefault();
    try {
      const designer = editors.find(e => e.id === albumForm.assigned_designer_id);
      await albumAPI.create({
        ...albumForm,
        client_id: id,
        pages: parseInt(albumForm.pages),
        assigned_designer_name: designer?.name,
      });
      toast.success('Album created');
      setShowAlbumDialog(false);
      setAlbumForm({ album_type: 'Premium', album_size: '12x36', pages: 40, assigned_designer_id: '' });
      fetchData();
    } catch (error) {
      toast.error('Failed to create album');
    }
  };

  const handleUpdateHDD = async (updates) => {
    if (!hddRecord) return;
    try {
      await hddAPI.update(hddRecord.id, updates);
      toast.success('HDD record updated');
      fetchData();
    } catch (error) {
      toast.error('Failed to update HDD record');
    }
  };

  // Open edit dialog for a task
  const openEditDialog = (type, task) => {
    setEditingTask({ type, task });
    setEditForm({
      assigned_date: task.assigned_date || '',
      delivery_deadline: task.delivery_deadline || '',
      deadline_change_reason: ''
    });
    setShowEditDialog(true);
  };

  // Handle task update (with deadline change reason)
  const handleUpdateTask = async (e) => {
    e.preventDefault();
    if (!editingTask) return;

    const { type, task } = editingTask;
    const updates = {};

    // Check if assigned_date changed
    if (editForm.assigned_date !== (task.assigned_date || '')) {
      updates.assigned_date = editForm.assigned_date;
    }

    // Check if deadline changed - require reason
    if (editForm.delivery_deadline !== (task.delivery_deadline || '')) {
      if (!editForm.deadline_change_reason.trim()) {
        toast.error('Please provide a reason for changing the deadline');
        return;
      }
      updates.delivery_deadline = editForm.delivery_deadline;
      updates.deadline_change_reason = editForm.deadline_change_reason;
    }

    if (Object.keys(updates).length === 0) {
      toast.info('No changes to save');
      setShowEditDialog(false);
      return;
    }

    try {
      if (type === 'photo') {
        await photoTaskAPI.update(task.id, updates);
      } else {
        await videoTaskAPI.update(task.id, updates);
      }
      toast.success('Task updated successfully');
      setShowEditDialog(false);
      setEditingTask(null);
      fetchData();
    } catch (error) {
      const msg = error.response?.data?.detail || 'Failed to update task';
      toast.error(msg);
    }
  };

  // Open history dialog
  const openHistoryDialog = (task) => {
    setHistoryTask(task);
    setShowHistoryDialog(true);
  };

  // Open video status change dialog
  const openVideoStatusDialog = (task) => {
    setVideoStatusTask(task);
    setNewVideoStatus(task.status);
    setFinalDuration(task.final_duration_minutes || '');
    setShowVideoStatusDialog(true);
  };

  // Handle video status change
  const handleVideoStatusChange = async () => {
    if (!videoStatusTask || !newVideoStatus) return;
    
    // Check if moving to final_submission and duration is required
    if (newVideoStatus === 'final_submission' && !finalDuration) {
      toast.error('Please enter the final video duration');
      return;
    }

    try {
      const updates = { status: newVideoStatus };
      if (finalDuration) {
        updates.final_duration_minutes = parseInt(finalDuration);
      }
      
      await videoTaskAPI.update(videoStatusTask.id, updates);
      toast.success('Video status updated');
      setShowVideoStatusDialog(false);
      setVideoStatusTask(null);
      fetchData();
    } catch (error) {
      const msg = error.response?.data?.detail || 'Failed to update status';
      toast.error(msg);
    }
  };

  // Get video SLA badge with pause/resume logic
  const getVideoSLABadge = (task) => {
    if (task.status === 'final_submission') {
      return <Badge className="bg-emerald-500/15 text-emerald-400">Completed</Badge>;
    }
    
    // SLA Met indicator
    if (task.sla_met) {
      return (
        <div className="flex items-center gap-1">
          <CheckCircle className="w-3 h-3 text-emerald-400" />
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
    return getSLABadge(task.delivery_deadline, task.status);
  };

  const getSLABadge = (deadline, status) => {
    if (status === 'completed') return <Badge className="bg-emerald-500/15 text-emerald-400">Completed</Badge>;
    const sla = getSLAStatus(deadline);
    const days = daysRemaining(deadline);
    const config = {
      green: { className: 'sla-green', label: `${days} days left` },
      yellow: { className: 'sla-yellow', label: `${days} days left` },
      red: { className: 'sla-red', label: `${Math.abs(days)} days overdue` },
    };
    const { className, label } = config[sla];
    return <span className={cn('sla-badge', className)}>{label}</span>;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!client) return null;

  const photoEditors = editors.filter(e => e.role === 'photo_editor');
  const videoEditors = editors.filter(e => e.role === 'video_editor');
  const albumDesigners = editors.filter(e => e.role === 'album_designer');

  // Check if client was imported from sales dashboard
  const isImported = !!client.source_id;
  
  // Payment gating - block tasks if payment is pending
  const paymentPending = client.payment_pending === true;

  return (
    <div className="space-y-6 animate-fade-in" data-testid="client-detail-page">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/clients')} data-testid="back-btn">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="page-title">{client.name}</h1>
          <p className="text-muted-foreground">
            {client.event_type} • {formatDate(client.wedding_date)}
            {client.location && <span> • {client.location}</span>}
          </p>
        </div>
        <Badge variant="outline" className="text-sm">
          {statusLabels[client.status] || client.status}
        </Badge>
        {isImported && (
          <Badge className="bg-blue-500/15 text-blue-400 border-blue-500/20">
            Synced from Sales
          </Badge>
        )}
        {paymentPending && (
          <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/20">
            Payment Pending
          </Badge>
        )}
        {!paymentPending && isImported && (
          <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/20">
            Payment Cleared
          </Badge>
        )}
      </div>

      {/* Client Info Card */}
      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-muted-foreground">Phone</p>
              <p className="font-medium">{client.phone}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="font-medium">{client.email}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Sales Person</p>
              <p className="font-medium">{client.sales_person || '-'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Package</p>
              <p className="font-medium">{client.package_type || '-'}</p>
            </div>
          </div>
          
          <div className="mt-4 pt-4 border-t border-border/50">
            <p className="text-xs text-muted-foreground mb-2">Deliverables</p>
            <div className="flex flex-wrap gap-2">
              {client.deliverables?.candid_photos && <Badge variant="secondary">Candid Photos</Badge>}
              {client.deliverables?.candid_film && <Badge variant="secondary">Candid Film</Badge>}
              {client.deliverables?.reels && <Badge variant="secondary">Reels</Badge>}
              {client.deliverables?.albums && <Badge variant="secondary">Albums</Badge>}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Production Handoff Section (for imported clients) */}
      {isImported && (client.services_offered?.length > 0 || client.events_list?.length > 0 || client.allocations?.length > 0) && (
        <Card className="border-primary/20">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-primary" />
              Production Handoff Details
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Synced from Sales Dashboard • Last updated: {formatDate(client.synced_at)}
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Services Offered */}
            {client.services_offered?.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <Camera className="w-4 h-4" /> Services Offered
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {client.services_offered.map((service, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-secondary/30 border border-border/50">
                      <p className="font-medium text-sm">{service.service_name}</p>
                      {service.details && (
                        <p className="text-xs text-muted-foreground mt-1">{service.details}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Events List */}
            {client.events_list?.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <Calendar className="w-4 h-4" /> Events Schedule
                </h4>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Event</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Special Requirements</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {client.events_list.map((event, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{event.event_type}</TableCell>
                          <TableCell>{formatDate(event.event_date)}</TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {event.special_requirements || '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* Crew Allocations */}
            {client.allocations?.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4" /> Crew Allocations
                </h4>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Event</TableHead>
                        <TableHead>Service</TableHead>
                        <TableHead>Quantity</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {client.allocations.map((alloc, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{alloc.event_type}</TableCell>
                          <TableCell>{alloc.service}</TableCell>
                          <TableCell>
                            <Badge variant="secondary">{alloc.quantity}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <Tabs defaultValue="photo" className="space-y-4">
        <TabsList className="bg-secondary/50">
          <TabsTrigger value="photo" className="gap-2">
            <Camera className="w-4 h-4" /> Photo ({photoTasks.length})
          </TabsTrigger>
          <TabsTrigger value="video" className="gap-2">
            <Video className="w-4 h-4" /> Video ({videoTasks.length})
          </TabsTrigger>
          <TabsTrigger value="album" className="gap-2">
            <BookOpen className="w-4 h-4" /> Albums ({albums.length})
          </TabsTrigger>
          <TabsTrigger value="hdd" className="gap-2">
            <HardDrive className="w-4 h-4" /> HDD/Data
          </TabsTrigger>
        </TabsList>

        {/* Photo Tab */}
        <TabsContent value="photo" className="space-y-4">
          {isManager() && (
            <Button onClick={() => setShowPhotoDialog(true)} data-testid="add-photo-task-btn">
              <Plus className="w-4 h-4 mr-2" /> Add Photo Task
            </Button>
          )}
          {photoTasks.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">No photo tasks yet</CardContent></Card>
          ) : (
            <div className="grid gap-4">
              {photoTasks.map((task) => (
                <Card key={task.id} className="card-hover">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="font-medium">{photoTaskTypes.find(t => t.value === task.task_name)?.label || task.task_name || 'Photo Task'}</p>
                          {isManager() && (
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => openEditDialog('photo', task)}>
                              <Edit className="w-3 h-3" />
                            </Button>
                          )}
                          {task.deadline_change_history?.length > 0 && (
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-amber-400" onClick={() => openHistoryDialog(task)}>
                              <History className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {task.photos_selected} photos • Assigned to: {task.assigned_editor_name || 'Unassigned'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Assigned: {formatDate(task.assigned_date)} • Deadline: {formatDate(task.delivery_deadline)}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline" className="mb-2">{statusLabels[task.status]}</Badge>
                        <div>{getSLABadge(task.delivery_deadline, task.status)}</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Video Tab */}
        <TabsContent value="video" className="space-y-4">
          {isManager() && (
            <Button onClick={() => setShowVideoDialog(true)} data-testid="add-video-task-btn">
              <Plus className="w-4 h-4 mr-2" /> Add Video Task
            </Button>
          )}
          {videoTasks.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">No video tasks yet</CardContent></Card>
          ) : (
            <div className="grid gap-4">
              {videoTasks.map((task) => (
                <Card key={task.id} className={cn("card-hover", task.correction_blocked && "border-red-500/50")}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="font-medium capitalize">{task.video_type.replace('_', ' ')}</p>
                          {isManager() && (
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => openEditDialog('video', task)}>
                              <Edit className="w-3 h-3" />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" className="h-6 w-6 text-primary" onClick={() => openVideoStatusDialog(task)} data-testid="video-status-btn">
                            <PlayCircle className="w-3 h-3" />
                          </Button>
                          {task.deadline_change_history?.length > 0 && (
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-amber-400" onClick={() => openHistoryDialog(task)}>
                              <History className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Editor: {task.assigned_editor_name || 'Unassigned'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Assigned: {formatDate(task.assigned_date)} • Deadline: {formatDate(task.delivery_deadline)}
                        </p>
                        {/* Correction count indicator */}
                        {task.correction_count > 0 && (
                          <div className="flex items-center gap-1 mt-1">
                            <Badge variant={task.correction_blocked ? "destructive" : "secondary"} className="text-xs">
                              {task.correction_count}/2 Corrections
                            </Badge>
                            {task.correction_blocked && (
                              <span className="text-xs text-red-400 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" /> Max reached
                              </span>
                            )}
                          </div>
                        )}
                        {/* Final duration if completed */}
                        {task.final_duration_minutes && (
                          <p className="text-xs text-muted-foreground">
                            Duration: {Math.floor(task.final_duration_minutes / 60)}h {task.final_duration_minutes % 60}m
                          </p>
                        )}
                      </div>
                      <div className="text-right space-y-1">
                        <Badge variant="outline" className="mb-2">{statusLabels[task.status] || task.status}</Badge>
                        <div>{getVideoSLABadge(task)}</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Album Tab */}
        <TabsContent value="album" className="space-y-4">
          {isManager() && (
            <Button onClick={() => setShowAlbumDialog(true)} data-testid="add-album-btn">
              <Plus className="w-4 h-4 mr-2" /> Add Album
            </Button>
          )}
          {albums.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">No albums yet</CardContent></Card>
          ) : (
            <div className="grid gap-4">
              {albums.map((album) => (
                <Card key={album.id} className="card-hover">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <p className="font-medium">{album.album_type} Album</p>
                        <p className="text-sm text-muted-foreground">
                          {album.album_size} • {album.pages} pages • Designer: {album.assigned_designer_name || 'Unassigned'}
                        </p>
                      </div>
                      <Badge variant="outline">{statusLabels[album.status]}</Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* HDD Tab */}
        <TabsContent value="hdd" className="space-y-4">
          {hddRecord && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">HDD & Data Management</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center justify-between p-4 rounded-lg bg-secondary/30">
                    <div>
                      <p className="text-sm text-muted-foreground">HDD Provided</p>
                      <p className="font-medium">{hddRecord.hdd_provided ? 'Yes' : 'No'}</p>
                    </div>
                    {isManager() && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUpdateHDD({ hdd_provided: !hddRecord.hdd_provided })}
                      >
                        Toggle
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center justify-between p-4 rounded-lg bg-secondary/30">
                    <div>
                      <p className="text-sm text-muted-foreground">HDD Returned</p>
                      <p className="font-medium">{hddRecord.hdd_returned ? 'Yes' : 'No'}</p>
                    </div>
                    {isManager() && hddRecord.hdd_provided && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUpdateHDD({ hdd_returned: !hddRecord.hdd_returned })}
                      >
                        Toggle
                      </Button>
                    )}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-secondary/30">
                  <div className="flex items-center gap-3">
                    {hddRecord.data_purged ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-400" />
                    )}
                    <div>
                      <p className="font-medium">Data Deletion Date</p>
                      <p className="text-sm text-muted-foreground">
                        {hddRecord.data_purged
                          ? `Purged by ${hddRecord.purge_confirmed_by}`
                          : formatDate(hddRecord.data_deletion_date)}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Photo Task Dialog */}
      <Dialog open={showPhotoDialog} onOpenChange={setShowPhotoDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Photo Task</DialogTitle></DialogHeader>
          <form onSubmit={handleCreatePhotoTask} className="space-y-4">
            <div className="space-y-2">
              <Label>Photo Task Name</Label>
              <Select
                value={photoForm.task_name}
                onValueChange={(value) => setPhotoForm({ ...photoForm, task_name: value })}
              >
                <SelectTrigger data-testid="photo-task-name-select"><SelectValue placeholder="Select task type" /></SelectTrigger>
                <SelectContent>
                  {photoTaskTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Photos to Edit</Label>
              <Input
                type="number"
                value={photoForm.photos_selected}
                onChange={(e) => setPhotoForm({ ...photoForm, photos_selected: e.target.value })}
                placeholder="Enter number of photos"
                required
                data-testid="photo-selected-input"
              />
            </div>
            <div className="space-y-2">
              <Label>Project Assigned To</Label>
              <Select
                value={photoForm.assigned_editor_id}
                onValueChange={(value) => setPhotoForm({ ...photoForm, assigned_editor_id: value })}
              >
                <SelectTrigger data-testid="photo-editor-select"><SelectValue placeholder="Select editor" /></SelectTrigger>
                <SelectContent>
                  {photoEditors.map((editor) => (
                    <SelectItem key={editor.id} value={editor.id}>{editor.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Assigned Date</Label>
              <DatePicker
                value={photoForm.assigned_date}
                onChange={(date) => setPhotoForm({ ...photoForm, assigned_date: date })}
                placeholder="Select assigned date"
                data-testid="photo-assigned-date-input"
              />
              <p className="text-xs text-muted-foreground">Default: Today. Deadline: 25 days from assigned date</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowPhotoDialog(false)}>Cancel</Button>
              <Button type="submit" data-testid="save-photo-task-btn">Create Task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Video Task Dialog */}
      <Dialog open={showVideoDialog} onOpenChange={setShowVideoDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Video Task</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateVideoTask} className="space-y-4">
            <div className="space-y-2">
              <Label>Video Type</Label>
              <Select
                value={videoForm.video_type}
                onValueChange={(value) => setVideoForm({ ...videoForm, video_type: value })}
              >
                <SelectTrigger data-testid="video-type-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {videoTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Expected Duration (minutes)</Label>
              <Input
                type="number"
                value={videoForm.expected_duration_minutes}
                onChange={(e) => setVideoForm({ ...videoForm, expected_duration_minutes: e.target.value })}
                placeholder="e.g., 45 for 45 minutes"
                data-testid="video-expected-duration-input"
              />
              {videoForm.expected_duration_minutes && (
                <p className="text-xs text-muted-foreground">
                  Target: {Math.floor(parseInt(videoForm.expected_duration_minutes) / 60)}h {parseInt(videoForm.expected_duration_minutes) % 60}m
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Assign Video Editor</Label>
              <Select
                value={videoForm.assigned_editor_id}
                onValueChange={(value) => setVideoForm({ ...videoForm, assigned_editor_id: value })}
              >
                <SelectTrigger data-testid="video-editor-select"><SelectValue placeholder="Select editor" /></SelectTrigger>
                <SelectContent>
                  {videoEditors.map((editor) => (
                    <SelectItem key={editor.id} value={editor.id}>{editor.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Assigned Date</Label>
              <DatePicker
                value={videoForm.assigned_date}
                onChange={(date) => setVideoForm({ ...videoForm, assigned_date: date })}
                placeholder="Select assigned date"
                data-testid="video-assigned-date-input"
              />
              <p className="text-xs text-muted-foreground">Default: Today</p>
            </div>
            <div className="space-y-2">
              <Label>Delivery Deadline</Label>
              <DatePicker
                value={videoForm.delivery_deadline}
                onChange={(date) => setVideoForm({ ...videoForm, delivery_deadline: date })}
                placeholder="Select deadline"
                data-testid="video-deadline-input"
              />
              <p className="text-xs text-muted-foreground">Default: 60 days from assigned date</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowVideoDialog(false)}>Cancel</Button>
              <Button type="submit" data-testid="save-video-task-btn">Create Task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Album Dialog */}
      <Dialog open={showAlbumDialog} onOpenChange={setShowAlbumDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Album</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateAlbum} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Album Type</Label>
                <Select
                  value={albumForm.album_type}
                  onValueChange={(value) => setAlbumForm({ ...albumForm, album_type: value })}
                >
                  <SelectTrigger data-testid="album-type-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {albumTypes.map((type) => (
                      <SelectItem key={type} value={type}>{type}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Album Size</Label>
                <Input
                  value={albumForm.album_size}
                  onChange={(e) => setAlbumForm({ ...albumForm, album_size: e.target.value })}
                  placeholder="e.g., 12x36"
                  data-testid="album-size-input"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Number of Pages</Label>
              <Input
                type="number"
                value={albumForm.pages}
                onChange={(e) => setAlbumForm({ ...albumForm, pages: e.target.value })}
                data-testid="album-pages-input"
              />
            </div>
            <div className="space-y-2">
              <Label>Assign Designer</Label>
              <Select
                value={albumForm.assigned_designer_id}
                onValueChange={(value) => setAlbumForm({ ...albumForm, assigned_designer_id: value })}
              >
                <SelectTrigger data-testid="album-designer-select"><SelectValue placeholder="Select designer" /></SelectTrigger>
                <SelectContent>
                  {albumDesigners.map((designer) => (
                    <SelectItem key={designer.id} value={designer.id}>{designer.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowAlbumDialog(false)}>Cancel</Button>
              <Button type="submit" data-testid="save-album-btn">Create Album</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Task Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editingTask?.type === 'photo' ? 'Photo' : 'Video'} Task</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdateTask} className="space-y-4">
            <div className="space-y-2">
              <Label>Assigned Date</Label>
              <DatePicker
                value={editForm.assigned_date}
                onChange={(date) => setEditForm({ ...editForm, assigned_date: date })}
                placeholder="Select assigned date"
                data-testid="edit-assigned-date-input"
              />
            </div>
            <div className="space-y-2">
              <Label>Delivery Deadline</Label>
              <DatePicker
                value={editForm.delivery_deadline}
                onChange={(date) => setEditForm({ ...editForm, delivery_deadline: date })}
                placeholder="Select deadline"
                data-testid="edit-deadline-input"
              />
            </div>
            {editForm.delivery_deadline !== (editingTask?.task?.delivery_deadline || '') && (
              <div className="space-y-2">
                <Label className="text-amber-400">Reason for Deadline Change *</Label>
                <Textarea
                  value={editForm.deadline_change_reason}
                  onChange={(e) => setEditForm({ ...editForm, deadline_change_reason: e.target.value })}
                  placeholder="Please provide a reason for changing the deadline..."
                  required
                  data-testid="deadline-reason-input"
                  className="min-h-[80px]"
                />
                <p className="text-xs text-muted-foreground">This will be logged and visible to CRM Admin</p>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)}>Cancel</Button>
              <Button type="submit" data-testid="save-edit-task-btn">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deadline Change History Dialog */}
      <Dialog open={showHistoryDialog} onOpenChange={setShowHistoryDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5 text-amber-400" />
              Deadline Change History
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[400px] overflow-y-auto">
            {historyTask?.deadline_change_history?.length > 0 ? (
              historyTask.deadline_change_history.map((entry, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-secondary/30 border border-border/50 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{entry.changed_by_name}</span>
                    <span className="text-muted-foreground text-xs">{formatDate(entry.changed_at)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">{formatDate(entry.old_deadline)}</span>
                    <span>→</span>
                    <span className="text-primary font-medium">{formatDate(entry.new_deadline)}</span>
                  </div>
                  <p className="text-sm text-muted-foreground bg-background/50 p-2 rounded">
                    <span className="font-medium">Reason:</span> {entry.reason}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-center text-muted-foreground py-4">No deadline changes recorded</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowHistoryDialog(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Video Status Change Dialog */}
      <Dialog open={showVideoStatusDialog} onOpenChange={setShowVideoStatusDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="w-5 h-5" />
              Update Video Status
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              {videoStatusTask?.video_type?.replace('_', ' ')} - {videoStatusTask?.assigned_editor_name || 'Unassigned'}
            </p>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Current status info */}
            <div className="p-3 rounded-lg bg-secondary/30 space-y-2">
              <p className="text-sm"><span className="text-muted-foreground">Current:</span> {statusLabels[videoStatusTask?.status] || videoStatusTask?.status}</p>
              {videoStatusTask?.correction_count > 0 && (
                <p className="text-sm text-amber-400">
                  Corrections used: {videoStatusTask?.correction_count}/2
                  {videoStatusTask?.correction_blocked && " (MAX REACHED)"}
                </p>
              )}
            </div>

            {/* Status selection */}
            <div className="space-y-2">
              <Label>New Status</Label>
              <Select value={newVideoStatus} onValueChange={setNewVideoStatus}>
                <SelectTrigger data-testid="video-new-status-select">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {videoStatusOrder.map((status) => (
                    <SelectItem 
                      key={status.value} 
                      value={status.value}
                      disabled={videoStatusTask?.correction_blocked && status.value === 'correction_in_progress'}
                    >
                      <div className="flex items-center gap-2">
                        {status.label}
                        {status.slaBehavior === 'starts' && <span className="text-xs text-blue-400">(SLA Starts)</span>}
                        {status.slaBehavior === 'met' && <span className="text-xs text-emerald-400">(SLA Met)</span>}
                        {status.slaBehavior === 'paused' && <span className="text-xs text-amber-400">(SLA Paused)</span>}
                        {status.slaBehavior === 'resumes' && <span className="text-xs text-blue-400">(SLA Resumes)</span>}
                        {status.slaBehavior === 'color_sla_3days' && <span className="text-xs text-purple-400">(3-day SLA)</span>}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Duration input - required for final_submission */}
            {(newVideoStatus === 'final_submission' || newVideoStatus === 'color_grade_in_progress') && (
              <div className="space-y-2">
                <Label className={newVideoStatus === 'final_submission' ? 'text-amber-400' : ''}>
                  Final Video Duration (minutes) {newVideoStatus === 'final_submission' && '*'}
                </Label>
                <Input
                  type="number"
                  value={finalDuration}
                  onChange={(e) => setFinalDuration(e.target.value)}
                  placeholder="e.g., 45 for 45 minutes"
                  data-testid="video-duration-input"
                />
                <p className="text-xs text-muted-foreground">
                  {finalDuration && `${Math.floor(parseInt(finalDuration) / 60)}h ${parseInt(finalDuration) % 60}m`}
                </p>
              </div>
            )}

            {/* Warning for correction limit */}
            {videoStatusTask?.correction_blocked && newVideoStatus === 'correction_in_progress' && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                <AlertCircle className="w-4 h-4 inline mr-2" />
                Maximum 2 corrections reached. Admin intervention required for further changes.
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowVideoStatusDialog(false)}>Cancel</Button>
            <Button onClick={handleVideoStatusChange} data-testid="save-video-status-btn">Update Status</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
