import React, { useState, useEffect } from 'react';
import { reportAPI } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { BarChart3, Users, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { roleLabels, cn } from '../lib/utils';
import { toast } from 'sonner';

export default function ReportsPage() {
  const [productivity, setProductivity] = useState([]);
  const [slaSummary, setSlaSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      const [productivityRes, slaRes] = await Promise.all([
        reportAPI.getEditorProductivity(),
        reportAPI.getSLASummary(),
      ]);
      setProductivity(productivityRes.data);
      setSlaSummary(slaRes.data);
    } catch (error) {
      toast.error('Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in" data-testid="reports-page">
      <div className="page-header">
        <h1 className="page-title">Reports & Analytics</h1>
        <p className="page-description">Track team performance and SLA compliance</p>
      </div>

      {/* SLA Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-primary" />
              Photo Editing SLA
            </CardTitle>
          </CardHeader>
          <CardContent>
            {slaSummary?.photo && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Total Active</span>
                  <span className="font-medium">{slaSummary.photo.total}</span>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-3 rounded-lg bg-emerald-500/10">
                    <CheckCircle2 className="w-5 h-5 mx-auto text-emerald-400 mb-1" />
                    <p className="text-2xl font-bold text-emerald-400">{slaSummary.photo.on_track}</p>
                    <p className="text-xs text-muted-foreground">On Track</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-amber-500/10">
                    <Clock className="w-5 h-5 mx-auto text-amber-400 mb-1" />
                    <p className="text-2xl font-bold text-amber-400">{slaSummary.photo.warning}</p>
                    <p className="text-xs text-muted-foreground">Warning</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-rose-500/10">
                    <AlertTriangle className="w-5 h-5 mx-auto text-rose-400 mb-1" />
                    <p className="text-2xl font-bold text-rose-400">{slaSummary.photo.overdue}</p>
                    <p className="text-xs text-muted-foreground">Overdue</p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-primary" />
              Video Editing SLA
            </CardTitle>
          </CardHeader>
          <CardContent>
            {slaSummary?.video && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Total Active</span>
                  <span className="font-medium">{slaSummary.video.total}</span>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-3 rounded-lg bg-emerald-500/10">
                    <CheckCircle2 className="w-5 h-5 mx-auto text-emerald-400 mb-1" />
                    <p className="text-2xl font-bold text-emerald-400">{slaSummary.video.on_track}</p>
                    <p className="text-xs text-muted-foreground">On Track</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-amber-500/10">
                    <Clock className="w-5 h-5 mx-auto text-amber-400 mb-1" />
                    <p className="text-2xl font-bold text-amber-400">{slaSummary.video.warning}</p>
                    <p className="text-xs text-muted-foreground">Warning</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-rose-500/10">
                    <AlertTriangle className="w-5 h-5 mx-auto text-rose-400 mb-1" />
                    <p className="text-2xl font-bold text-rose-400">{slaSummary.video.overdue}</p>
                    <p className="text-xs text-muted-foreground">Overdue</p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Editor Productivity */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Editor Productivity
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {productivity.length === 0 ? (
            <div className="empty-state py-12">
              <Users className="empty-state-icon" />
              <p className="empty-state-title">No editors yet</p>
              <p className="empty-state-description">Add editors to see productivity stats</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Editor</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Total Assigned</TableHead>
                    <TableHead>Completed</TableHead>
                    <TableHead>In Progress</TableHead>
                    <TableHead>Completion Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productivity.map((editor) => {
                    const rate = editor.total_assigned > 0 
                      ? Math.round((editor.completed / editor.total_assigned) * 100) 
                      : 0;
                    return (
                      <TableRow key={editor.editor_id} className="table-row-hover">
                        <TableCell className="font-medium">{editor.editor_name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{roleLabels[editor.role]}</Badge>
                        </TableCell>
                        <TableCell>{editor.total_assigned}</TableCell>
                        <TableCell className="text-emerald-400">{editor.completed}</TableCell>
                        <TableCell className="text-amber-400">{editor.in_progress}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-secondary rounded-full overflow-hidden">
                              <div 
                                className={cn(
                                  'h-full rounded-full',
                                  rate >= 70 ? 'bg-emerald-500' : rate >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                                )}
                                style={{ width: `${rate}%` }}
                              />
                            </div>
                            <span className="text-sm text-muted-foreground">{rate}%</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
