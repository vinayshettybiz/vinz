import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import {
  Plus,
  Search,
  Users,
  IndianRupee,
  TrendingUp,
  Clock,
  ChevronRight,
  Calendar,
  MapPin,
  Phone,
  Mail,
  Loader2,
  Eye,
  ShieldAlert,
  AlertTriangle,
  Percent,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const LEAD_SOURCES = [
  "WedMeGood",
  "Instagram",
  "Referral",
  "Direct Call",
  "Website",
  "Other",
];

const formatCurrency = (amount) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

const Dashboard = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("closed"); // Default to Closed tab
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [summary, setSummary] = useState(null);

  const [formData, setFormData] = useState({
    customer_name: "",
    event_date: "",
    events: "",
    location: "",
    email: "",
    phone: "",
    quoted_amount: "",
    lead_source: "",
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [clientsRes, summaryRes] = await Promise.all([
        axios.get(`${API}/clients`),
        axios.get(`${API}/reports/summary`),
      ]);
      setClients(clientsRes.data);
      setSummary(summaryRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClient = async (e) => {
    e.preventDefault();
    if (!formData.customer_name || !formData.email || !formData.phone) {
      toast.error("Please fill all required fields");
      return;
    }

    setFormLoading(true);
    try {
      const payload = {
        ...formData,
        quoted_amount: parseFloat(formData.quoted_amount) || 0,
        gst_applicable_amount: 0, // GST is entered later when quote is closed
      };

      await axios.post(`${API}/clients`, payload);
      toast.success("Client created as Potential");
      setIsModalOpen(false);
      resetForm();
      fetchData();
    } catch (error) {
      console.error("Error creating client:", error);
      let message = "Failed to create client";
      if (error.response?.data?.detail) {
        const detail = error.response.data.detail;
        if (Array.isArray(detail)) {
          // Pydantic validation errors
          message = detail.map(e => e.msg || e).join(", ");
        } else if (typeof detail === 'string') {
          message = detail;
        }
      }
      toast.error(message);
    } finally {
      setFormLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      customer_name: "",
      event_date: "",
      events: "",
      location: "",
      email: "",
      phone: "",
      quoted_amount: "",
      lead_source: "",
    });
  };

  const filteredClients = clients.filter((client) => {
    const matchesSearch =
      client.customer_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      client.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      client.phone.includes(searchQuery);

    if (activeTab === "all") return matchesSearch;
    if (activeTab === "potential") return matchesSearch && client.status === "Potential";
    if (activeTab === "awaiting") return matchesSearch && client.status === "Awaiting Advance";
    if (activeTab === "closed") return matchesSearch && client.status === "Closed";
    if (activeTab === "lost") return matchesSearch && client.status === "Lost";
    return matchesSearch;
  });

  const getStatusBadge = (status) => {
    const styles = {
      "Potential": "bg-blue-50 text-blue-700 border-blue-200",
      "Awaiting Advance": "bg-amber-50 text-amber-700 border-amber-200",
      "Closed": "bg-green-50 text-green-700 border-green-200",
      "Lost": "bg-red-50 text-red-700 border-red-200",
    };
    return (
      <Badge variant="outline" className={`${styles[status] || styles["Potential"]} font-medium whitespace-nowrap`}>
        {status}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#7C9082]" />
      </div>
    );
  }

  // Admin View - View Only Dashboard
  if (isAdmin) {
    return (
      <div className="space-y-6" data-testid="admin-dashboard">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-purple-50 rounded-lg">
            <Eye className="w-5 h-5 text-purple-600" />
          </div>
          <div>
            <h1 className="font-playfair text-3xl font-semibold text-gray-800">
              Admin Dashboard
            </h1>
            <p className="text-gray-500 mt-1">
              View-only access to sales data and client balances
            </p>
          </div>
        </div>

        <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-purple-600 flex-shrink-0" />
          <p className="text-sm text-purple-700">
            As an Admin, you can view all data but cannot add or modify clients, payments, or status. 
            Use <strong>Users</strong> to manage sales agents and <strong>Reports</strong> for commission details.
          </p>
        </div>

        {/* Stats cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-4">
          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Total Clients</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {summary?.total_clients || 0}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Awaiting Advance</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {summary?.awaiting_advance_clients || 0}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Gross Revenue</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {formatCurrency(summary?.gross_revenue || 0)}
                </p>
                <p className="text-xs text-gray-400">incl. GST</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Net Revenue</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {formatCurrency(summary?.net_revenue || 0)}
                </p>
                <p className="text-xs text-gray-400">excl. GST</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Total Collection</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {formatCurrency(summary?.total_collection || 0)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center">
                <Clock className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Outstanding</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {formatCurrency(summary?.outstanding_balance || 0)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center">
                <Percent className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Commission Payable</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {formatCurrency(summary?.total_commission_payable || 0)}
                </p>
                <p className="text-xs text-gray-400">fully paid only</p>
              </div>
            </div>
          </div>
        </div>

        {/* All Clients Table (View Only) */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-100">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder="Search clients..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 bg-gray-50 border-gray-200"
                  data-testid="search-input"
                />
              </div>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="bg-gray-100">
                  <TabsTrigger value="all" data-testid="tab-all">
                    All ({clients.length})
                  </TabsTrigger>
                  <TabsTrigger value="potential" data-testid="tab-potential">
                    Potential ({summary?.potential_clients || 0})
                  </TabsTrigger>
                  <TabsTrigger value="awaiting" data-testid="tab-awaiting">
                    Awaiting ({summary?.awaiting_advance_clients || 0})
                  </TabsTrigger>
                  <TabsTrigger value="closed" data-testid="tab-closed">
                    Closed ({summary?.closed_clients || 0})
                  </TabsTrigger>
                  <TabsTrigger value="lost" data-testid="tab-lost">
                    Lost ({summary?.lost_clients || 0})
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Customer</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Phone</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Event</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Location</th>
                  <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">Quoted Amount</th>
                  {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                    <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">GST (18%)</th>
                  )}
                  {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                    <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">Received</th>
                  )}
                  {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                    <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">Balance</th>
                  )}
                  <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Agent</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Source</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={activeTab === "potential" || activeTab === "lost" ? 8 : 11} className="text-center py-12 text-gray-500">
                      No clients found
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((client) => (
                    <tr
                      key={client.id}
                      className="stagger-item hover:bg-gray-50/50 transition-colors border-b border-gray-50"
                    >
                      <td className="py-3 px-4">
                        <div>
                          <p className="font-medium text-gray-800">{client.customer_name}</p>
                          <p className="text-xs text-gray-500">{client.email}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-gray-600 text-sm">{client.phone}</td>
                      <td className="py-3 px-4">
                        <div>
                          <p className="text-gray-800">{client.events}</p>
                          <p className="text-xs text-gray-500">{client.event_date}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-gray-600 text-sm">{client.location}</td>
                      <td className="py-3 px-4 text-right font-medium text-gray-800">
                        {formatCurrency(client.quoted_amount)}
                      </td>
                      {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                        <td className="py-3 px-4 text-right text-gray-600">
                          {client.status === "Potential" || client.status === "Lost" ? "-" : formatCurrency(client.gst_amount)}
                        </td>
                      )}
                      {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                        <td className="py-3 px-4 text-right font-semibold text-green-600">
                          {client.status === "Potential" || client.status === "Lost" ? "-" : formatCurrency(client.total_payments)}
                        </td>
                      )}
                      {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                        <td className={`py-3 px-4 text-right font-medium ${
                          client.balance_amount > 0 ? "text-amber-600" : "text-green-600"
                        }`}>
                          {client.status === "Potential" || client.status === "Lost" ? "-" : formatCurrency(client.balance_amount)}
                        </td>
                      )}
                      <td className="py-3 px-4 text-gray-600">{client.sales_agent_name}</td>
                      <td className="py-3 px-4">
                        <Badge variant="secondary" className="font-normal">
                          {client.lead_source}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">{getStatusBadge(client.status)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Sales Agent View - Full Operational Access
  return (
    <div className="space-y-6" data-testid="dashboard">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-playfair text-3xl font-semibold text-gray-800">
            My Sales Dashboard
          </h1>
          <p className="text-gray-500 mt-1">
            Manage your clients and track your sales
          </p>
        </div>
        <Button
          onClick={() => setIsModalOpen(true)}
          className="bg-[#7C9082] hover:bg-[#6B7F70] text-white rounded-xl"
          data-testid="add-client-btn"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Client
        </Button>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">My Clients</p>
              <p className="text-2xl font-semibold text-gray-800">
                {summary?.total_clients || 0}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Awaiting Advance</p>
              <p className="text-2xl font-semibold text-gray-800">
                {summary?.awaiting_advance_clients || 0}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center">
              <IndianRupee className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Net Revenue</p>
              <p className="text-2xl font-semibold text-gray-800">
                {formatCurrency(summary?.net_revenue || 0)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total Collection</p>
              <p className="text-2xl font-semibold text-gray-800">
                {formatCurrency(summary?.total_collection || 0)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center">
              <Clock className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Outstanding</p>
              <p className="text-2xl font-semibold text-gray-800">
                {formatCurrency(summary?.outstanding_balance || 0)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Clients table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search clients..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-gray-50 border-gray-200"
                data-testid="search-input"
              />
            </div>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="bg-gray-100">
                <TabsTrigger value="all" data-testid="tab-all">
                  All ({clients.length})
                </TabsTrigger>
                <TabsTrigger value="potential" data-testid="tab-potential">
                  Potential ({summary?.potential_clients || 0})
                </TabsTrigger>
                <TabsTrigger value="awaiting" data-testid="tab-awaiting">
                  Awaiting ({summary?.awaiting_advance_clients || 0})
                </TabsTrigger>
                <TabsTrigger value="closed" data-testid="tab-closed">
                  Closed ({summary?.closed_clients || 0})
                </TabsTrigger>
                <TabsTrigger value="lost" data-testid="tab-lost">
                  Lost ({summary?.lost_clients || 0})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Customer</th>
                <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Phone</th>
                <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Event</th>
                <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Location</th>
                <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">Quoted Amount</th>
                {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                  <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">GST (18%)</th>
                )}
                {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                  <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">Received</th>
                )}
                {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                  <th className="text-right py-3 px-4 font-medium text-gray-500 uppercase text-xs">Balance</th>
                )}
                <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Source</th>
                <th className="text-left py-3 px-4 font-medium text-gray-500 uppercase text-xs">Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={activeTab === "potential" || activeTab === "lost" ? 8 : 11} className="text-center py-12 text-gray-500">
                    No clients found. Click &quot;Add Client&quot; to create your first lead.
                  </td>
                </tr>
              ) : (
                filteredClients.map((client) => (
                  <tr
                    key={client.id}
                    className="stagger-item hover:bg-gray-50/50 transition-colors border-b border-gray-50"
                  >
                    <td className="py-3 px-4">
                      <div>
                        <p className="font-medium text-gray-800">{client.customer_name}</p>
                        <p className="text-xs text-gray-500">{client.email}</p>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-gray-600 text-sm">{client.phone}</td>
                    <td className="py-3 px-4">
                      <div>
                        <p className="text-gray-800">{client.events}</p>
                        <p className="text-xs text-gray-500">{client.event_date}</p>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-gray-600 text-sm">{client.location}</td>
                    <td className="py-3 px-4 text-right font-medium text-gray-800">
                      {formatCurrency(client.quoted_amount)}
                      {client.quote_locked && (
                        <span className="ml-1 text-xs text-gray-400">🔒</span>
                      )}
                    </td>
                    {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                      <td className="py-3 px-4 text-right text-gray-600">
                        {client.status === "Potential" || client.status === "Lost" ? "-" : formatCurrency(client.gst_amount)}
                      </td>
                    )}
                    {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                      <td className="py-3 px-4 text-right font-semibold text-green-600">
                        {client.status === "Potential" || client.status === "Lost" ? "-" : formatCurrency(client.total_payments)}
                      </td>
                    )}
                    {(activeTab === "closed" || activeTab === "awaiting" || activeTab === "all") && (
                      <td className={`py-3 px-4 text-right font-medium ${
                        client.balance_amount > 0 ? "text-amber-600" : "text-green-600"
                      }`}>
                        {client.status === "Potential" || client.status === "Lost" ? "-" : formatCurrency(client.balance_amount)}
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <Badge variant="secondary" className="font-normal">
                        {client.lead_source}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">{getStatusBadge(client.status)}</td>
                    <td className="py-3 px-4">
                      <Link to={`/client/${client.id}`}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="hover:bg-gray-100"
                          data-testid={`view-client-${client.id}`}
                        >
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Client Modal - Creates as Potential only */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-playfair text-2xl">
              Add New Client
            </DialogTitle>
            <p className="text-sm text-gray-500 mt-1">
              New clients are created as <strong>Potential</strong>. You can update status from the client detail page.
            </p>
          </DialogHeader>

          <form onSubmit={handleCreateClient} className="space-y-6 mt-4">
            {/* Customer Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Customer Name *</Label>
                <Input
                  value={formData.customer_name}
                  onChange={(e) =>
                    setFormData({ ...formData, customer_name: e.target.value })
                  }
                  placeholder="Enter customer name"
                  data-testid="input-customer-name"
                />
              </div>
              <div className="space-y-2">
                <Label>Email *</Label>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  placeholder="customer@email.com"
                  data-testid="input-email"
                />
              </div>
              <div className="space-y-2">
                <Label>Phone *</Label>
                <Input
                  value={formData.phone}
                  onChange={(e) =>
                    setFormData({ ...formData, phone: e.target.value })
                  }
                  placeholder="+91 98765 43210"
                  data-testid="input-phone"
                />
              </div>
              <div className="space-y-2">
                <Label>Location</Label>
                <Input
                  value={formData.location}
                  onChange={(e) =>
                    setFormData({ ...formData, location: e.target.value })
                  }
                  placeholder="City / Venue"
                  data-testid="input-location"
                />
              </div>
            </div>

            {/* Event Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Event Date</Label>
                <Input
                  type="date"
                  value={formData.event_date}
                  onChange={(e) =>
                    setFormData({ ...formData, event_date: e.target.value })
                  }
                  data-testid="input-event-date"
                />
              </div>
              <div className="space-y-2">
                <Label>Events</Label>
                <Input
                  value={formData.events}
                  onChange={(e) =>
                    setFormData({ ...formData, events: e.target.value })
                  }
                  placeholder="Engagement, Wedding, Reception"
                  data-testid="input-events"
                />
              </div>
            </div>

            {/* Financial Info */}
            <div className="space-y-2">
              <Label>Quoted Amount (Pre-GST)</Label>
              <Input
                type="number"
                value={formData.quoted_amount}
                onChange={(e) =>
                  setFormData({ ...formData, quoted_amount: e.target.value })
                }
                placeholder="400000"
                data-testid="input-quoted-amount"
              />
              <p className="text-xs text-gray-500">
                GST details will be entered when closing the quote (moving to Awaiting Advance)
              </p>
            </div>

            {/* Lead Source */}
            <div className="space-y-2">
              <Label>Lead Source</Label>
              <Select
                value={formData.lead_source}
                onValueChange={(value) =>
                  setFormData({ ...formData, lead_source: value })
                }
              >
                <SelectTrigger data-testid="select-source">
                  <SelectValue placeholder="Select source" />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_SOURCES.map((source) => (
                    <SelectItem key={source} value={source}>
                      {source}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsModalOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="bg-[#7C9082] hover:bg-[#6B7F70]"
                data-testid="submit-client-btn"
              >
                {formLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Create as Potential"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Dashboard;
