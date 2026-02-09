import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { clientAPI } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Checkbox } from '../components/ui/checkbox';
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
import { Plus, Search, Pencil, Trash2, Eye, Link2, Copy, Check, Upload, FileSpreadsheet, AlertCircle } from 'lucide-react';
import { formatDate, statusLabels, eventTypes, cn } from '../lib/utils';
import { toast } from 'sonner';
import { DatePicker } from '../components/ui/date-picker';
import { Textarea } from '../components/ui/textarea';

const initialClientState = {
  name: '',
  wedding_date: '',
  event_type: 'Wedding',
  phone: '',
  email: '',
  sales_person: '',
  package_type: '',
  deliverables: {
    candid_photos: false,
    candid_film: false,
    reels: false,
    albums: false,
  },
  notes: '',
};

export default function ClientsPage() {
  const { isManager, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showDialog, setShowDialog] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [formData, setFormData] = useState(initialClientState);
  const [saving, setSaving] = useState(false);
  
  // Sales Integration state
  const [showIntegrationDialog, setShowIntegrationDialog] = useState(false);
  const [integrationConfig, setIntegrationConfig] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  
  // Bulk Import state
  const [showBulkImportDialog, setShowBulkImportDialog] = useState(false);
  const [bulkImportData, setBulkImportData] = useState('');
  const [bulkImportParsed, setBulkImportParsed] = useState([]);
  const [bulkImportResult, setBulkImportResult] = useState(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    fetchClients();
  }, []);

  const fetchClients = async () => {
    try {
      const response = await clientAPI.getAll();
      setClients(response.data);
    } catch (error) {
      toast.error('Failed to load clients');
    } finally {
      setLoading(false);
    }
  };

  const fetchIntegrationConfig = async () => {
    try {
      const response = await clientAPI.getImportConfig();
      setIntegrationConfig(response.data);
      setShowIntegrationDialog(true);
    } catch (error) {
      toast.error('Failed to load integration config');
    }
  };

  const copyToClipboard = async (text, field) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopiedField(null), 2000);
    } catch (error) {
      toast.error('Failed to copy');
    }
  };

  // Parse pasted data from Excel (tab-separated)
  const parseBulkImportData = (text) => {
    const lines = text.trim().split('\n');
    const parsed = [];
    
    for (const line of lines) {
      const cols = line.split('\t');
      if (cols.length >= 1 && cols[0].trim()) {
        parsed.push({
          client_name: cols[0]?.trim() || '',
          wedding_date: cols[1]?.trim() || '',
          cp_status: cols[2]?.trim() || '',  // CP status
          cv_status: cols[3]?.trim() || '',  // CV status
          cp_deadline: cols[4]?.trim() || '',
          cv_deadline: cols[5]?.trim() || '',
          tp_status: cols[6]?.trim() || '',  // TP
          tv_status: cols[7]?.trim() || '',  // TV
          album_status: cols[8]?.trim() || '',
          editor: cols[9]?.trim() || '',
          remarks: cols[10]?.trim() || '',
        });
      }
    }
    return parsed;
  };

  const handleBulkImportPaste = (e) => {
    const text = e.target.value;
    setBulkImportData(text);
    if (text.trim()) {
      const parsed = parseBulkImportData(text);
      setBulkImportParsed(parsed);
    } else {
      setBulkImportParsed([]);
    }
  };

  const handleBulkImport = async () => {
    if (bulkImportParsed.length === 0) {
      toast.error('No data to import');
      return;
    }
    
    setImporting(true);
    try {
      const response = await clientAPI.bulkImport({ rows: bulkImportParsed });
      setBulkImportResult(response.data);
      if (response.data.imported_count > 0) {
        toast.success(`Successfully imported ${response.data.imported_count} clients`);
        fetchClients();
      }
    } catch (error) {
      toast.error('Failed to import data');
    } finally {
      setImporting(false);
    }
  };

  const resetBulkImport = () => {
    setBulkImportData('');
    setBulkImportParsed([]);
    setBulkImportResult(null);
  };

  const handleOpenDialog = (client = null) => {
    if (client) {
      setEditingClient(client);
      setFormData(client);
    } else {
      setEditingClient(null);
      setFormData(initialClientState);
    }
    setShowDialog(true);
  };

  const handleCloseDialog = () => {
    setShowDialog(false);
    setEditingClient(null);
    setFormData(initialClientState);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      if (editingClient) {
        await clientAPI.update(editingClient.id, formData);
        toast.success('Client updated successfully');
      } else {
        await clientAPI.create(formData);
        toast.success('Client created successfully');
      }
      handleCloseDialog();
      fetchClients();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to save client');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this client? This will also delete all related tasks and records.')) {
      return;
    }

    try {
      await clientAPI.delete(id);
      toast.success('Client deleted');
      fetchClients();
    } catch (error) {
      toast.error('Failed to delete client');
    }
  };

  const filteredClients = clients.filter(
    (client) =>
      client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      client.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      client.phone.includes(searchTerm)
  );

  const getStatusBadge = (status) => {
    const colorMap = {
      shoot_completed: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
      post_production: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
      partially_delivered: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
      fully_delivered: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
      closed: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/20',
    };
    return (
      <Badge variant="outline" className={cn('text-xs', colorMap[status])}>
        {statusLabels[status] || status}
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
    <div className="space-y-6 animate-fade-in" data-testid="clients-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-description">Manage your client records</p>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin() && (
            <>
              <Button 
                variant="outline" 
                onClick={() => { resetBulkImport(); setShowBulkImportDialog(true); }}
                data-testid="bulk-import-btn"
              >
                <Upload className="w-4 h-4 mr-2" />
                Bulk Import
              </Button>
              <Button 
                variant="outline" 
                onClick={fetchIntegrationConfig}
                data-testid="sales-integration-btn"
              >
                <Link2 className="w-4 h-4 mr-2" />
                Sales Integration
              </Button>
            </>
          )}
          {isManager() && (
            <Button onClick={() => handleOpenDialog()} className="btn-glow" data-testid="add-client-btn">
              <Plus className="w-4 h-4 mr-2" />
              Add Client
            </Button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search clients..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10 bg-secondary/50"
          data-testid="search-clients-input"
        />
      </div>

      {/* Clients Table */}
      <Card>
        <CardContent className="p-0">
          {filteredClients.length === 0 ? (
            <div className="empty-state py-16">
              <p className="empty-state-title">No clients found</p>
              <p className="empty-state-description">
                {searchTerm ? 'Try a different search term' : 'Add your first client to get started'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Wedding Date</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Package</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClients.map((client) => (
                    <TableRow key={client.id} className="table-row-hover" data-testid={`client-row-${client.id}`}>
                      <TableCell className="font-medium">
                        {client.name}
                        {client.event_type && (
                          <p className="text-xs text-muted-foreground">{client.event_type}</p>
                        )}
                      </TableCell>
                      <TableCell>{formatDate(client.wedding_date)}</TableCell>
                      <TableCell className="text-muted-foreground">{client.location || '-'}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <p>{client.phone}</p>
                          <p className="text-muted-foreground text-xs">{client.email}</p>
                        </div>
                      </TableCell>
                      <TableCell>{client.package_type || '-'}</TableCell>
                      <TableCell>
                        {client.source_id ? (
                          <Badge className="bg-blue-500/15 text-blue-400 border-blue-500/20 text-xs">Sales</Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs">Manual</Badge>
                        )}
                      </TableCell>
                      <TableCell>{getStatusBadge(client.status)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => navigate(`/clients/${client.id}`)}
                            data-testid={`view-client-${client.id}`}
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          {isManager() && !client.source_id && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleOpenDialog(client)}
                                data-testid={`edit-client-${client.id}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                              {isAdmin() && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleDelete(client.id)}
                                  className="text-destructive hover:text-destructive"
                                  data-testid={`delete-client-${client.id}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingClient ? 'Edit Client' : 'Add New Client'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Client Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  data-testid="client-name-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wedding_date">Wedding Date *</Label>
                <DatePicker
                  id="wedding_date"
                  value={formData.wedding_date}
                  onChange={(date) => setFormData({ ...formData, wedding_date: date })}
                  placeholder="Select wedding date"
                  data-testid="client-wedding-date-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="event_type">Event Type</Label>
                <Select
                  value={formData.event_type}
                  onValueChange={(value) => setFormData({ ...formData, event_type: value })}
                >
                  <SelectTrigger data-testid="client-event-type-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {eventTypes.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone *</Label>
                <Input
                  id="phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  required
                  data-testid="client-phone-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  data-testid="client-email-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sales_person">Sales Person</Label>
                <Input
                  id="sales_person"
                  value={formData.sales_person}
                  onChange={(e) => setFormData({ ...formData, sales_person: e.target.value })}
                  data-testid="client-sales-person-input"
                />
              </div>
              <div className="col-span-2 space-y-2">
                <Label htmlFor="package_type">Package Type</Label>
                <Input
                  id="package_type"
                  value={formData.package_type}
                  onChange={(e) => setFormData({ ...formData, package_type: e.target.value })}
                  placeholder="e.g., Premium, Gold, Silver"
                  data-testid="client-package-input"
                />
              </div>
            </div>

            {/* Deliverables */}
            <div className="space-y-3">
              <Label>Deliverables Included</Label>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { key: 'candid_photos', label: 'Candid Photos' },
                  { key: 'candid_film', label: 'Candid Film' },
                  { key: 'reels', label: 'Reels' },
                  { key: 'albums', label: 'Albums' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center space-x-2">
                    <Checkbox
                      id={item.key}
                      checked={formData.deliverables[item.key]}
                      onCheckedChange={(checked) =>
                        setFormData({
                          ...formData,
                          deliverables: { ...formData.deliverables, [item.key]: checked },
                        })
                      }
                      data-testid={`deliverable-${item.key}`}
                    />
                    <Label htmlFor={item.key} className="text-sm font-normal">
                      {item.label}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* Status (only for editing) */}
            {editingClient && (
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={formData.status}
                  onValueChange={(value) => setFormData({ ...formData, status: value })}
                >
                  <SelectTrigger data-testid="client-status-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['shoot_completed', 'post_production', 'partially_delivered', 'fully_delivered', 'closed'].map(
                      (status) => (
                        <SelectItem key={status} value={status}>
                          {statusLabels[status]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleCloseDialog}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} data-testid="save-client-btn">
                {saving ? 'Saving...' : editingClient ? 'Update Client' : 'Create Client'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Sales Integration Dialog */}
      <Dialog open={showIntegrationDialog} onOpenChange={setShowIntegrationDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="w-5 h-5 text-primary" />
              Sales Dashboard Integration
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6">
            <p className="text-sm text-muted-foreground">
              Use these credentials to configure your Sales Dashboard to automatically sync client data to this CRM.
            </p>

            {integrationConfig && (
              <div className="space-y-4">
                {/* API Endpoint */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">API Endpoint</Label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 p-3 bg-secondary rounded-md text-sm font-mono break-all">
                      {window.location.origin}/api/clients/import
                    </code>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(`${window.location.origin}/api/clients/import`, 'endpoint')}
                    >
                      {copiedField === 'endpoint' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>

                {/* API Key */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">API Key (X-API-Key Header)</Label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 p-3 bg-secondary rounded-md text-sm font-mono break-all">
                      {integrationConfig.api_key}
                    </code>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(integrationConfig.api_key, 'apikey')}
                    >
                      {copiedField === 'apikey' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>

                {/* Method */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">HTTP Method</Label>
                  <code className="block p-3 bg-secondary rounded-md text-sm font-mono">
                    POST
                  </code>
                </div>

                {/* Sample Payload */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Sample Request Payload</Label>
                  <pre className="p-3 bg-secondary rounded-md text-xs font-mono overflow-x-auto max-h-48">
{`{
  "client_id": "SALES-001",
  "customer_name": "John & Jane",
  "event_date": "2026-03-15",
  "events": "Wedding",
  "phone": "9876543210",
  "email": "john@example.com",
  "location": "Mumbai",
  "sales_agent_name": "Amit",
  "status": "Confirmed",
  "payment_pending": true,
  "services_offered": [
    {"service_name": "Candid Photography"},
    {"service_name": "Candid Film"},
    {"service_name": "Premium Album"}
  ]
}`}
                  </pre>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => copyToClipboard(JSON.stringify({
                      client_id: "SALES-001",
                      customer_name: "John & Jane",
                      event_date: "2026-03-15",
                      events: "Wedding",
                      phone: "9876543210",
                      email: "john@example.com",
                      location: "Mumbai",
                      sales_agent_name: "Amit",
                      status: "Confirmed",
                      payment_pending: true,
                      services_offered: [
                        {service_name: "Candid Photography"},
                        {service_name: "Candid Film"},
                        {service_name: "Premium Album"}
                      ]
                    }, null, 2), 'payload')}
                  >
                    {copiedField === 'payload' ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
                    Copy Sample Payload
                  </Button>
                </div>

                <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                  <p className="text-sm text-amber-400">
                    <strong>Note:</strong> When a client is synced, the system automatically creates an HDD record and determines deliverables based on services offered.
                  </p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowIntegrationDialog(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Import Dialog */}
      <Dialog open={showBulkImportDialog} onOpenChange={setShowBulkImportDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
              Bulk Import from Excel
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            {!bulkImportResult ? (
              <>
                <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                  <p className="text-sm text-blue-400">
                    <strong>Instructions:</strong> Copy rows from your Excel file and paste below. 
                    Expected columns (tab-separated):
                  </p>
                  <code className="block mt-2 text-xs text-muted-foreground">
                    Client Name | Date | CP Status | CV Status | CP Deadline | CV Deadline | TP | TV | Album | Editor | Remarks
                  </code>
                </div>

                <div className="space-y-2">
                  <Label>Paste Excel Data</Label>
                  <Textarea
                    placeholder="Paste your Excel data here (Ctrl+V)..."
                    value={bulkImportData}
                    onChange={handleBulkImportPaste}
                    className="min-h-[150px] font-mono text-sm"
                    data-testid="bulk-import-textarea"
                  />
                </div>

                {bulkImportParsed.length > 0 && (
                  <div className="space-y-2">
                    <Label>Preview ({bulkImportParsed.length} rows)</Label>
                    <div className="max-h-[300px] overflow-auto border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">Client Name</TableHead>
                            <TableHead className="text-xs">Date</TableHead>
                            <TableHead className="text-xs">CP Status</TableHead>
                            <TableHead className="text-xs">CV Status</TableHead>
                            <TableHead className="text-xs">Album</TableHead>
                            <TableHead className="text-xs">Editor</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {bulkImportParsed.slice(0, 10).map((row, idx) => (
                            <TableRow key={idx}>
                              <TableCell className="text-xs">{row.client_name}</TableCell>
                              <TableCell className="text-xs">{row.wedding_date || '-'}</TableCell>
                              <TableCell className="text-xs">{row.cp_status || '-'}</TableCell>
                              <TableCell className="text-xs">{row.cv_status || '-'}</TableCell>
                              <TableCell className="text-xs">{row.album_status || '-'}</TableCell>
                              <TableCell className="text-xs">{row.editor || '-'}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      {bulkImportParsed.length > 10 && (
                        <p className="text-xs text-muted-foreground p-2 text-center">
                          ... and {bulkImportParsed.length - 10} more rows
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <div className={cn(
                  "p-4 rounded-lg border",
                  bulkImportResult.imported_count > 0 
                    ? "bg-emerald-500/10 border-emerald-500/20" 
                    : "bg-amber-500/10 border-amber-500/20"
                )}>
                  <p className="font-medium">
                    {bulkImportResult.imported_count > 0 
                      ? `✅ Successfully imported ${bulkImportResult.imported_count} clients`
                      : '⚠️ No clients were imported'}
                  </p>
                </div>

                {bulkImportResult.imported_clients?.length > 0 && (
                  <div className="space-y-2">
                    <Label>Imported Clients</Label>
                    <div className="max-h-[150px] overflow-auto p-3 bg-secondary rounded-lg">
                      {bulkImportResult.imported_clients.map((name, idx) => (
                        <Badge key={idx} variant="secondary" className="mr-1 mb-1">{name}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {bulkImportResult.errors?.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-amber-400 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4" />
                      Errors ({bulkImportResult.errors.length})
                    </Label>
                    <div className="max-h-[150px] overflow-auto p-3 bg-secondary rounded-lg">
                      {bulkImportResult.errors.map((err, idx) => (
                        <p key={idx} className="text-xs text-muted-foreground">{err}</p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            {!bulkImportResult ? (
              <>
                <Button variant="outline" onClick={() => setShowBulkImportDialog(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleBulkImport} 
                  disabled={bulkImportParsed.length === 0 || importing}
                  data-testid="confirm-bulk-import-btn"
                >
                  {importing ? 'Importing...' : `Import ${bulkImportParsed.length} Clients`}
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={resetBulkImport}>
                  Import More
                </Button>
                <Button onClick={() => setShowBulkImportDialog(false)}>
                  Done
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
