import { useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { toast } from "sonner";
import {
  Users,
  Calendar,
  MapPin,
  Mail,
  Phone,
  Package,
  Search,
  Eye,
  CheckCircle,
  Loader2,
  Building,
  ChevronRight,
  FileText,
  Camera,
  Video,
  Clock,
  RefreshCw,
  CloudUpload,
  AlertCircle,
  ExternalLink,
  Zap,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CRMDashboard = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState({});
  const [syncingAll, setSyncingAll] = useState(false);
  const [clients, setClients] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClient, setSelectedClient] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  useEffect(() => {
    fetchClosedClients();
  }, []);

  const fetchClosedClients = async () => {
    try {
      const res = await axios.get(`${API}/crm/closed-clients`);
      setClients(res.data);
    } catch (error) {
      console.error("Error fetching CRM data:", error);
      toast.error("Failed to load CRM data");
    } finally {
      setLoading(false);
    }
  };

  const syncToExternalCRM = async (clientId, e) => {
    if (e) e.stopPropagation();
    setSyncing(prev => ({ ...prev, [clientId]: true }));
    try {
      await axios.post(`${API}/crm/sync/${clientId}`);
      toast.success("Client synced to external CRM successfully!");
      // Refresh data
      await fetchClosedClients();
    } catch (error) {
      console.error("Sync error:", error);
      toast.error(error.response?.data?.detail || "Failed to sync to CRM");
    } finally {
      setSyncing(prev => ({ ...prev, [clientId]: false }));
    }
  };

  const syncAllPending = async () => {
    setSyncingAll(true);
    try {
      const res = await axios.post(`${API}/crm/sync-all`);
      const { details } = res.data;
      if (details.success > 0) {
        toast.success(`Synced ${details.success} clients to external CRM!`);
      }
      if (details.failed > 0) {
        toast.error(`${details.failed} clients failed to sync`);
      }
      // Refresh data
      await fetchClosedClients();
    } catch (error) {
      console.error("Sync all error:", error);
      toast.error(error.response?.data?.detail || "Failed to sync clients");
    } finally {
      setSyncingAll(false);
    }
  };

  const filteredClients = clients.filter((client) => {
    const query = searchQuery.toLowerCase();
    return (
      client.customer_name?.toLowerCase().includes(query) ||
      client.email?.toLowerCase().includes(query) ||
      client.location?.toLowerCase().includes(query) ||
      client.phone?.includes(query)
    );
  });

  const openClientDetail = (client) => {
    setSelectedClient(client);
    setIsDetailOpen(true);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "-";
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  // Stats
  const totalClients = clients.length;
  const totalDeliverables = clients.reduce(
    (sum, c) => sum + (c.selected_deliverables?.length || 0),
    0
  );
  const upcomingEvents = clients.filter((c) => {
    if (!c.event_date) return false;
    return new Date(c.event_date) >= new Date();
  }).length;
  const pendingSyncs = clients.filter((c) => !c.crm_synced).length;
  const syncedCount = clients.filter((c) => c.crm_synced).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="crm-dashboard">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Building className="w-7 h-7 text-[#7C9082]" />
            CRM Dashboard
          </h1>
          <p className="text-gray-500 mt-1">
            All closed clients from all sales agents sync to Album SLA Tracker
          </p>
        </div>
        <div className="flex items-center gap-3">
          {pendingSyncs > 0 && isAdmin && (
            <Button
              variant="default"
              onClick={syncAllPending}
              disabled={syncingAll}
              className="bg-blue-600 hover:bg-blue-700"
              data-testid="sync-all-btn"
            >
              {syncingAll ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <Zap className="w-4 h-4 mr-2" />
              )}
              Sync All Pending ({pendingSyncs})
            </Button>
          )}
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 px-3 py-1">
            <CheckCircle className="w-4 h-4 mr-1" />
            {syncedCount}/{totalClients} Synced
          </Badge>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-gray-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{totalClients}</p>
                <p className="text-sm text-gray-500">Closed Clients</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-gray-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center">
                <Package className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{totalDeliverables}</p>
                <p className="text-sm text-gray-500">Total Deliverables</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-gray-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{upcomingEvents}</p>
                <p className="text-sm text-gray-500">Upcoming Events</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className={`border-gray-100 ${pendingSyncs > 0 ? 'bg-amber-50' : 'bg-green-50'}`}>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${pendingSyncs > 0 ? 'bg-amber-100' : 'bg-green-100'}`}>
                <CloudUpload className={`w-5 h-5 ${pendingSyncs > 0 ? 'text-amber-600' : 'text-green-600'}`} />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{syncedCount}/{totalClients}</p>
                <p className="text-sm text-gray-500">CRM Synced</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by name, email, location, or phone..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
          data-testid="crm-search-input"
        />
      </div>

      {/* Clients Table */}
      <Card className="border-gray-100">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Synced Clients</CardTitle>
          <CardDescription>
            Client details automatically synced when status changes to "Closed"
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredClients.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Users className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="font-medium">No closed clients found</p>
              <p className="text-sm mt-1">
                Clients will appear here once their status is changed to "Closed"
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50">
                    <TableHead className="font-semibold">Client</TableHead>
                    <TableHead className="font-semibold">Contact</TableHead>
                    <TableHead className="font-semibold">Event Date</TableHead>
                    <TableHead className="font-semibold">Location / Venue</TableHead>
                    <TableHead className="font-semibold text-center">Deliverables</TableHead>
                    <TableHead className="font-semibold text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClients.map((client) => (
                    <TableRow
                      key={client.id}
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() => openClientDetail(client)}
                      data-testid={`crm-client-row-${client.id}`}
                    >
                      <TableCell>
                        <div>
                          <p className="font-medium text-gray-800">
                            {client.customer_name}
                          </p>
                          <p className="text-xs text-gray-400">
                            {client.events || "Wedding"}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          {client.email && (
                            <div className="flex items-center gap-1 text-sm text-gray-600">
                              <Mail className="w-3 h-3" />
                              {client.email}
                            </div>
                          )}
                          {client.phone && (
                            <div className="flex items-center gap-1 text-sm text-gray-600">
                              <Phone className="w-3 h-3" />
                              {client.phone}
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 text-gray-700">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          {formatDate(client.event_date)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <div className="flex items-center gap-1 text-sm text-gray-700">
                            <MapPin className="w-3 h-3 text-gray-400" />
                            {client.location || "-"}
                          </div>
                          {client.venue && (
                            <p className="text-xs text-gray-500 ml-4">
                              {client.venue}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={
                            client.selected_deliverables?.length > 0
                              ? "bg-purple-50 text-purple-700 border-purple-200"
                              : "bg-gray-50 text-gray-500 border-gray-200"
                          }
                        >
                          <Package className="w-3 h-3 mr-1" />
                          {client.selected_deliverables?.length || 0} items
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-2">
                          {client.crm_synced ? (
                            <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Synced
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                              <AlertCircle className="w-3 h-3 mr-1" />
                              Pending
                            </Badge>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => syncToExternalCRM(client.id, e)}
                            disabled={syncing[client.id]}
                            className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                            data-testid={`sync-client-${client.id}`}
                          >
                            {syncing[client.id] ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <RefreshCw className="w-4 h-4" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              openClientDetail(client);
                            }}
                            data-testid={`view-client-${client.id}`}
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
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

      {/* External CRM Link */}
      <div className="flex items-center justify-center">
        <a
          href="https://album-sla-track.preview.emergentagent.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700 hover:underline"
        >
          <ExternalLink className="w-4 h-4" />
          Open Album SLA Tracker (External CRM)
        </a>
      </div>

      {/* Client Detail Modal */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Users className="w-5 h-5 text-[#7C9082]" />
              {selectedClient?.customer_name}
            </DialogTitle>
          </DialogHeader>

          {selectedClient && (
            <div className="space-y-6 mt-4">
              {/* Client Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-3">
                  <h3 className="font-semibold text-gray-700 flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    Client Details
                  </h3>
                  <div className="space-y-2 pl-6">
                    <div className="flex items-center gap-2 text-sm">
                      <Mail className="w-4 h-4 text-gray-400" />
                      <span className="text-gray-600">
                        {selectedClient.email || "No email"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Phone className="w-4 h-4 text-gray-400" />
                      <span className="text-gray-600">
                        {selectedClient.phone || "No phone"}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="space-y-3">
                  <h3 className="font-semibold text-gray-700 flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    Event Details
                  </h3>
                  <div className="space-y-2 pl-6">
                    <div className="flex items-center gap-2 text-sm">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span className="text-gray-600">
                        {formatDate(selectedClient.event_date)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <MapPin className="w-4 h-4 text-gray-400" />
                      <span className="text-gray-600">
                        {selectedClient.location || "No location"}
                      </span>
                    </div>
                    {selectedClient.venue && (
                      <div className="flex items-center gap-2 text-sm">
                        <Building className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-600">{selectedClient.venue}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Deliverables */}
              <div className="space-y-3">
                <h3 className="font-semibold text-gray-700 flex items-center gap-2">
                  <Package className="w-4 h-4" />
                  Selected Deliverables
                  {selectedClient.selected_deliverables?.length > 0 && (
                    <Badge variant="outline" className="bg-purple-50 text-purple-700 ml-2">
                      {selectedClient.selected_deliverables.length} items
                    </Badge>
                  )}
                </h3>

                {selectedClient.selected_deliverables?.length > 0 ? (
                  <div className="space-y-2 pl-2">
                    {selectedClient.selected_deliverables.map((deliverable, idx) => {
                      const isCustom = deliverable.id?.startsWith("custom_");
                      return (
                        <div
                          key={deliverable.id || idx}
                          className={`p-3 rounded-lg border ${
                            isCustom
                              ? "bg-amber-50 border-amber-200"
                              : "bg-purple-50 border-purple-200"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <CheckCircle
                              className={`w-4 h-4 ${
                                isCustom ? "text-amber-600" : "text-purple-600"
                              }`}
                            />
                            <span
                              className={`font-medium ${
                                isCustom ? "text-amber-800" : "text-purple-800"
                              }`}
                            >
                              {deliverable.name}
                            </span>
                            {isCustom && (
                              <Badge
                                variant="outline"
                                className="bg-amber-100 text-amber-700 text-xs"
                              >
                                Custom
                              </Badge>
                            )}
                          </div>
                          {deliverable.description && (
                            <p
                              className={`text-sm mt-1 ml-6 ${
                                isCustom ? "text-amber-600" : "text-purple-600"
                              }`}
                            >
                              {deliverable.description}
                            </p>
                          )}
                          {deliverable.fields &&
                            Object.keys(deliverable.fields).length > 0 && (
                              <div className="mt-2 ml-6 flex flex-wrap gap-2">
                                {Object.entries(deliverable.fields).map(
                                  ([key, value]) => {
                                    if (!value) return null;
                                    const label = key
                                      .replace(/_/g, " ")
                                      .replace(/\b\w/g, (l) => l.toUpperCase());
                                    return (
                                      <Badge
                                        key={key}
                                        variant="outline"
                                        className="bg-white text-gray-700 border-gray-300 text-xs"
                                      >
                                        {label}: {value}
                                      </Badge>
                                    );
                                  }
                                )}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 bg-gray-50 rounded-lg text-center text-gray-500">
                    <Package className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                    <p>No deliverables selected</p>
                  </div>
                )}
              </div>

              {/* Synced timestamp */}
              <div className="pt-4 border-t border-gray-100 text-sm text-gray-400 flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Synced when client status changed to Closed
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CRMDashboard;
