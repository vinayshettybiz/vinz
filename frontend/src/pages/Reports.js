import { useState, useEffect } from "react";
import axios from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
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
} from "recharts";
import {
  IndianRupee,
  TrendingUp,
  Users,
  Receipt,
  Loader2,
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
  }).format(amount);
};

const Reports = () => {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [monthlySales, setMonthlySales] = useState([]);
  const [agentPerformance, setAgentPerformance] = useState([]);
  const [leadSources, setLeadSources] = useState([]);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      const [summaryRes, monthlyRes, agentRes, sourceRes] = await Promise.all([
        axios.get(`${API}/reports/summary`),
        axios.get(`${API}/reports/monthly-sales`),
        axios.get(`${API}/reports/agent-performance`),
        axios.get(`${API}/reports/lead-sources`),
      ]);
      setSummary(summaryRes.data);
      setMonthlySales(monthlyRes.data);
      setAgentPerformance(agentRes.data);
      setLeadSources(sourceRes.data);
    } catch (error) {
      console.error("Error fetching reports:", error);
      toast.error("Failed to load reports");
    } finally {
      setLoading(false);
    }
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
          Track your business performance and insights
        </p>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-gray-100 bg-gradient-to-br from-green-50 to-white">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                <IndianRupee className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Total Collection</p>
                <p className="text-2xl font-bold text-gray-800">
                  {formatFullCurrency(summary?.total_collection || 0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100 bg-gradient-to-br from-amber-50 to-white">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center">
                <Receipt className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">GST Collected</p>
                <p className="text-2xl font-bold text-gray-800">
                  {formatFullCurrency(summary?.gst_collected || 0)}
                </p>
                <p className="text-xs text-amber-600">Liability</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100 bg-gradient-to-br from-blue-50 to-white">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Net Revenue</p>
                <p className="text-2xl font-bold text-gray-800">
                  {formatFullCurrency(summary?.net_revenue || 0)}
                </p>
                <p className="text-xs text-blue-600">Company Money</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100 bg-gradient-to-br from-red-50 to-white">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center">
                <Users className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Outstanding</p>
                <p className="text-2xl font-bold text-gray-800">
                  {formatFullCurrency(summary?.outstanding_balance || 0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <Tabs defaultValue="sales" className="space-y-6">
        <TabsList className="bg-gray-100">
          <TabsTrigger value="sales" data-testid="tab-sales-chart">
            Sales Trend
          </TabsTrigger>
          <TabsTrigger value="agents" data-testid="tab-agents-chart">
            Agent Performance
          </TabsTrigger>
          <TabsTrigger value="sources" data-testid="tab-sources-chart">
            Lead Sources
          </TabsTrigger>
        </TabsList>

        {/* Monthly Sales Chart */}
        <TabsContent value="sales">
          <Card className="border-gray-100">
            <CardHeader>
              <CardTitle className="text-lg">Monthly Sales Trend</CardTitle>
            </CardHeader>
            <CardContent>
              {monthlySales.length === 0 ? (
                <div className="h-80 flex items-center justify-center text-gray-500">
                  No sales data available yet
                </div>
              ) : (
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={monthlySales}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis
                        dataKey="month"
                        tick={{ fill: "#6B7280", fontSize: 12 }}
                        axisLine={{ stroke: "#E5E7EB" }}
                      />
                      <YAxis
                        tickFormatter={formatCurrency}
                        tick={{ fill: "#6B7280", fontSize: 12 }}
                        axisLine={{ stroke: "#E5E7EB" }}
                      />
                      <Tooltip
                        formatter={(value) => [formatFullCurrency(value), "Revenue"]}
                        contentStyle={{
                          backgroundColor: "white",
                          border: "1px solid #E5E7EB",
                          borderRadius: "8px",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="revenue"
                        stroke="#7C9082"
                        strokeWidth={3}
                        dot={{ fill: "#7C9082", strokeWidth: 2, r: 4 }}
                        activeDot={{ r: 6, fill: "#7C9082" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Agent Performance */}
        <TabsContent value="agents">
          <Card className="border-gray-100">
            <CardHeader>
              <CardTitle className="text-lg">Agent Performance</CardTitle>
            </CardHeader>
            <CardContent>
              {agentPerformance.length === 0 ? (
                <div className="h-80 flex items-center justify-center text-gray-500">
                  No agent data available yet
                </div>
              ) : (
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={agentPerformance} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis
                        type="number"
                        tickFormatter={formatCurrency}
                        tick={{ fill: "#6B7280", fontSize: 12 }}
                      />
                      <YAxis
                        dataKey="agent_name"
                        type="category"
                        width={100}
                        tick={{ fill: "#6B7280", fontSize: 12 }}
                      />
                      <Tooltip
                        formatter={(value, name) => [
                          name === "revenue_generated"
                            ? formatFullCurrency(value)
                            : value,
                          name === "revenue_generated"
                            ? "Revenue"
                            : name === "deals_closed"
                            ? "Deals Closed"
                            : "Leads",
                        ]}
                        contentStyle={{
                          backgroundColor: "white",
                          border: "1px solid #E5E7EB",
                          borderRadius: "8px",
                        }}
                      />
                      <Bar
                        dataKey="revenue_generated"
                        fill="#7C9082"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Agent Stats Table */}
              {agentPerformance.length > 0 && (
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100">
                        <th className="text-left py-3 px-4 font-medium text-gray-500">
                          Agent
                        </th>
                        <th className="text-center py-3 px-4 font-medium text-gray-500">
                          Leads
                        </th>
                        <th className="text-center py-3 px-4 font-medium text-gray-500">
                          Closed
                        </th>
                        <th className="text-center py-3 px-4 font-medium text-gray-500">
                          Conversion
                        </th>
                        <th className="text-right py-3 px-4 font-medium text-gray-500">
                          Revenue
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {agentPerformance.map((agent) => (
                        <tr key={agent.agent_id} className="border-b border-gray-50">
                          <td className="py-3 px-4 font-medium text-gray-800">
                            {agent.agent_name}
                          </td>
                          <td className="py-3 px-4 text-center text-gray-600">
                            {agent.leads_generated}
                          </td>
                          <td className="py-3 px-4 text-center text-gray-600">
                            {agent.deals_closed}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`font-medium ${
                                agent.conversion_rate >= 50
                                  ? "text-green-600"
                                  : agent.conversion_rate >= 25
                                  ? "text-amber-600"
                                  : "text-red-600"
                              }`}
                            >
                              {agent.conversion_rate}%
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-gray-800">
                            {formatFullCurrency(agent.revenue_generated)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Lead Sources */}
        <TabsContent value="sources">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border-gray-100">
              <CardHeader>
                <CardTitle className="text-lg">Lead Source Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                {leadSources.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-gray-500">
                    No lead source data available yet
                  </div>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={leadSources}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={2}
                          dataKey="leads"
                          nameKey="source"
                          label={({ source, percent }) =>
                            `${source} (${(percent * 100).toFixed(0)}%)`
                          }
                          labelLine={false}
                        >
                          {leadSources.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={COLORS[index % COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value, name) => [value, "Leads"]}
                          contentStyle={{
                            backgroundColor: "white",
                            border: "1px solid #E5E7EB",
                            borderRadius: "8px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-gray-100">
              <CardHeader>
                <CardTitle className="text-lg">Source Performance</CardTitle>
              </CardHeader>
              <CardContent>
                {leadSources.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-gray-500">
                    No data available
                  </div>
                ) : (
                  <div className="space-y-4">
                    {leadSources.map((source, index) => (
                      <div
                        key={source.source}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: COLORS[index % COLORS.length] }}
                          />
                          <div>
                            <p className="font-medium text-gray-800">
                              {source.source}
                            </p>
                            <p className="text-xs text-gray-500">
                              {source.leads} leads • {source.closed} closed
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-gray-800">
                            {formatFullCurrency(source.revenue)}
                          </p>
                          <p className="text-xs text-gray-500">
                            {source.conversion_rate}% conversion
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Client Status Summary */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg">Client Pipeline</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
              <p className="text-sm text-blue-600 font-medium">Potential</p>
              <p className="text-3xl font-bold text-blue-700 mt-1">
                {summary?.potential_clients || 0}
              </p>
              <p className="text-xs text-blue-500 mt-1">In pipeline</p>
            </div>
            <div className="p-4 bg-green-50 rounded-xl border border-green-100">
              <p className="text-sm text-green-600 font-medium">Closed</p>
              <p className="text-3xl font-bold text-green-700 mt-1">
                {summary?.closed_clients || 0}
              </p>
              <p className="text-xs text-green-500 mt-1">Won deals</p>
            </div>
            <div className="p-4 bg-red-50 rounded-xl border border-red-100">
              <p className="text-sm text-red-600 font-medium">Lost</p>
              <p className="text-3xl font-bold text-red-700 mt-1">
                {summary?.lost_clients || 0}
              </p>
              <p className="text-xs text-red-500 mt-1">Not converted</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Reports;
