import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Badge } from "../components/ui/badge";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  IndianRupee,
  TrendingUp,
  Users,
  Receipt,
  Loader2,
  Calendar,
  Wallet,
  ArrowUpRight,
  CreditCard,
  Percent,
  AlertCircle,
  Filter,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const COLORS = ["#7C9082", "#E09F7D", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6"];

const formatCurrency = (amount) => {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(1)}Cr`;
  } else if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1)}L`;
  } else if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(0)}K`;
  }
  return `₹${amount}`;
};

const formatFullCurrency = (amount) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
};

const MONTHS = [
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => ({
  value: String(currentYear - 2 + i),
  label: String(currentYear - 2 + i),
}));

const Reports = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "admin";
  
  const [loading, setLoading] = useState(true);
  const [widgets, setWidgets] = useState(null);
  const [eventSales, setEventSales] = useState(null);
  const [cashFlow, setCashFlow] = useState(null);
  const [advances, setAdvances] = useState(null);
  const [agentPerformance, setAgentPerformance] = useState([]);
  const [commissionSummary, setCommissionSummary] = useState(null);
  const [users, setUsers] = useState([]);
  
  // Filters
  const [eventYearFilter, setEventYearFilter] = useState(String(currentYear));
  const [eventMonthFilter, setEventMonthFilter] = useState("");
  const [paymentMonthFilter, setPaymentMonthFilter] = useState(String(new Date().getMonth() + 1));
  const [paymentYearFilter, setPaymentYearFilter] = useState(String(currentYear));
  const [agentFilter, setAgentFilter] = useState("");

  useEffect(() => {
    if (!isAdmin) {
      toast.error("Access denied - Admin only");
      navigate("/");
      return;
    }
    fetchInitialData();
  }, [isAdmin, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchEventSales();
    }
  }, [eventYearFilter, eventMonthFilter, agentFilter]);

  useEffect(() => {
    if (isAdmin) {
      fetchCashFlow();
      fetchAdvances();
    }
  }, [paymentYearFilter, paymentMonthFilter, agentFilter]);

  const fetchInitialData = async () => {
    try {
      const [widgetsRes, usersRes, agentRes, commissionRes] = await Promise.all([
        axios.get(`${API}/reports/dashboard-widgets`),
        axios.get(`${API}/users`),
        axios.get(`${API}/reports/agent-performance`),
        axios.get(`${API}/reports/commission-summary`),
      ]);
      setWidgets(widgetsRes.data);
      setUsers(usersRes.data.filter(u => u.role === "sales_agent"));
      setAgentPerformance(agentRes.data);
      setCommissionSummary(commissionRes.data);
      
      // Fetch initial filtered data
      await Promise.all([fetchEventSales(), fetchCashFlow(), fetchAdvances()]);
    } catch (error) {
      console.error("Error fetching reports:", error);
      if (error.response?.status === 403) {
        toast.error("Access denied");
        navigate("/");
      } else {
        toast.error("Failed to load reports");
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchEventSales = async () => {
    try {
      const params = new URLSearchParams();
      if (eventYearFilter) params.append("year", eventYearFilter);
      if (eventMonthFilter) params.append("month", eventMonthFilter);
      if (agentFilter) params.append("agent_id", agentFilter);
      
      const res = await axios.get(`${API}/reports/event-sales?${params.toString()}`);
      setEventSales(res.data);
    } catch (error) {
      console.error("Error fetching event sales:", error);
    }
  };

  const fetchCashFlow = async () => {
    try {
      const params = new URLSearchParams();
      if (paymentYearFilter) params.append("year", paymentYearFilter);
      if (paymentMonthFilter) params.append("month", paymentMonthFilter);
      if (agentFilter) params.append("agent_id", agentFilter);
      
      const res = await axios.get(`${API}/reports/cash-flow?${params.toString()}`);
      setCashFlow(res.data);
    } catch (error) {
      console.error("Error fetching cash flow:", error);
    }
  };

  const fetchAdvances = async () => {
    try {
      const params = new URLSearchParams();
      if (paymentYearFilter) params.append("year", paymentYearFilter);
      if (paymentMonthFilter) params.append("month", paymentMonthFilter);
      if (agentFilter) params.append("agent_id", agentFilter);
      
      const res = await axios.get(`${API}/reports/advances?${params.toString()}`);
      setAdvances(res.data);
    } catch (error) {
      console.error("Error fetching advances:", error);
    }
  };

  if (!isAdmin) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#7C9082]" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="reports-page">
      {/* Header */}
      <div>
        <h1 className="font-playfair text-3xl font-semibold text-gray-800">
          Reports & Analytics
        </h1>
        <p className="text-gray-500 mt-1">
          Company-wide performance, sales, and cash flow reports (Admin Only)
        </p>
      </div>

      {/* Important Notice */}
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-700">
          <strong>Sales ≠ Cash Received</strong>
          <p className="mt-1">
            <strong>Event-Based Sales:</strong> Revenue calculated by Event Date (when the event happens).<br />
            <strong>Cash Flow:</strong> Money received by Payment Date (when payment is made).
          </p>
        </div>
      </div>

      {/* Summary Widgets */}
      {widgets && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Event-Based Sales Widgets */}
          <Card className="border-gray-100 bg-gradient-to-br from-green-50 to-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="w-4 h-4 text-green-600" />
                Event-Based Sales
              </CardTitle>
              <CardDescription>Sales by Event Date</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 bg-white rounded-lg border border-green-100">
                  <p className="text-xs text-gray-500 uppercase">Year {widgets.event_based_widgets?.current_year?.year}</p>
                  <p className="text-xl font-bold text-gray-800">
                    {formatFullCurrency(widgets.event_based_widgets?.current_year?.net_sales)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    GST: {formatFullCurrency(widgets.event_based_widgets?.current_year?.gst_collected)}
                  </p>
                  <p className="text-xs text-green-600">{widgets.event_based_widgets?.current_year?.deals_count} deals</p>
                </div>
                <div className="p-3 bg-white rounded-lg border border-green-100">
                  <p className="text-xs text-gray-500 uppercase">{widgets.event_based_widgets?.current_month?.month_name}</p>
                  <p className="text-xl font-bold text-gray-800">
                    {formatFullCurrency(widgets.event_based_widgets?.current_month?.net_sales)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    GST: {formatFullCurrency(widgets.event_based_widgets?.current_month?.gst_collected)}
                  </p>
                  <p className="text-xs text-green-600">{widgets.event_based_widgets?.current_month?.deals_count} deals</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Cash Flow Widgets */}
          <Card className="border-gray-100 bg-gradient-to-br from-blue-50 to-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-600" />
                Cash Flow (Payments Received)
              </CardTitle>
              <CardDescription>Money received by Payment Date</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 bg-white rounded-lg border border-blue-100">
                  <p className="text-xs text-gray-500 uppercase">{widgets.cash_flow_widgets?.current_month?.month_name}</p>
                  <p className="text-xl font-bold text-gray-800">
                    {formatFullCurrency(widgets.cash_flow_widgets?.current_month?.total_received)}
                  </p>
                  <p className="text-xs text-blue-600">Total Cash Received</p>
                </div>
                <div className="p-3 bg-white rounded-lg border border-blue-100">
                  <p className="text-xs text-gray-500 uppercase">Advances This Month</p>
                  <p className="text-xl font-bold text-gray-800">
                    {formatFullCurrency(widgets.cash_flow_widgets?.current_month?.advances_received)}
                  </p>
                  <p className="text-xs text-blue-600">{widgets.cash_flow_widgets?.current_month?.advances_count} advances</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Outstanding Balance */}
      {widgets && (
        <Card className="border-gray-100 bg-gradient-to-br from-amber-50 to-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center">
                  <IndianRupee className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Outstanding Balance (Company-wide)</p>
                  <p className="text-2xl font-bold text-gray-800">
                    {formatFullCurrency(widgets.outstanding_widget?.total_outstanding)}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-500">Active Clients</p>
                <p className="text-xl font-semibold text-amber-600">{widgets.outstanding_widget?.active_clients}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Report Tabs */}
      <Tabs defaultValue="event-sales" className="space-y-6">
        <TabsList className="bg-gray-100">
          <TabsTrigger value="event-sales" data-testid="tab-event-sales">
            Event-Based Sales
          </TabsTrigger>
          <TabsTrigger value="cash-flow" data-testid="tab-cash-flow">
            Cash Flow
          </TabsTrigger>
          <TabsTrigger value="advances" data-testid="tab-advances">
            Advance Tracking
          </TabsTrigger>
          <TabsTrigger value="agents" data-testid="tab-agents">
            Agent Performance
          </TabsTrigger>
          <TabsTrigger value="commission" data-testid="tab-commission">
            Commission Report
          </TabsTrigger>
        </TabsList>

        {/* Event-Based Sales Tab */}
        <TabsContent value="event-sales">
          <Card className="border-gray-100">
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-green-600" />
                    Event-Based Sales Report
                  </CardTitle>
                  <CardDescription>
                    Sales calculated by Event Date (when the event happens)
                  </CardDescription>
                </div>
                
                {/* Filters */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-400" />
                    <Select value={eventYearFilter} onValueChange={setEventYearFilter}>
                      <SelectTrigger className="w-28">
                        <SelectValue placeholder="Year" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Years</SelectItem>
                        {YEARS.map(y => (
                          <SelectItem key={y.value} value={y.value}>{y.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Select value={eventMonthFilter} onValueChange={setEventMonthFilter}>
                    <SelectTrigger className="w-32">
                      <SelectValue placeholder="All Months" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Months</SelectItem>
                      {MONTHS.map(m => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={agentFilter} onValueChange={setAgentFilter}>
                    <SelectTrigger className="w-36">
                      <SelectValue placeholder="All Agents" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Agents</SelectItem>
                      {users.map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Totals */}
              {eventSales && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                  <div className="p-4 bg-green-50 rounded-xl border border-green-100">
                    <p className="text-xs text-green-600 font-medium uppercase">Net Sales</p>
                    <p className="text-2xl font-bold text-green-700">{formatFullCurrency(eventSales.totals?.net_sales)}</p>
                    <p className="text-xs text-green-600 mt-1">(Excluding GST)</p>
                  </div>
                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-100">
                    <p className="text-xs text-amber-600 font-medium uppercase">GST Collected</p>
                    <p className="text-2xl font-bold text-amber-700">{formatFullCurrency(eventSales.totals?.gst_collected)}</p>
                    <p className="text-xs text-amber-600 mt-1">(Liability)</p>
                  </div>
                  <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                    <p className="text-xs text-blue-600 font-medium uppercase">Gross Sales</p>
                    <p className="text-2xl font-bold text-blue-700">{formatFullCurrency(eventSales.totals?.gross_sales)}</p>
                    <p className="text-xs text-blue-600 mt-1">(Including GST)</p>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
                    <p className="text-xs text-purple-600 font-medium uppercase">Total Deals</p>
                    <p className="text-2xl font-bold text-purple-700">{eventSales.totals?.total_deals}</p>
                    <p className="text-xs text-purple-600 mt-1">Closed Clients</p>
                  </div>
                </div>
              )}

              {/* Monthly Chart */}
              {eventSales?.monthly_breakdown?.length > 0 ? (
                <div className="h-80 mb-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={eventSales.monthly_breakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month_name" tick={{ fill: "#6B7280", fontSize: 11 }} angle={-45} textAnchor="end" height={80} />
                      <YAxis tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                      <Tooltip
                        formatter={(value, name) => [formatFullCurrency(value), name === "net_sales" ? "Net Sales" : name === "gst_collected" ? "GST" : "Gross"]}
                        contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }}
                      />
                      <Legend />
                      <Bar dataKey="net_sales" name="Net Sales" fill="#7C9082" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="gst_collected" name="GST Collected" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-40 flex items-center justify-center text-gray-500">
                  No event-based sales data for selected filters
                </div>
              )}

              {/* Clients Table */}
              {eventSales?.clients?.length > 0 && (
                <div className="mt-6">
                  <h4 className="font-medium text-gray-700 mb-3">Clients by Event Date</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100">
                          <th className="text-left py-3 px-3 font-medium text-gray-500">Client</th>
                          <th className="text-left py-3 px-3 font-medium text-gray-500">Event Month</th>
                          <th className="text-right py-3 px-3 font-medium text-gray-500">Project Value</th>
                          <th className="text-right py-3 px-3 font-medium text-gray-500">Add-ons</th>
                          <th className="text-right py-3 px-3 font-medium text-gray-500">GST</th>
                          <th className="text-right py-3 px-3 font-medium text-gray-500">Net Value</th>
                          <th className="text-left py-3 px-3 font-medium text-gray-500">Agent</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eventSales.clients.map((c, idx) => (
                          <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50/50">
                            <td className="py-3 px-3 font-medium text-gray-800">{c.client_name}</td>
                            <td className="py-3 px-3 text-gray-600">{c.event_month}</td>
                            <td className="py-3 px-3 text-right text-gray-800">{formatFullCurrency(c.quoted_amount)}</td>
                            <td className="py-3 px-3 text-right text-gray-600">{formatFullCurrency(c.addons_total)}</td>
                            <td className="py-3 px-3 text-right text-amber-600">{formatFullCurrency(c.gst_collected)}</td>
                            <td className="py-3 px-3 text-right font-semibold text-green-600">{formatFullCurrency(c.net_value)}</td>
                            <td className="py-3 px-3 text-gray-600">{c.sales_agent}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Cash Flow Tab */}
        <TabsContent value="cash-flow">
          <Card className="border-gray-100">
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Wallet className="w-5 h-5 text-blue-600" />
                    Cash Flow Report
                  </CardTitle>
                  <CardDescription>
                    Money received by Payment Date (when payment is made)
                  </CardDescription>
                </div>
                
                {/* Filters */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-400" />
                    <Select value={paymentYearFilter} onValueChange={setPaymentYearFilter}>
                      <SelectTrigger className="w-28">
                        <SelectValue placeholder="Year" />
                      </SelectTrigger>
                      <SelectContent>
                        {YEARS.map(y => (
                          <SelectItem key={y.value} value={y.value}>{y.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Select value={paymentMonthFilter} onValueChange={setPaymentMonthFilter}>
                    <SelectTrigger className="w-32">
                      <SelectValue placeholder="Month" />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTHS.map(m => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={agentFilter} onValueChange={setAgentFilter}>
                    <SelectTrigger className="w-36">
                      <SelectValue placeholder="All Agents" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Agents</SelectItem>
                      {users.map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Current Month Summary */}
              {cashFlow && (
                <>
                  <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 mb-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold text-blue-800">
                        {cashFlow.current_month?.month_name} Cash Inflow
                      </h3>
                      <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-200">
                        Payment Date Based
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="p-3 bg-white rounded-lg">
                        <p className="text-xs text-gray-500 uppercase">Advances</p>
                        <p className="text-xl font-bold text-green-600">
                          {formatFullCurrency(cashFlow.current_month_breakdown?.advances)}
                        </p>
                      </div>
                      <div className="p-3 bg-white rounded-lg">
                        <p className="text-xs text-gray-500 uppercase">2nd Payments</p>
                        <p className="text-xl font-bold text-blue-600">
                          {formatFullCurrency(cashFlow.current_month_breakdown?.second_payments)}
                        </p>
                      </div>
                      <div className="p-3 bg-white rounded-lg">
                        <p className="text-xs text-gray-500 uppercase">Final Payments</p>
                        <p className="text-xl font-bold text-purple-600">
                          {formatFullCurrency(cashFlow.current_month_breakdown?.final_payments)}
                        </p>
                      </div>
                      <div className="p-3 bg-blue-100 rounded-lg">
                        <p className="text-xs text-blue-600 uppercase font-medium">Total Cash Received</p>
                        <p className="text-xl font-bold text-blue-800">
                          {formatFullCurrency(cashFlow.current_month_breakdown?.total)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Monthly Trend Chart */}
                  {cashFlow.monthly_trend?.length > 0 && (
                    <div className="h-80 mb-6">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={cashFlow.monthly_trend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis dataKey="month_name" tick={{ fill: "#6B7280", fontSize: 11 }} angle={-45} textAnchor="end" height={80} />
                          <YAxis tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                          <Tooltip
                            formatter={(value, name) => [formatFullCurrency(value), name === "advances" ? "Advances" : name === "second_payments" ? "2nd Payments" : name === "final_payments" ? "Final Payments" : "Total"]}
                            contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }}
                          />
                          <Legend />
                          <Bar dataKey="advances" name="Advances" fill="#22C55E" radius={[4, 4, 0, 0]} stackId="a" />
                          <Bar dataKey="second_payments" name="2nd Payments" fill="#3B82F6" radius={[0, 0, 0, 0]} stackId="a" />
                          <Bar dataKey="final_payments" name="Final Payments" fill="#8B5CF6" radius={[4, 4, 0, 0]} stackId="a" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {/* Payments Detail Table */}
                  {cashFlow.payments_detail?.length > 0 && (
                    <div className="mt-6">
                      <h4 className="font-medium text-gray-700 mb-3">Payment Details ({cashFlow.current_month?.month_name})</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-gray-100">
                              <th className="text-left py-3 px-3 font-medium text-gray-500">Client</th>
                              <th className="text-left py-3 px-3 font-medium text-gray-500">Event Date</th>
                              <th className="text-left py-3 px-3 font-medium text-gray-500">Payment Type</th>
                              <th className="text-left py-3 px-3 font-medium text-gray-500">Payment Date</th>
                              <th className="text-right py-3 px-3 font-medium text-gray-500">Amount</th>
                              <th className="text-left py-3 px-3 font-medium text-gray-500">Mode</th>
                              <th className="text-left py-3 px-3 font-medium text-gray-500">Agent</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cashFlow.payments_detail.map((p, idx) => (
                              <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50/50">
                                <td className="py-3 px-3 font-medium text-gray-800">{p.client_name}</td>
                                <td className="py-3 px-3 text-gray-600">{p.event_date}</td>
                                <td className="py-3 px-3">
                                  <Badge variant="outline" className={
                                    p.payment_stage === "Advance" ? "bg-green-50 text-green-700 border-green-200" :
                                    p.payment_stage === "2nd Payment" ? "bg-blue-50 text-blue-700 border-blue-200" :
                                    "bg-purple-50 text-purple-700 border-purple-200"
                                  }>
                                    {p.payment_stage}
                                  </Badge>
                                </td>
                                <td className="py-3 px-3 text-gray-600">{p.payment_date}</td>
                                <td className="py-3 px-3 text-right font-semibold text-gray-800">{formatFullCurrency(p.amount)}</td>
                                <td className="py-3 px-3 text-gray-600">{p.mode}</td>
                                <td className="py-3 px-3 text-gray-600">{p.sales_agent}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Advance Tracking Tab */}
        <TabsContent value="advances">
          <Card className="border-gray-100">
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ArrowUpRight className="w-5 h-5 text-green-600" />
                    Advance Tracking
                  </CardTitle>
                  <CardDescription>
                    Advances received with event and client details
                  </CardDescription>
                </div>
                
                {/* Filters */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-400" />
                    <Select value={paymentYearFilter} onValueChange={setPaymentYearFilter}>
                      <SelectTrigger className="w-28">
                        <SelectValue placeholder="Year" />
                      </SelectTrigger>
                      <SelectContent>
                        {YEARS.map(y => (
                          <SelectItem key={y.value} value={y.value}>{y.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Select value={paymentMonthFilter} onValueChange={setPaymentMonthFilter}>
                    <SelectTrigger className="w-32">
                      <SelectValue placeholder="Month" />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTHS.map(m => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {advances && (
                <>
                  {/* Summary */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div className="p-4 bg-green-50 rounded-xl border border-green-100">
                      <p className="text-xs text-green-600 font-medium uppercase">
                        {advances.current_month_summary?.month_name}
                      </p>
                      <p className="text-2xl font-bold text-green-700 mt-1">
                        {advances.current_month_summary?.advances_count} Advances
                      </p>
                    </div>
                    <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 md:col-span-2">
                      <p className="text-xs text-blue-600 font-medium uppercase">Total Value Received</p>
                      <p className="text-2xl font-bold text-blue-700 mt-1">
                        {formatFullCurrency(advances.current_month_summary?.total_value)}
                      </p>
                    </div>
                  </div>

                  {/* Advances List */}
                  {advances.advances_list?.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Client</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Event Month</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Advance Date</th>
                            <th className="text-right py-3 px-3 font-medium text-gray-500">Advance Amount</th>
                            <th className="text-right py-3 px-3 font-medium text-gray-500">Project Value</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Mode</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Agent</th>
                          </tr>
                        </thead>
                        <tbody>
                          {advances.advances_list.map((a, idx) => (
                            <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50/50">
                              <td className="py-3 px-3 font-medium text-gray-800">{a.client_name}</td>
                              <td className="py-3 px-3 text-gray-600">{a.event_month}</td>
                              <td className="py-3 px-3 text-gray-600">{a.advance_date}</td>
                              <td className="py-3 px-3 text-right font-semibold text-green-600">{formatFullCurrency(a.advance_amount)}</td>
                              <td className="py-3 px-3 text-right text-gray-800">{formatFullCurrency(a.quoted_amount)}</td>
                              <td className="py-3 px-3 text-gray-600">{a.mode}</td>
                              <td className="py-3 px-3 text-gray-600">{a.sales_agent}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      No advances received in selected month
                    </div>
                  )}

                  {/* Monthly Trend */}
                  {advances.monthly_trend?.length > 0 && (
                    <div className="mt-6">
                      <h4 className="font-medium text-gray-700 mb-3">Monthly Advance Trend</h4>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={advances.monthly_trend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                            <XAxis dataKey="month_name" tick={{ fill: "#6B7280", fontSize: 11 }} angle={-45} textAnchor="end" height={80} />
                            <YAxis tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                            <Tooltip
                              formatter={(value, name) => [name === "count" ? value : formatFullCurrency(value), name === "count" ? "Count" : "Amount"]}
                              contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }}
                            />
                            <Line type="monotone" dataKey="total_amount" name="Amount" stroke="#22C55E" strokeWidth={2} dot={{ fill: "#22C55E" }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Agent Performance Tab */}
        <TabsContent value="agents">
          <Card className="border-gray-100">
            <CardHeader>
              <CardTitle className="text-lg">Agent-wise Sales Performance</CardTitle>
            </CardHeader>
            <CardContent>
              {agentPerformance.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-gray-500">
                  No agent data available
                </div>
              ) : (
                <>
                  <div className="h-80 mb-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={agentPerformance} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis type="number" tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                        <YAxis dataKey="agent_name" type="category" width={100} tick={{ fill: "#6B7280", fontSize: 12 }} />
                        <Tooltip
                          formatter={(value) => [formatFullCurrency(value), "Net Revenue"]}
                          contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }}
                        />
                        <Bar dataKey="net_revenue" fill="#7C9082" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100">
                          <th className="text-left py-3 px-4 font-medium text-gray-500">Agent</th>
                          <th className="text-center py-3 px-4 font-medium text-gray-500">Leads</th>
                          <th className="text-center py-3 px-4 font-medium text-gray-500">Closed</th>
                          <th className="text-center py-3 px-4 font-medium text-gray-500">Conversion</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-500">Net Revenue</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-500">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {agentPerformance.map((agent) => (
                          <tr key={agent.agent_id} className="border-b border-gray-50">
                            <td className="py-3 px-4 font-medium text-gray-800">{agent.agent_name}</td>
                            <td className="py-3 px-4 text-center text-gray-600">{agent.leads_generated}</td>
                            <td className="py-3 px-4 text-center text-gray-600">{agent.deals_closed}</td>
                            <td className="py-3 px-4 text-center">
                              <span className={`font-medium ${
                                agent.conversion_rate >= 50 ? "text-green-600" :
                                agent.conversion_rate >= 25 ? "text-amber-600" : "text-red-600"
                              }`}>
                                {agent.conversion_rate}%
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-medium text-gray-800">{formatFullCurrency(agent.net_revenue)}</td>
                            <td className="py-3 px-4 text-right font-medium text-amber-600">{formatFullCurrency(agent.outstanding)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Commission Report Tab */}
        <TabsContent value="commission">
          <Card className="border-gray-100">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Percent className="w-5 h-5 text-purple-600" />
                Commission Report (Agent-wise)
              </CardTitle>
              <CardDescription>
                Commission calculated on Net Revenue (excluding GST) for Closed clients only
              </CardDescription>
            </CardHeader>
            <CardContent>
              {commissionSummary && (
                <>
                  {/* Total Liability */}
                  <div className="p-4 bg-purple-50 rounded-xl border border-purple-100 mb-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-purple-600 font-medium">Total Commission Liability</p>
                        <p className="text-3xl font-bold text-purple-700">
                          {formatFullCurrency(commissionSummary.total_commission_liability)}
                        </p>
                      </div>
                      <Percent className="w-10 h-10 text-purple-300" />
                    </div>
                  </div>

                  {/* Agent Commission Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100">
                          <th className="text-left py-3 px-4 font-medium text-gray-500">Agent</th>
                          <th className="text-center py-3 px-4 font-medium text-gray-500">Type</th>
                          <th className="text-center py-3 px-4 font-medium text-gray-500">Rate</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-500">Total Received</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-500">Net (Excl GST)</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-500">Commission Earned</th>
                        </tr>
                      </thead>
                      <tbody>
                        {commissionSummary.agent_commissions?.map((agent) => (
                          <tr key={agent.agent_id} className="border-b border-gray-50">
                            <td className="py-3 px-4 font-medium text-gray-800">{agent.agent_name}</td>
                            <td className="py-3 px-4 text-center">
                              <Badge variant="outline" className={
                                agent.commission_type === "percentage"
                                  ? "bg-green-50 text-green-700 border-green-200"
                                  : "bg-gray-100 text-gray-600 border-gray-200"
                              }>
                                {agent.commission_type === "percentage" ? "Percentage" : "No Commission"}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-center text-gray-600">
                              {agent.commission_percentage ? `${agent.commission_percentage}%` : "-"}
                            </td>
                            <td className="py-3 px-4 text-right text-gray-600">{formatFullCurrency(agent.total_received)}</td>
                            <td className="py-3 px-4 text-right text-gray-600">{formatFullCurrency(agent.net_received)}</td>
                            <td className="py-3 px-4 text-right font-semibold text-purple-600">
                              {formatFullCurrency(agent.commission_earned)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Per-Client Commission Details */}
                  {commissionSummary.agent_commissions?.some(a => a.client_commissions?.length > 0) && (
                    <div className="mt-6">
                      <h4 className="font-medium text-gray-700 mb-3">Commission per Closed Client</h4>
                      {commissionSummary.agent_commissions.filter(a => a.client_commissions?.length > 0).map((agent) => (
                        <div key={agent.agent_id} className="mb-4">
                          <p className="text-sm font-medium text-gray-600 mb-2">{agent.agent_name}</p>
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b border-gray-100 bg-gray-50">
                                  <th className="text-left py-2 px-3 font-medium text-gray-500 text-xs">Client</th>
                                  <th className="text-right py-2 px-3 font-medium text-gray-500 text-xs">Received</th>
                                  <th className="text-right py-2 px-3 font-medium text-gray-500 text-xs">GST Deducted</th>
                                  <th className="text-right py-2 px-3 font-medium text-gray-500 text-xs">Net Amount</th>
                                  <th className="text-right py-2 px-3 font-medium text-gray-500 text-xs">Commission</th>
                                </tr>
                              </thead>
                              <tbody>
                                {agent.client_commissions.map((cc, idx) => (
                                  <tr key={idx} className="border-b border-gray-50">
                                    <td className="py-2 px-3 text-gray-800">{cc.client_name}</td>
                                    <td className="py-2 px-3 text-right text-gray-600">{formatFullCurrency(cc.total_received)}</td>
                                    <td className="py-2 px-3 text-right text-amber-600">{formatFullCurrency(cc.gst_deducted)}</td>
                                    <td className="py-2 px-3 text-right text-gray-800">{formatFullCurrency(cc.net_amount)}</td>
                                    <td className="py-2 px-3 text-right font-medium text-purple-600">{formatFullCurrency(cc.commission)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-gray-500 mt-4">
                    * Commission is calculated on Net Received (Total Received - GST Collected) for Closed clients only.
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Reports;
