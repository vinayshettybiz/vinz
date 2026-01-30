import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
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
import { Separator } from "../components/ui/separator";
import { toast } from "sonner";
import {
  ArrowLeft,
  Plus,
  Calendar,
  MapPin,
  Phone,
  Mail,
  IndianRupee,
  Edit2,
  Trash2,
  Loader2,
  CreditCard,
  Package,
  Receipt,
  AlertCircle,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const PAYMENT_STAGES = ["Advance", "2nd Payment", "Final Payment"];
const PAYMENT_MODES = ["Cash", "UPI", "Bank Transfer", "Card"];
const ACCOUNTS = ["HDFC", "ICICI", "SBI", "Cash", "Other"];
const ADDON_TYPES = ["Drone", "Extra Photographer", "Album Upgrade", "Pre-Wedding", "Same Day Edit", "Other"];

const LEAD_SOURCES = [
  "WedMeGood",
  "Instagram",
  "Referral",
  "Direct Call",
  "Website",
  "Other",
];

const LOST_REASONS = [
  "Cost Too High",
  "Date Not Available",
  "Chose Another Vendor",
  "No Response",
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

const ClientDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [client, setClient] = useState(null);
  const [payments, setPayments] = useState([]);
  const [addons, setAddons] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isAddonModalOpen, setIsAddonModalOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  const [editData, setEditData] = useState({});
  const [paymentData, setPaymentData] = useState({
    payment_stage: "",
    amount_received: "",
    mode_of_payment: "",
    account_received_in: "",
    date_received: new Date().toISOString().split("T")[0],
  });
  const [addonData, setAddonData] = useState({
    addon_type: "",
    cost: "",
    gst_applicable: false,
    added_date: new Date().toISOString().split("T")[0],
  });

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    try {
      const [clientRes, paymentsRes, addonsRes, usersRes] = await Promise.all([
        axios.get(`${API}/clients/${id}`),
        axios.get(`${API}/payments/${id}`),
        axios.get(`${API}/addons/${id}`),
        axios.get(`${API}/users`),
      ]);
      setClient(clientRes.data);
      setPayments(paymentsRes.data);
      setAddons(addonsRes.data);
      setUsers(usersRes.data);
      setEditData(clientRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to load client data");
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateClient = async (e) => {
    e.preventDefault();
    if (editData.status === "Lost" && !editData.lost_reason) {
      toast.error("Please select a reason for lost client");
      return;
    }

    setFormLoading(true);
    try {
      await axios.put(`${API}/clients/${id}`, {
        customer_name: editData.customer_name,
        event_date: editData.event_date,
        events: editData.events,
        location: editData.location,
        email: editData.email,
        phone: editData.phone,
        quoted_amount: parseFloat(editData.quoted_amount),
        gst_applicable_amount: parseFloat(editData.gst_applicable_amount),
        sales_agent_id: editData.sales_agent_id,
        lead_source: editData.lead_source,
        status: editData.status,
        lost_reason: editData.status === "Lost" ? editData.lost_reason : null,
      });
      toast.success("Client updated successfully");
      setIsEditModalOpen(false);
      fetchData();
    } catch (error) {
      console.error("Error updating client:", error);
      toast.error("Failed to update client");
    } finally {
      setFormLoading(false);
    }
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    if (!paymentData.payment_stage || !paymentData.amount_received) {
      toast.error("Please fill all required fields");
      return;
    }

    setFormLoading(true);
    try {
      await axios.post(`${API}/payments`, {
        ...paymentData,
        client_id: id,
        amount_received: parseFloat(paymentData.amount_received),
      });
      toast.success("Payment added successfully");
      setIsPaymentModalOpen(false);
      setPaymentData({
        payment_stage: "",
        amount_received: "",
        mode_of_payment: "",
        account_received_in: "",
        date_received: new Date().toISOString().split("T")[0],
      });
      fetchData();
    } catch (error) {
      console.error("Error adding payment:", error);
      toast.error("Failed to add payment");
    } finally {
      setFormLoading(false);
    }
  };

  const handleAddAddon = async (e) => {
    e.preventDefault();
    if (!addonData.addon_type || !addonData.cost) {
      toast.error("Please fill all required fields");
      return;
    }

    setFormLoading(true);
    try {
      await axios.post(`${API}/addons`, {
        ...addonData,
        client_id: id,
        cost: parseFloat(addonData.cost),
      });
      toast.success("Add-on added successfully");
      setIsAddonModalOpen(false);
      setAddonData({
        addon_type: "",
        cost: "",
        gst_applicable: false,
        added_date: new Date().toISOString().split("T")[0],
      });
      fetchData();
    } catch (error) {
      console.error("Error adding add-on:", error);
      toast.error("Failed to add add-on");
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeletePayment = async (paymentId) => {
    if (user.role !== "admin") {
      toast.error("Only admins can delete payments");
      return;
    }
    try {
      await axios.delete(`${API}/payments/${paymentId}`);
      toast.success("Payment deleted");
      fetchData();
    } catch (error) {
      toast.error("Failed to delete payment");
    }
  };

  const handleDeleteAddon = async (addonId) => {
    if (user.role !== "admin") {
      toast.error("Only admins can delete add-ons");
      return;
    }
    try {
      await axios.delete(`${API}/addons/${addonId}`);
      toast.success("Add-on deleted");
      fetchData();
    } catch (error) {
      toast.error("Failed to delete add-on");
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      Potential: "bg-blue-50 text-blue-700 border-blue-200",
      Closed: "bg-green-50 text-green-700 border-green-200",
      Lost: "bg-red-50 text-red-700 border-red-200",
    };
    return (
      <Badge variant="outline" className={`${styles[status]} font-medium`}>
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

  if (!client) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Client not found</p>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="client-detail">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/")}
          className="hover:bg-gray-100"
          data-testid="back-btn"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
      </div>

      {/* Client Info Card */}
      <Card className="border-gray-100">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <CardTitle className="font-playfair text-2xl text-gray-800">
                {client.customer_name}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-gray-500">
                <span className="flex items-center gap-1">
                  <Mail className="w-4 h-4" />
                  {client.email}
                </span>
                <span className="flex items-center gap-1">
                  <Phone className="w-4 h-4" />
                  {client.phone}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {getStatusBadge(client.status)}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsEditModalOpen(true)}
                data-testid="edit-client-btn"
              >
                <Edit2 className="w-4 h-4 mr-2" />
                Edit
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <p className="text-xs uppercase text-gray-500 mb-1">Event</p>
              <p className="text-sm font-medium text-gray-800">{client.events}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-gray-500 mb-1">Date</p>
              <p className="text-sm font-medium text-gray-800 flex items-center gap-1">
                <Calendar className="w-4 h-4 text-gray-400" />
                {client.event_date}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase text-gray-500 mb-1">Location</p>
              <p className="text-sm font-medium text-gray-800 flex items-center gap-1">
                <MapPin className="w-4 h-4 text-gray-400" />
                {client.location}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase text-gray-500 mb-1">Sales Agent</p>
              <p className="text-sm font-medium text-gray-800">{client.sales_agent_name}</p>
            </div>
          </div>

          {client.status === "Lost" && client.lost_reason && (
            <div className="mt-4 p-3 bg-red-50 rounded-lg border border-red-100">
              <p className="text-sm text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Lost Reason: {client.lost_reason}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Financial Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-gray-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <Receipt className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Quoted Amount</p>
                <p className="text-lg font-semibold text-gray-800">
                  {formatCurrency(client.quoted_amount)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">GST @18%</p>
                <p className="text-lg font-semibold text-gray-800">
                  {formatCurrency(client.gst_amount)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center">
                <CreditCard className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Total Received</p>
                <p className="text-lg font-semibold text-gray-800">
                  {formatCurrency(client.total_payments)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Balance</p>
                <p className="text-lg font-semibold text-gray-800">
                  {formatCurrency(client.balance_amount)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payments & Add-ons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payments */}
        <Card className="border-gray-100">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Payments</CardTitle>
              <Button
                size="sm"
                onClick={() => setIsPaymentModalOpen(true)}
                className="bg-[#7C9082] hover:bg-[#6B7F70]"
                data-testid="add-payment-btn"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">
                No payments recorded
              </p>
            ) : (
              <div className="space-y-3">
                {payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        {payment.payment_stage}
                      </p>
                      <p className="text-xs text-gray-500">
                        {payment.mode_of_payment} • {payment.account_received_in} •{" "}
                        {payment.date_received}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-green-600">
                        {formatCurrency(payment.amount_received)}
                      </span>
                      {user.role === "admin" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeletePayment(payment.id)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Add-ons */}
        <Card className="border-gray-100">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Add-ons</CardTitle>
              <Button
                size="sm"
                onClick={() => setIsAddonModalOpen(true)}
                className="bg-[#E09F7D] hover:bg-[#d08d6b]"
                data-testid="add-addon-btn"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {addons.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">
                No add-ons added
              </p>
            ) : (
              <div className="space-y-3">
                {addons.map((addon) => (
                  <div
                    key={addon.id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        {addon.addon_type}
                      </p>
                      <p className="text-xs text-gray-500">
                        {addon.added_date}
                        {addon.gst_applicable && (
                          <span className="ml-2 text-amber-600">
                            +GST: {formatCurrency(addon.gst_amount)}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#E09F7D]">
                        {formatCurrency(addon.total_cost)}
                      </span>
                      {user.role === "admin" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteAddon(addon.id)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Client Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-playfair text-2xl">Edit Client</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleUpdateClient} className="space-y-6 mt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Customer Name</Label>
                <Input
                  value={editData.customer_name || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, customer_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={editData.email || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, email: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  value={editData.phone || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, phone: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Location</Label>
                <Input
                  value={editData.location || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, location: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Event Date</Label>
                <Input
                  type="date"
                  value={editData.event_date || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, event_date: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Events</Label>
                <Input
                  value={editData.events || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, events: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Quoted Amount (Pre-GST)</Label>
                <Input
                  type="number"
                  value={editData.quoted_amount || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, quoted_amount: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>GST Applicable Amount</Label>
                <Input
                  type="number"
                  value={editData.gst_applicable_amount || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      gst_applicable_amount: e.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Sales Agent</Label>
                <Select
                  value={editData.sales_agent_id || ""}
                  onValueChange={(value) =>
                    setEditData({ ...editData, sales_agent_id: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {users
                      .filter((u) => u.role === "sales_agent" || u.role === "admin")
                      .map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Lead Source</Label>
                <Select
                  value={editData.lead_source || ""}
                  onValueChange={(value) =>
                    setEditData({ ...editData, lead_source: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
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
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={editData.status || ""}
                  onValueChange={(value) =>
                    setEditData({ ...editData, status: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Potential">Potential</SelectItem>
                    <SelectItem value="Closed">Closed</SelectItem>
                    <SelectItem value="Lost">Lost</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {editData.status === "Lost" && (
                <div className="space-y-2">
                  <Label>Lost Reason *</Label>
                  <Select
                    value={editData.lost_reason || ""}
                    onValueChange={(value) =>
                      setEditData({ ...editData, lost_reason: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select reason" />
                    </SelectTrigger>
                    <SelectContent>
                      {LOST_REASONS.map((reason) => (
                        <SelectItem key={reason} value={reason}>
                          {reason}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="bg-[#7C9082] hover:bg-[#6B7F70]"
                data-testid="save-client-btn"
              >
                {formLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Payment Modal */}
      <Dialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-playfair text-xl">Add Payment</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAddPayment} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Payment Stage *</Label>
              <Select
                value={paymentData.payment_stage}
                onValueChange={(value) =>
                  setPaymentData({ ...paymentData, payment_stage: value })
                }
              >
                <SelectTrigger data-testid="payment-stage-select">
                  <SelectValue placeholder="Select stage" />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_STAGES.map((stage) => (
                    <SelectItem key={stage} value={stage}>
                      {stage}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Amount *</Label>
              <Input
                type="number"
                value={paymentData.amount_received}
                onChange={(e) =>
                  setPaymentData({ ...paymentData, amount_received: e.target.value })
                }
                placeholder="Enter amount"
                data-testid="payment-amount-input"
              />
            </div>

            <div className="space-y-2">
              <Label>Mode of Payment</Label>
              <Select
                value={paymentData.mode_of_payment}
                onValueChange={(value) =>
                  setPaymentData({ ...paymentData, mode_of_payment: value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select mode" />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {mode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Account Received In</Label>
              <Select
                value={paymentData.account_received_in}
                onValueChange={(value) =>
                  setPaymentData({ ...paymentData, account_received_in: value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {ACCOUNTS.map((acc) => (
                    <SelectItem key={acc} value={acc}>
                      {acc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Date Received</Label>
              <Input
                type="date"
                value={paymentData.date_received}
                onChange={(e) =>
                  setPaymentData({ ...paymentData, date_received: e.target.value })
                }
              />
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsPaymentModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="bg-[#7C9082] hover:bg-[#6B7F70]"
                data-testid="submit-payment-btn"
              >
                {formLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add Payment"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Add-on Modal */}
      <Dialog open={isAddonModalOpen} onOpenChange={setIsAddonModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-playfair text-xl">Add Add-on</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAddAddon} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Add-on Type *</Label>
              <Select
                value={addonData.addon_type}
                onValueChange={(value) =>
                  setAddonData({ ...addonData, addon_type: value })
                }
              >
                <SelectTrigger data-testid="addon-type-select">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {ADDON_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Cost (Pre-GST) *</Label>
              <Input
                type="number"
                value={addonData.cost}
                onChange={(e) =>
                  setAddonData({ ...addonData, cost: e.target.value })
                }
                placeholder="Enter cost"
                data-testid="addon-cost-input"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="gst_applicable"
                checked={addonData.gst_applicable}
                onChange={(e) =>
                  setAddonData({ ...addonData, gst_applicable: e.target.checked })
                }
                className="w-4 h-4 rounded border-gray-300"
              />
              <Label htmlFor="gst_applicable">GST Applicable (18%)</Label>
            </div>

            <div className="space-y-2">
              <Label>Date Added</Label>
              <Input
                type="date"
                value={addonData.added_date}
                onChange={(e) =>
                  setAddonData({ ...addonData, added_date: e.target.value })
                }
              />
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddonModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="bg-[#E09F7D] hover:bg-[#d08d6b]"
                data-testid="submit-addon-btn"
              >
                {formLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add Add-on"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientDetail;
