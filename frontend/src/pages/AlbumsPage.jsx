import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { albumAPI, userAPI } from '../lib/api';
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
import { BookOpen, Clock, CheckCircle2, CalendarCheck, PauseCircle } from 'lucide-react';
import { formatDate, statusLabels, daysRemaining, getSLAStatus, albumStatusOrder, cn } from '../lib/utils';
import { toast } from 'sonner';

// Album statuses - single source of truth matching backend
// Designer statuses: up to sent_for_printing (their job ends here)
const designerStatuses = [
  'not_assigned',
  'in_progress',
  'awaiting_client_feedback',
  'changes_in_progress',
  'approved',
  'sent_for_printing'
];

// CRM-only statuses: received and delivered (vendor tracking)
const crmOnlyStatuses = [
  'received_from_printer',
  'delivered'
];

// All statuses for display/filtering
const albumStatuses = [...designerStatuses, ...crmOnlyStatuses];

export default function AlbumsPage() {
  const { isManager, isAdmin, isAlbumDesigner } = useAuth();
  const [albums, setAlbums] = useState([]);
  const [designers, setDesigners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [albumsRes, editorsRes] = await Promise.all([
        albumAPI.getAll(),
        userAPI.getEditors(),
      ]);
      setAlbums(albumsRes.data);
      setDesigners(editorsRes.data.filter(e => e.role === 'album_designer'));
    } catch (error) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAlbum = async (albumId, updates) => {
    try {
      await albumAPI.update(albumId, updates);
      toast.success('Album updated');
      fetchData();
    } catch (error) {
      const msg = error.response?.data?.detail || 'Failed to update album';
      toast.error(msg);
    }
  };

  // Get SLA badge with pause logic
  // SLA is MET when status reaches "sent_for_printing" (designer's job done)
  const getAlbumSLABadge = (album) => {
    // SLA completed when sent for printing or beyond (designer's responsibility ends)
    if (['sent_for_printing', 'received_from_printer', 'delivered'].includes(album.status)) {
      return <Badge className="bg-emerald-500/15 text-emerald-400">SLA Met</Badge>;
    }
    
    if (album.status === 'not_assigned') {
      return <span className="text-muted-foreground text-xs">-</span>;
    }
    
    // SLA Paused indicator
    if (album.status === 'awaiting_client_feedback') {
      return (
        <div className="flex items-center gap-1">
          <PauseCircle className="w-3 h-3 text-amber-400" />
          <Badge className="bg-amber-500/15 text-amber-400">SLA Paused</Badge>
        </div>
      );
    }
    
    // Regular SLA countdown
    const deadline = album.delivery_deadline;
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

  // Check if SLA is still active (not yet sent for printing)
  const isSLAActive = (status) => !['sent_for_printing', 'received_from_printer', 'delivered'].includes(status);

  const filteredAlbums = albums.filter(album => {
    if (filter === 'all') return true;
    if (filter === 'overdue') {
      return getSLAStatus(album.delivery_deadline) === 'red' && isSLAActive(album.status);
    }
    return album.status === filter;
  });

  // Stats - SLA met when sent_for_printing or beyond
  const totalAlbums = albums.length;
  const slaMet = albums.filter(a => ['sent_for_printing', 'received_from_printer', 'delivered'].includes(a.status)).length;
  const inProgressAlbums = albums.filter(a => !['not_assigned', 'sent_for_printing', 'received_from_printer', 'delivered'].includes(a.status)).length;
  const overdue = albums.filter(a => getSLAStatus(a.delivery_deadline) === 'red' && isSLAActive(a.status)).length;
  
  // Completed this month
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const completedThisMonth = albums.filter(a => {
    if (a.status !== 'delivered' || !a.completed_date) return false;
    const completedDate = new Date(a.completed_date);
    return completedDate >= startOfMonth;
  }).length;

  // Check if user can manage (admin or manager)
  const canManage = isAdmin() || isManager();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in" data-testid="albums-page">
      <div className="page-header">
        <h1 className="page-title">Album Design</h1>
        <p className="page-description">
          {isAlbumDesigner() ? 'Your assigned album design tasks' : 'Manage all album design tasks'}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center">
              <BookOpen className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{totalAlbums}</p>
              <p className="text-sm text-muted-foreground">Total Albums</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{inProgressAlbums}</p>
              <p className="text-sm text-muted-foreground">In Progress</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <CalendarCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{slaMet}</p>
              <p className="text-sm text-muted-foreground">SLA Met</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-rose-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{overdue}</p>
              <p className="text-sm text-muted-foreground">Overdue</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-4">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-56" data-testid="album-filter-select">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Albums</SelectItem>
            <SelectItem value="not_assigned">Not Assigned</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="awaiting_client_feedback">Awaiting Client</SelectItem>
            <SelectItem value="changes_in_progress">Changes In Progress</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="sent_for_printing">Sent for Printing</SelectItem>
            <SelectItem value="received_from_printer">Received from Printer</SelectItem>
            <SelectItem value="delivered">Delivered</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Albums Table */}
      <Card>
        <CardContent className="p-0">
          {filteredAlbums.length === 0 ? (
            <div className="empty-state py-16">
              <BookOpen className="empty-state-icon" />
              <p className="empty-state-title">No albums found</p>
              <p className="empty-state-description">
                {filter !== 'all' ? 'Try a different filter' : 'No album design tasks yet'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Album Type</TableHead>
                    <TableHead>Size / Pages</TableHead>
                    <TableHead>Assigned To</TableHead>
                    <TableHead>Assigned Date</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Submit Date</TableHead>
                    <TableHead>SLA</TableHead>
                    <TableHead>Design Status</TableHead>
                    {canManage && <TableHead>Delivery Status</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAlbums.map((album) => (
                    <TableRow key={album.id} className="table-row-hover" data-testid={`album-row-${album.id}`}>
                      <TableCell className="font-medium">{album.client_name}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize">
                          {album.album_type?.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">{album.album_size}</span>
                        <span className="text-xs text-muted-foreground"> / {album.pages} pages</span>
                      </TableCell>
                      <TableCell>
                        {canManage ? (
                          <Select
                            value={album.assigned_designer_id || ''}
                            onValueChange={(value) => {
                              const designer = designers.find(d => d.id === value);
                              handleUpdateAlbum(album.id, {
                                assigned_designer_id: value,
                                assigned_designer_name: designer?.name,
                              });
                            }}
                          >
                            <SelectTrigger className="w-32 h-8" data-testid={`assign-designer-${album.id}`}>
                              <SelectValue placeholder="Assign" />
                            </SelectTrigger>
                            <SelectContent>
                              {designers.map((designer) => (
                                <SelectItem key={designer.id} value={designer.id}>{designer.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="text-sm">{album.assigned_designer_name || '-'}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">{formatDate(album.assigned_date) || '-'}</span>
                      </TableCell>
                      <TableCell>{formatDate(album.delivery_deadline) || '-'}</TableCell>
                      <TableCell>
                        {album.completed_date ? (
                          <span className="text-sm">{formatDate(album.completed_date)}</span>
                        ) : (
                          <span className="text-muted-foreground text-sm">-</span>
                        )}
                      </TableCell>
                      <TableCell>{getAlbumSLABadge(album)}</TableCell>
                      <TableCell>
                        {/* Design Status - Designer can update up to sent_for_printing */}
                        <Select
                          value={album.status}
                          onValueChange={(value) => handleUpdateAlbum(album.id, { status: value })}
                          disabled={['received_from_printer', 'delivered'].includes(album.status)}
                        >
                          <SelectTrigger className="w-40 h-8" data-testid={`update-album-status-${album.id}`}>
                            <SelectValue>
                              {statusLabels[album.status] || album.status}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {designerStatuses.map((status) => (
                              <SelectItem key={status} value={status}>
                                {statusLabels[status] || status}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          {/* Delivery Status - Only CRM can update (received/delivered) */}
                          {['sent_for_printing', 'received_from_printer', 'delivered'].includes(album.status) ? (
                            <Select
                              value={album.status}
                              onValueChange={(value) => handleUpdateAlbum(album.id, { status: value })}
                              disabled={album.status === 'delivered'}
                            >
                              <SelectTrigger className="w-40 h-8" data-testid={`delivery-status-${album.id}`}>
                                <SelectValue>
                                  {album.status === 'sent_for_printing' ? 'Pending' : (statusLabels[album.status] || album.status)}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="sent_for_printing">Pending</SelectItem>
                                <SelectItem value="received_from_printer">Received from Printer</SelectItem>
                                <SelectItem value="delivered">Delivered</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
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
