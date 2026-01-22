import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { hddAPI } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Switch } from '../components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { HardDrive, AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { formatDate, daysRemaining, cn } from '../lib/utils';
import { toast } from 'sonner';

export default function HDDManagementPage() {
  const { isAdmin, isManager } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmPurge, setConfirmPurge] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const response = await hddAPI.getAll();
      setRecords(response.data);
    } catch (error) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRecord = async (recordId, updates) => {
    try {
      await hddAPI.update(recordId, updates);
      toast.success('Record updated');
      fetchData();
    } catch (error) {
      toast.error('Failed to update record');
    }
  };

  const handleConfirmPurge = async () => {
    if (!confirmPurge) return;
    try {
      await hddAPI.confirmPurge(confirmPurge);
      toast.success('Data purge confirmed');
      setConfirmPurge(null);
      fetchData();
    } catch (error) {
      toast.error('Failed to confirm purge');
    }
  };

  const getDeletionStatus = (deletionDate, isPurged) => {
    if (isPurged) {
      return <Badge className="bg-zinc-500/15 text-zinc-400 border-zinc-500/20">Purged</Badge>;
    }
    const days = daysRemaining(deletionDate);
    if (days === null) return <Badge variant="secondary">Not Set</Badge>;
    if (days <= 0) {
      return <Badge className="bg-rose-500/15 text-rose-400 border-rose-500/20">Due for Deletion</Badge>;
    }
    if (days <= 30) {
      return <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/20">{days} days left</Badge>;
    }
    return <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/20">{days} days left</Badge>;
  };

  // Stats
  const totalRecords = records.length;
  const hddPending = records.filter(r => r.hdd_provided && !r.hdd_returned).length;
  const upcomingDeletions = records.filter(r => {
    if (r.data_purged) return false;
    const days = daysRemaining(r.data_deletion_date);
    return days !== null && days <= 30;
  }).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in" data-testid="hdd-management-page">
      <div className="page-header">
        <h1 className="page-title">HDD / Data Management</h1>
        <p className="page-description">Track HDD returns and manage raw data deletion</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <HardDrive className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{totalRecords}</p>
              <p className="text-sm text-muted-foreground">Total Records</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center">
              <HardDrive className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{hddPending}</p>
              <p className="text-sm text-muted-foreground">HDD Pending Return</p>
            </div>
          </CardContent>
        </Card>
        <Card className="card-hover">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-rose-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{upcomingDeletions}</p>
              <p className="text-sm text-muted-foreground">Upcoming Deletions</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Records Table */}
      <Card>
        <CardContent className="p-0">
          {records.length === 0 ? (
            <div className="empty-state py-16">
              <HardDrive className="empty-state-icon" />
              <p className="empty-state-title">No records found</p>
              <p className="empty-state-description">HDD records are created automatically with clients</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Wedding Date</TableHead>
                    <TableHead>HDD Provided</TableHead>
                    <TableHead>HDD Returned</TableHead>
                    <TableHead>Date Returned</TableHead>
                    <TableHead>Deletion Date</TableHead>
                    <TableHead>Status</TableHead>
                    {isAdmin() && <TableHead>Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record) => (
                    <TableRow key={record.id} className="table-row-hover" data-testid={`hdd-record-${record.id}`}>
                      <TableCell className="font-medium">{record.client_name}</TableCell>
                      <TableCell>{formatDate(record.wedding_date)}</TableCell>
                      <TableCell>
                        <Switch
                          checked={record.hdd_provided}
                          onCheckedChange={(checked) => handleUpdateRecord(record.id, { hdd_provided: checked })}
                          disabled={!isManager()}
                          data-testid={`hdd-provided-${record.id}`}
                        />
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={record.hdd_returned}
                          onCheckedChange={(checked) => handleUpdateRecord(record.id, { hdd_returned: checked })}
                          disabled={!isManager() || !record.hdd_provided}
                          data-testid={`hdd-returned-${record.id}`}
                        />
                      </TableCell>
                      <TableCell>{formatDate(record.date_returned) || '-'}</TableCell>
                      <TableCell>{formatDate(record.data_deletion_date)}</TableCell>
                      <TableCell>{getDeletionStatus(record.data_deletion_date, record.data_purged)}</TableCell>
                      {isAdmin() && (
                        <TableCell>
                          {!record.data_purged && (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setConfirmPurge(record.id)}
                              data-testid={`confirm-purge-${record.id}`}
                            >
                              <Trash2 className="w-4 h-4 mr-1" />
                              Confirm Purge
                            </Button>
                          )}
                          {record.data_purged && (
                            <span className="text-xs text-muted-foreground">
                              By {record.purge_confirmed_by}
                            </span>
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

      {/* Confirm Purge Dialog */}
      <AlertDialog open={!!confirmPurge} onOpenChange={() => setConfirmPurge(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Data Purge</AlertDialogTitle>
            <AlertDialogDescription>
              This action confirms that the raw data has been deleted from storage. 
              This is for legal compliance and cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmPurge} className="bg-destructive text-destructive-foreground">
              Confirm Purge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
