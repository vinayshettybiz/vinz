import { useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Button } from "../components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  IndianRupee,
  Loader2,
  Calendar,
  Wallet,
  ArrowUpRight,
  Percent,
  AlertCircle,
  Filter,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import * as XLSX from "xlsx";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const formatCurrency = (amount) => {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(0)}K`;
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
    fetchInitialData();
  }, []);

  useEffect(() => {
    fetchEventSales();
  }, [eventYearFilter, eventMonthFilter, agentFilter]);

  useEffect(() => {
    fetchCashFlow();
    fetchAdvances();
  }, [paymentYearFilter, paymentMonthFilter, agentFilter]);

  const fetchInitialData = async () => {
    try {
      const promises = [
        axios.get(`${API}/reports/dashboard-widgets`),
        axios.get(`${API}/users`),
      ];
      
      // Admin-only endpoints
      if (isAdmin) {
        promises.push(
          axios.get(`${API}/reports/agent-performance`),
          axios.get(`${API}/reports/commission-summary`)
        );
      }
      
      const results = await Promise.all(promises);
      setWidgets(results[0].data);
      setUsers(results[1].data.filter(u => u.role === "sales_agent"));
      
      if (isAdmin) {
        setAgentPerformance(results[2]?.data || []);
        setCommissionSummary(results[3]?.data || null);
      }
      
      await Promise.all([fetchEventSales(), fetchCashFlow(), fetchAdvances()]);
    } catch (error) {
      console.error("Error fetching reports:", error);
      toast.error("Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  const fetchEventSales = async () => {
    try {
      const params = new URLSearchParams();
      if (eventYearFilter && eventYearFilter !== "all") params.append("year", eventYearFilter);
      if (eventMonthFilter && eventMonthFilter !== "all") params.append("month", eventMonthFilter);
      if (agentFilter && agentFilter !== "all") params.append("agent_id", agentFilter);
      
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
      if (agentFilter && agentFilter !== "all") params.append("agent_id", agentFilter);
      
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
      if (agentFilter && agentFilter !== "all") params.append("agent_id", agentFilter);
      
      const res = await axios.get(`${API}/reports/advances?${params.toString()}`);
      setAdvances(res.data);
    } catch (error) {
      console.error("Error fetching advances:", error);
    }
  };

  // XLS Export Functions
  const exportEventSalesToXLS = () => {
    if (!eventSales?.clients?.length) {
      toast.error("No data to export");
      return;
    }
    const ws = XLSX.utils.json_to_sheet(eventSales.clients.map(c => ({
      "Client Name": c.client_name,
      "Event Month": c.event_month,
      "Event Date": c.event_date,
      "Quoted Amount": c.quoted_amount,
      "Add-ons Total": c.addons_total,
      "Total Project Value": c.total_project_value,
      "GST Collected": c.gst_collected,
      "Net Value": c.net_value,
      "Balance": c.balance_amount || 0,
      "Sales Agent": c.sales_agent
    })));
    
    // Add monthly breakdown sheet with balance
    const monthlyWs = XLSX.utils.json_to_sheet(eventSales.monthly_breakdown.map(m => ({
      "Month": m.month_name,
      "Net Sales": m.net_sales,
      "GST Collected": m.gst_collected,
      "Gross Sales": m.gross_sales,
      "Balance": m.balance || 0,
      "Deals": m.deals_count
    })));
    
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Client Details");
    XLSX.utils.book_append_sheet(wb, monthlyWs, "Monthly Summary");
    XLSX.writeFile(wb, `Event_Sales_Report_${eventYearFilter || "All"}.xlsx`);
    toast.success("Report downloaded successfully");
  };

  const exportCashFlowToXLS = () => {
    if (!cashFlow?.payments_detail?.length) {
      toast.error("No data to export");
      return;
    }
    const ws = XLSX.utils.json_to_sheet(cashFlow.payments_detail.map(p => ({
      "Client Name": p.client_name,
      "Event Date": p.event_date,
      "Payment Type": p.payment_stage,
      "Payment Date": p.payment_date,
      "Amount": p.amount,
      "Mode": p.mode,
      "Account": p.account,
      "Sales Agent": p.sales_agent
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cash Flow");
    XLSX.writeFile(wb, `Cash_Flow_Report_${paymentYearFilter}-${paymentMonthFilter}.xlsx`);
    toast.success("Report downloaded successfully");
  };

  const exportAdvancesToXLS = () => {
    if (!advances?.advances_list?.length) {
      toast.error("No data to export");
      return;
    }
    const ws = XLSX.utils.json_to_sheet(advances.advances_list.map(a => ({
      "Client Name": a.client_name,
      "Event Month": a.event_month,
      "Advance Date": a.advance_date,
      "Advance Amount": a.advance_amount,
      "Project Value": a.quoted_amount,
      "Mode": a.mode,
      "Account": a.account,
      "Sales Agent": a.sales_agent
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Advances");
    XLSX.writeFile(wb, `Advances_Report_${paymentYearFilter}-${paymentMonthFilter}.xlsx`);
    toast.success("Report downloaded successfully");
  };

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
          {isAdmin ? "Company-wide performance, sales, and cash flow reports" : "Your sales performance and reports"}
        </p>
      </div>

      {/* Important Notice */}
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-700">
          <strong>Sales ≠ Cash Received</strong>
          <p className="mt-1">
            <strong>Event-Based Sales:</strong> Revenue by Event Date | 
            <strong> Cash Flow:</strong> Money received by Payment Date
          </p>
        </div>
      </div>

      {/* Summary Widgets */}
      {widgets && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                  <p className="text-xl font-bold text-gray-800">{formatFullCurrency(widgets.event_based_widgets?.current_year?.net_sales)}</p>
                  <p className="text-xs text-green-600">{widgets.event_based_widgets?.current_year?.deals_count} deals</p>
                </div>
                <div className="p-3 bg-white rounded-lg border border-green-100">
                  <p className="text-xs text-gray-500 uppercase">{widgets.event_based_widgets?.current_month?.month_name}</p>
                  <p className="text-xl font-bold text-gray-800">{formatFullCurrency(widgets.event_based_widgets?.current_month?.net_sales)}</p>
                  <p className="text-xs text-green-600">{widgets.event_based_widgets?.current_month?.deals_count} deals</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-gray-100 bg-gradient-to-br from-blue-50 to-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-600" />
                Cash Flow
              </CardTitle>
              <CardDescription>Money received by Payment Date</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 bg-white rounded-lg border border-blue-100">
                  <p className="text-xs text-gray-500 uppercase">{widgets.cash_flow_widgets?.current_month?.month_name}</p>
                  <p className="text-xl font-bold text-gray-800">{formatFullCurrency(widgets.cash_flow_widgets?.current_month?.total_received)}</p>
                  <p className="text-xs text-blue-600">Total Cash</p>
                </div>
                <div className="p-3 bg-white rounded-lg border border-blue-100">
                  <p className="text-xs text-gray-500 uppercase">Advances</p>
                  <p className="text-xl font-bold text-gray-800">{formatFullCurrency(widgets.cash_flow_widgets?.current_month?.advances_received)}</p>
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
                  <p className="text-sm text-gray-500">Outstanding Balance</p>
                  <p className="text-2xl font-bold text-gray-800">{formatFullCurrency(widgets.outstanding_widget?.total_outstanding)}</p>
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
          <TabsTrigger value="event-sales" data-testid="tab-event-sales">Event Sales</TabsTrigger>
          <TabsTrigger value="cash-flow" data-testid="tab-cash-flow">Cash Flow</TabsTrigger>
          <TabsTrigger value="advances" data-testid="tab-advances">Advances</TabsTrigger>
          {isAdmin && <TabsTrigger value="agents" data-testid="tab-agents">Agents</TabsTrigger>}
          {isAdmin && <TabsTrigger value="commission" data-testid="tab-commission">Commission</TabsTrigger>}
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
                  <CardDescription>Sales by Event Date</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-400" />
                    <Select value={eventYearFilter} onValueChange={setEventYearFilter}>
                      <SelectTrigger className="w-28"><SelectValue placeholder="Year" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Years</SelectItem>
                        {YEARS.map(y => <SelectItem key={y.value} value={y.value}>{y.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <Select value={eventMonthFilter} onValueChange={setEventMonthFilter}>
                    <SelectTrigger className="w-32"><SelectValue placeholder="All Months" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Months</SelectItem>
                      {MONTHS.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {isAdmin && (
                    <Select value={agentFilter} onValueChange={setAgentFilter}>
                      <SelectTrigger className="w-36"><SelectValue placeholder="All Agents" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Agents</SelectItem>
                        {users.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                  <Button variant="outline" size="sm" onClick={exportEventSalesToXLS} className="gap-2" data-testid="export-event-sales">
                    <FileSpreadsheet className="w-4 h-4" />Download XLS
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {eventSales && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
                  <div className="p-4 bg-green-50 rounded-xl border border-green-100">
                    <p className="text-xs text-green-600 font-medium uppercase">Net Sales</p>
                    <p className="text-2xl font-bold text-green-700">{formatFullCurrency(eventSales.totals?.net_sales)}</p>
                  </div>
                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-100">
                    <p className="text-xs text-amber-600 font-medium uppercase">GST Collected</p>
                    <p className="text-2xl font-bold text-amber-700">{formatFullCurrency(eventSales.totals?.gst_collected)}</p>
                  </div>
                  <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                    <p className="text-xs text-blue-600 font-medium uppercase">Gross Sales</p>
                    <p className="text-2xl font-bold text-blue-700">{formatFullCurrency(eventSales.totals?.gross_sales)}</p>
                  </div>
                  <div className="p-4 bg-red-50 rounded-xl border border-red-100">
                    <p className="text-xs text-red-600 font-medium uppercase">Total Balance</p>
                    <p className="text-2xl font-bold text-red-700">{formatFullCurrency(eventSales.totals?.total_balance)}</p>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
                    <p className="text-xs text-purple-600 font-medium uppercase">Total Deals</p>
                    <p className="text-2xl font-bold text-purple-700">{eventSales.totals?.total_deals}</p>
                  </div>
                </div>
              )}

              {eventSales?.monthly_breakdown?.length > 0 ? (
                <div className="h-80 mb-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={eventSales.monthly_breakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month_name" tick={{ fill: "#6B7280", fontSize: 11 }} angle={-45} textAnchor="end" height={80} />
                      <YAxis tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                      <Tooltip formatter={(value, name) => [formatFullCurrency(value), name === "net_sales" ? "Net Sales" : name === "balance" ? "Balance" : "GST"]} contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }} />
                      <Legend />
                      <Bar dataKey="net_sales" name="Net Sales" fill="#7C9082" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="balance" name="Balance" fill="#EF4444" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="gst_collected" name="GST" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <div className="h-40 flex items-center justify-center text-gray-500">No data for selected filters</div>}

              {eventSales?.clients?.length > 0 && (
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100">
                        <th className="text-left py-3 px-3 font-medium text-gray-500">Client</th>
                        <th className="text-left py-3 px-3 font-medium text-gray-500">Event Month</th>
                        <th className="text-right py-3 px-3 font-medium text-gray-500">Project Value</th>
                        <th className="text-right py-3 px-3 font-medium text-gray-500">GST</th>
                        <th className="text-right py-3 px-3 font-medium text-gray-500">Net Value</th>
                        <th className="text-right py-3 px-3 font-medium text-gray-500">Balance</th>
                        <th className="text-left py-3 px-3 font-medium text-gray-500">Status</th>
                        {isAdmin && <th className="text-left py-3 px-3 font-medium text-gray-500">Agent</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {eventSales.clients.map((c, idx) => (
                        <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50/50">
                          <td className="py-3 px-3 font-medium text-gray-800">{c.client_name}</td>
                          <td className="py-3 px-3 text-gray-600">{c.event_month}</td>
                          <td className="py-3 px-3 text-right text-gray-800">{formatFullCurrency(c.total_project_value)}</td>
                          <td className="py-3 px-3 text-right text-amber-600">{formatFullCurrency(c.gst_collected)}</td>
                          <td className="py-3 px-3 text-right font-semibold text-green-600">{formatFullCurrency(c.net_value)}</td>
                          <td className={`py-3 px-3 text-right font-semibold ${(c.balance_amount || 0) > 0 ? 'text-red-600' : 'text-green-600'}`}>{formatFullCurrency(c.balance_amount || 0)}</td>
                          <td className="py-3 px-3">
                            <Badge variant="outline" className={c.status === "Closed" ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}>{c.status}</Badge>
                          </td>
                          {isAdmin && <td className="py-3 px-3 text-gray-600">{c.sales_agent}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
                  <CardDescription>Money received by Payment Date</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-400" />
                    <Select value={paymentYearFilter} onValueChange={setPaymentYearFilter}>
                      <SelectTrigger className="w-28"><SelectValue placeholder="Year" /></SelectTrigger>
                      <SelectContent>{YEARS.map(y => <SelectItem key={y.value} value={y.value}>{y.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <Select value={paymentMonthFilter} onValueChange={setPaymentMonthFilter}>
                    <SelectTrigger className="w-32"><SelectValue placeholder="Month" /></SelectTrigger>
                    <SelectContent>{MONTHS.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                  </Select>
                  {isAdmin && (
                    <Select value={agentFilter} onValueChange={setAgentFilter}>
                      <SelectTrigger className="w-36"><SelectValue placeholder="All Agents" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Agents</SelectItem>
                        {users.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                  <Button variant="outline" size="sm" onClick={exportCashFlowToXLS} className="gap-2" data-testid="export-cash-flow">
                    <FileSpreadsheet className="w-4 h-4" />Download XLS
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {cashFlow && (
                <>
                  <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 mb-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold text-blue-800">{cashFlow.current_month?.month_name} Cash Inflow</h3>
                      <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-200">Payment Date Based</Badge>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="p-3 bg-white rounded-lg">
                        <p className="text-xs text-gray-500 uppercase">Advances</p>
                        <p className="text-xl font-bold text-green-600">{formatFullCurrency(cashFlow.current_month_breakdown?.advances)}</p>
                      </div>
                      <div className="p-3 bg-white rounded-lg">
                        <p className="text-xs text-gray-500 uppercase">2nd Payments</p>
                        <p className="text-xl font-bold text-blue-600">{formatFullCurrency(cashFlow.current_month_breakdown?.second_payments)}</p>
                      </div>
                      <div className="p-3 bg-white rounded-lg">
                        <p className="text-xs text-gray-500 uppercase">Final Payments</p>
                        <p className="text-xl font-bold text-purple-600">{formatFullCurrency(cashFlow.current_month_breakdown?.final_payments)}</p>
                      </div>
                      <div className="p-3 bg-blue-100 rounded-lg">
                        <p className="text-xs text-blue-600 uppercase font-medium">Total</p>
                        <p className="text-xl font-bold text-blue-800">{formatFullCurrency(cashFlow.current_month_breakdown?.total)}</p>
                      </div>
                    </div>
                  </div>

                  {cashFlow.monthly_trend?.length > 0 && (
                    <div className="h-80 mb-6">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={cashFlow.monthly_trend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis dataKey="month_name" tick={{ fill: "#6B7280", fontSize: 11 }} angle={-45} textAnchor="end" height={80} />
                          <YAxis tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                          <Tooltip formatter={(value, name) => [formatFullCurrency(value), name === "advances" ? "Advances" : name === "second_payments" ? "2nd" : "Final"]} contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }} />
                          <Legend />
                          <Bar dataKey="advances" name="Advances" fill="#22C55E" radius={[4, 4, 0, 0]} stackId="a" />
                          <Bar dataKey="second_payments" name="2nd" fill="#3B82F6" radius={[0, 0, 0, 0]} stackId="a" />
                          <Bar dataKey="final_payments" name="Final" fill="#8B5CF6" radius={[4, 4, 0, 0]} stackId="a" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {cashFlow.payments_detail?.length > 0 && (
                    <div className="mt-6 overflow-x-auto">
                      <h4 className="font-medium text-gray-700 mb-3">Payment Details</h4>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Client</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Payment Type</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Date</th>
                            <th className="text-right py-3 px-3 font-medium text-gray-500">Amount</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Mode</th>
                            {isAdmin && <th className="text-left py-3 px-3 font-medium text-gray-500">Agent</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {cashFlow.payments_detail.map((p, idx) => (
                            <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50/50">
                              <td className="py-3 px-3 font-medium text-gray-800">{p.client_name}</td>
                              <td className="py-3 px-3">
                                <Badge variant="outline" className={p.payment_stage === "Advance" ? "bg-green-50 text-green-700" : p.payment_stage === "2nd Payment" ? "bg-blue-50 text-blue-700" : "bg-purple-50 text-purple-700"}>{p.payment_stage}</Badge>
                              </td>
                              <td className="py-3 px-3 text-gray-600">{p.payment_date}</td>
                              <td className="py-3 px-3 text-right font-semibold text-gray-800">{formatFullCurrency(p.amount)}</td>
                              <td className="py-3 px-3 text-gray-600">{p.mode}</td>
                              {isAdmin && <td className="py-3 px-3 text-gray-600">{p.sales_agent}</td>}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Advances Tab */}
        <TabsContent value="advances">
          <Card className="border-gray-100">
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ArrowUpRight className="w-5 h-5 text-green-600" />
                    Advance Tracking
                  </CardTitle>
                  <CardDescription>Advances received with event details</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Select value={paymentYearFilter} onValueChange={setPaymentYearFilter}>
                    <SelectTrigger className="w-28"><SelectValue placeholder="Year" /></SelectTrigger>
                    <SelectContent>{YEARS.map(y => <SelectItem key={y.value} value={y.value}>{y.label}</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={paymentMonthFilter} onValueChange={setPaymentMonthFilter}>
                    <SelectTrigger className="w-32"><SelectValue placeholder="Month" /></SelectTrigger>
                    <SelectContent>{MONTHS.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={exportAdvancesToXLS} className="gap-2" data-testid="export-advances">
                    <FileSpreadsheet className="w-4 h-4" />Download XLS
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {advances && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                    <div className="p-4 bg-green-50 rounded-xl border border-green-100">
                      <p className="text-xs text-green-600 font-medium uppercase">{advances.current_month_summary?.month_name}</p>
                      <p className="text-2xl font-bold text-green-700 mt-1">{advances.current_month_summary?.advances_count} Advances</p>
                    </div>
                    <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                      <p className="text-xs text-blue-600 font-medium uppercase">Total Value</p>
                      <p className="text-2xl font-bold text-blue-700 mt-1">{formatFullCurrency(advances.current_month_summary?.total_value)}</p>
                    </div>
                  </div>

                  {advances.advances_list?.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Client</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Event Month</th>
                            <th className="text-left py-3 px-3 font-medium text-gray-500">Advance Date</th>
                            <th className="text-right py-3 px-3 font-medium text-gray-500">Amount</th>
                            <th className="text-right py-3 px-3 font-medium text-gray-500">Project Value</th>
                            {isAdmin && <th className="text-left py-3 px-3 font-medium text-gray-500">Agent</th>}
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
                              {isAdmin && <td className="py-3 px-3 text-gray-600">{a.sales_agent}</td>}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <div className="text-center py-8 text-gray-500">No advances in selected month</div>}

                  {advances.monthly_trend?.length > 0 && (
                    <div className="mt-6">
                      <h4 className="font-medium text-gray-700 mb-3">Monthly Trend</h4>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={advances.monthly_trend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                            <XAxis dataKey="month_name" tick={{ fill: "#6B7280", fontSize: 11 }} angle={-45} textAnchor="end" height={80} />
                            <YAxis tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                            <Tooltip formatter={(value) => [formatFullCurrency(value), "Amount"]} contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }} />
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

        {/* Admin-only: Agent Performance Tab */}
        {isAdmin && (
          <TabsContent value="agents">
            <Card className="border-gray-100">
              <CardHeader>
                <CardTitle className="text-lg">Agent Performance</CardTitle>
              </CardHeader>
              <CardContent>
                {agentPerformance.length === 0 ? (
                  <div className="h-40 flex items-center justify-center text-gray-500">No agent data</div>
                ) : (
                  <>
                    <div className="h-80 mb-6">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={agentPerformance} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis type="number" tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 12 }} />
                          <YAxis dataKey="agent_name" type="category" width={100} tick={{ fill: "#6B7280", fontSize: 12 }} />
                          <Tooltip formatter={(value) => [formatFullCurrency(value), "Revenue"]} contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px" }} />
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
                            <th className="text-right py-3 px-4 font-medium text-gray-500">Revenue</th>
                            <th className="text-right py-3 px-4 font-medium text-gray-500">Outstanding</th>
                          </tr>
                        </thead>
                        <tbody>
                          {agentPerformance.map((agent) => (
                            <tr key={agent.agent_id} className="border-b border-gray-50">
                              <td className="py-3 px-4 font-medium text-gray-800">{agent.agent_name}</td>
                              <td className="py-3 px-4 text-center text-gray-600">{agent.leads_generated}</td>
                              <td className="py-3 px-4 text-center text-gray-600">{agent.deals_closed}</td>
                              <td className="py-3 px-4 text-center"><span className={`font-medium ${agent.conversion_rate >= 50 ? "text-green-600" : agent.conversion_rate >= 25 ? "text-amber-600" : "text-red-600"}`}>{agent.conversion_rate}%</span></td>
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
        )}

        {/* Admin-only: Commission Tab */}
        {isAdmin && (
          <TabsContent value="commission">
            <Card className="border-gray-100">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Percent className="w-5 h-5 text-purple-600" />
                  Commission Report
                </CardTitle>
                <CardDescription>Commission on Net Value (excl. GST) - Only for fully paid clients</CardDescription>
              </CardHeader>
              <CardContent>
                {commissionSummary && (
                  <>
                    {/* Important Note */}
                    <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 mb-6">
                      <p className="text-sm text-amber-700">
                        <strong>Commission Rules:</strong> Commission is calculated on <strong>Net Value</strong> (excluding GST) 
                        and is only payable when the client has made <strong>full payment</strong> (balance = ₹0).
                      </p>
                    </div>

                    {/* Total Commission Payable */}
                    <div className="p-4 bg-purple-50 rounded-xl border border-purple-100 mb-6">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-purple-600 font-medium">Total Commission Payable</p>
                          <p className="text-3xl font-bold text-purple-700">{formatFullCurrency(commissionSummary.total_commission_payable)}</p>
                        </div>
                        <Percent className="w-10 h-10 text-purple-300" />
                      </div>
                    </div>

                    {/* Agent-wise Commission Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="text-left py-3 px-4 font-medium text-gray-500">Agent</th>
                            <th className="text-center py-3 px-4 font-medium text-gray-500">Rate</th>
                            <th className="text-center py-3 px-4 font-medium text-gray-500">Total Clients</th>
                            <th className="text-center py-3 px-4 font-medium text-gray-500">Fully Paid</th>
                            <th className="text-center py-3 px-4 font-medium text-gray-500">Pending</th>
                            <th className="text-right py-3 px-4 font-medium text-gray-500">Net Value (Paid)</th>
                            <th className="text-right py-3 px-4 font-medium text-gray-500">Commission</th>
                          </tr>
                        </thead>
                        <tbody>
                          {commissionSummary.agent_commissions?.map((agent) => (
                            <tr key={agent.agent_id} className="border-b border-gray-50 hover:bg-gray-50/50">
                              <td className="py-3 px-4 font-medium text-gray-800">{agent.agent_name}</td>
                              <td className="py-3 px-4 text-center">
                                {agent.commission_type === "percentage" ? (
                                  <Badge variant="outline" className="bg-green-50 text-green-700">{agent.commission_percentage}%</Badge>
                                ) : (
                                  <Badge variant="outline" className="bg-gray-100 text-gray-600">None</Badge>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center text-gray-600">{agent.total_clients}</td>
                              <td className="py-3 px-4 text-center">
                                <span className="text-green-600 font-medium">{agent.fully_paid_clients}</span>
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span className="text-amber-600 font-medium">{agent.pending_clients}</span>
                              </td>
                              <td className="py-3 px-4 text-right text-gray-600">{formatFullCurrency(agent.total_net_value)}</td>
                              <td className="py-3 px-4 text-right font-bold text-purple-600">{formatFullCurrency(agent.commission_earned)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Detailed Client Breakdown */}
                    {commissionSummary.agent_commissions?.some(a => a.client_details?.fully_paid?.length > 0) && (
                      <div className="mt-8">
                        <h4 className="font-semibold text-gray-700 mb-4">Fully Paid Clients - Commission Details</h4>
                        {commissionSummary.agent_commissions?.map((agent) => (
                          agent.client_details?.fully_paid?.length > 0 && (
                            <div key={agent.agent_id} className="mb-6">
                              <h5 className="text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                                {agent.agent_name} 
                                {agent.commission_percentage && <Badge variant="outline" className="bg-green-50 text-green-700 text-xs">{agent.commission_percentage}%</Badge>}
                              </h5>
                              <div className="overflow-x-auto border border-gray-100 rounded-lg">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="bg-gray-50 border-b border-gray-100">
                                      <th className="text-left py-2 px-3 font-medium text-gray-500">Client</th>
                                      <th className="text-right py-2 px-3 font-medium text-gray-500">Project Value</th>
                                      <th className="text-right py-2 px-3 font-medium text-gray-500">GST</th>
                                      <th className="text-right py-2 px-3 font-medium text-gray-500">Net Value</th>
                                      <th className="text-right py-2 px-3 font-medium text-gray-500">Commission</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {agent.client_details.fully_paid.map((client, idx) => (
                                      <tr key={idx} className="border-b border-gray-50">
                                        <td className="py-2 px-3 text-gray-800">{client.client_name}</td>
                                        <td className="py-2 px-3 text-right text-gray-600">{formatFullCurrency(client.total_project_value)}</td>
                                        <td className="py-2 px-3 text-right text-amber-600">{formatFullCurrency(client.gst_amount)}</td>
                                        <td className="py-2 px-3 text-right text-gray-800">{formatFullCurrency(client.net_value)}</td>
                                        <td className="py-2 px-3 text-right font-semibold text-purple-600">{formatFullCurrency(client.commission)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )
                        ))}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};

export default Reports;
