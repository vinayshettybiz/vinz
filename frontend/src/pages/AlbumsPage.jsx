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
import { BookOpen, CheckCircle2, Clock } from 'lucide-react';
import { formatDate, statusLabels, cn } from '../lib/utils';
import { toast } from 'sonner';

const albumStatuses = [
  'client_selection_pending',
  'designing',
  'client_review',
  'changes_requested',
  'approved',
  'sent_for_printing',
  'received_from_printer',
  'delivered',
  'completed',
];

export default function AlbumsPage() {
  const { isManager, isAlbumDesigner } = useAuth();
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
      toast.error('Failed to update album');
    }
  };

  const filteredAlbums = albums.filter(album => {
    if (filter === 'all') return true;
    return album.status === filter;
  });

  const totalAlbums = albums.length;
  const completedAlbums = albums.filter(a => a.status === 'completed').length;
  const pendingAlbums = albums.filter(a => a.status === 'client_selection_pending').length;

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
        <h1 className="page-title">Albums</h1>
        <p className="page-description">
          {isAlbumDesigner() ? 'Your assigned album designs' : 'Manage all album orders'}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{completedAlbums}</p>
              <p className="text-sm text-muted-foreground">Completed</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Clock className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{pendingAlbums}</p>
              <p className="text-sm text-muted-foreground">Awaiting Selection</p>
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
            {albumStatuses.map((status) => (
              <SelectItem key={status} value={status}>{statusLabels[status]}</SelectItem>
            ))}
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
                {filter !== 'all' ? 'Try a different filter' : 'No albums yet'}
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
                    <TableHead>Size</TableHead>
                    <TableHead>Pages</TableHead>
                    <TableHead>Designer</TableHead>
                    <TableHead>Status</TableHead>
                    {(isManager() || isAlbumDesigner()) && <TableHead>Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAlbums.map((album) => (
                    <TableRow key={album.id} className="table-row-hover" data-testid={`album-${album.id}`}>
                      <TableCell className="font-medium">{album.client_name}</TableCell>
                      <TableCell>{formatDate(album.wedding_date)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{album.album_type}</Badge>
                      </TableCell>
                      <TableCell>{album.album_size}</TableCell>
                      <TableCell>{album.pages}</TableCell>
                      <TableCell>
                        {isManager() ? (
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
                          album.assigned_designer_name || '-'
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {statusLabels[album.status]}
                        </Badge>
                      </TableCell>
                      {(isManager() || isAlbumDesigner()) && (
                        <TableCell>
                          <Select
                            value={album.status}
                            onValueChange={(value) => handleUpdateAlbum(album.id, { status: value })}
                          >
                            <SelectTrigger className="w-40 h-8" data-testid={`update-album-status-${album.id}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {albumStatuses.map((status) => (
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
