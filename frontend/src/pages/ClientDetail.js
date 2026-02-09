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
  DialogDescription,
} from "../components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Label } from "../components/ui/label";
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
  Loader2,
  CreditCard,
  Receipt,
  AlertCircle,
  Lock,
  CheckCircle,
  XCircle,
  ArrowRight,
  FileText,
  Package,
  ClipboardList,
} from "lucide-react";
import QuoteBuilder from "../components/QuoteBuilder";
import DeliverableTracker from "../components/DeliverableTracker";
import ProductionHandoff from "../components/ProductionHandoff";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// Fixed values from backend
const VALID_STATUSES = ["Potential", "Awaiting Advance", "Closed", "Lost"];
const VALID_LOST_REASONS = [
  "Budget issue",
  "Others are better",
  "Delayed follow-up",
  "Services not matching competitor",
  "Rude client / self rejected",
  "We are super busy – no bandwidth"
];
const PAYMENT_STAGES = ["Advance", "2nd Payment", "Final Payment"];
const PAYMENT_MODES = ["Cash", "UPI", "Bank Transfer", "Card"];
const ACCOUNTS = ["HDFC", "ICICI", "SBI", "Cash", "Other"];
const ADDON_TYPES = ["Drone", "Extra Photographer", "Album Upgrade", "Pre-Wedding", "Same Day Edit", "Other"];
const LEAD_SOURCES = ["WedMeGood", "Instagram", "Referral", "Direct Call", "Website", "Other"];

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
  const isAdmin = user?.role === "admin";
  
  const [client, setClient] = useState(null);
  const [payments, setPayments] = useState([]);
  const [addons, setAddons] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isAddonModalOpen, setIsAddonModalOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  const [editData, setEditData] = useState({});
  const [statusData, setStatusData] = useState({
    status: "",
    lost_reason: "",
    production_approval: "",
    gst_applicable_amount: "",
  });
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
      const [clientRes, paymentsRes, addonsRes] = await Promise.all([
        axios.get(`${API}/clients/${id}`),
        axios.get(`${API}/payments/${id}`),
        axios.get(`${API}/addons/${id}`),
      ]);
      setClient(clientRes.data);
      setPayments(paymentsRes.data);
      setAddons(addonsRes.data);
      setEditData(clientRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
      if (error.response?.status === 403) {
        toast.error("Access denied");
      } else {
        toast.error("Failed to load client data");
      }
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateClient = async (e) => {
    e.preventDefault();
    setFormLoading(true);
    try {
      await axios.put(`${API}/clients/${id}`, {
        customer_name: editData.customer_name,
        event_date: editData.event_date,
        events: editData.events,
        location: editData.location,
        email: editData.email,
        phone: editData.phone,
        quoted_amount: client.quote_locked ? undefined : parseFloat(editData.quoted_amount),
        gst_applicable_amount: client.quote_locked ? undefined : parseFloat(editData.gst_applicable_amount),
        lead_source: editData.lead_source,
      });
      toast.success("Client updated successfully");
      setIsEditModalOpen(false);
      fetchData();
    } catch (error) {
      console.error("Error updating client:", error);
      toast.error(error.response?.data?.detail || "Failed to update client");
    } finally {
      setFormLoading(false);
    }
  };

  const handleChangeStatus = async (e) => {
    e.preventDefault();
    
    // Validate
    if (statusData.status === "Lost" && !statusData.lost_reason) {
      toast.error("Please select a reason for Lost status");
      return;
    }
    
    if (statusData.lost_reason === "We are super busy – no bandwidth" && !statusData.production_approval) {
      toast.error("Production Manager approval is required for this reason");
      return;
    }

    // Validate GST amount for Awaiting Advance
    if (statusData.status === "Awaiting Advance" && !statusData.gst_applicable_amount) {
      toast.error("Please enter the GST Applicable Amount");
      return;
    }

    setFormLoading(true);
    try {
      const payload = {
        status: statusData.status,
        lost_reason: statusData.status === "Lost" ? statusData.lost_reason : null,
        production_approval: statusData.lost_reason === "We are super busy – no bandwidth" ? statusData.production_approval : null,
      };
      
      // Add GST amount if moving to Awaiting Advance
      if (statusData.status === "Awaiting Advance") {
        payload.gst_applicable_amount = parseFloat(statusData.gst_applicable_amount);
      }
      
      await axios.post(`${API}/clients/${id}/status`, payload);
      toast.success(`Status changed to ${statusData.status}`);
      setIsStatusModalOpen(false);
      setStatusData({ status: "", lost_reason: "", production_approval: "", gst_applicable_amount: "" });
      fetchData();
    } catch (error) {
      console.error("Error changing status:", error);
      toast.error(error.response?.data?.detail || "Failed to change status");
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
      toast.error(error.response?.data?.detail || "Failed to add payment");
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
      toast.error(error.response?.data?.detail || "Failed to add add-on");
    } finally {
      setFormLoading(false);
    }
  };

  const openStatusModal = (targetStatus) => {
    setStatusData({ status: targetStatus, lost_reason: "", production_approval: "" });
    setIsStatusModalOpen(true);
  };

  const getStatusBadge = (status) => {
    const styles = {
      "Potential": "bg-blue-50 text-blue-700 border-blue-200",
      "Awaiting Advance": "bg-amber-50 text-amber-700 border-amber-200",
      "Closed": "bg-green-50 text-green-700 border-green-200",
      "Lost": "bg-red-50 text-red-700 border-red-200",
    };
    return (
      <Badge variant="outline" className={`${styles[status] || styles["Potential"]} font-medium`}>
        {status}
      </Badge>
    );
  };

  // Determine available payment stages based on status
  const getAvailablePaymentStages = () => {
    if (client?.status === "Awaiting Advance") {
      const hasAdvance = payments.some(p => p.payment_stage === "Advance");
      return hasAdvance ? [] : ["Advance"];
    }
    if (client?.status === "Closed") {
      return ["2nd Payment", "Final Payment"];
    }
    return [];
  };

  // Determine next possible status actions
  const getStatusActions = () => {
    if (!client) return [];
    
    const currentStatus = client.status;
    const actions = [];
    
    if (currentStatus === "Potential") {
      actions.push({ label: "Close Quote (Move to Awaiting Advance)", status: "Awaiting Advance", variant: "default" });
      actions.push({ label: "Mark as Lost", status: "Lost", variant: "destructive" });
    }
    else if (currentStatus === "Awaiting Advance") {
      const hasAdvance = payments.some(p => p.payment_stage === "Advance");
      if (hasAdvance) {
        actions.push({ label: "Mark as Closed", status: "Closed", variant: "default" });
      }
      actions.push({ label: "Mark as Lost", status: "Lost", variant: "destructive" });
    }
    else if (currentStatus === "Closed") {
      // No forward status from Closed
    }
    else if (currentStatus === "Lost") {
      actions.push({ label: "Reopen as Potential", status: "Potential", variant: "outline" });
    }
    
    return actions;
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

  const availablePaymentStages = getAvailablePaymentStages();
  const statusActions = getStatusActions();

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
              <div className="flex items-center gap-3">
                <CardTitle className="font-playfair text-2xl text-gray-800">
                  {client.customer_name}
                </CardTitle>
                {client.quote_locked && (
                  <span className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded-full">
                    <Lock className="w-3 h-3" />
                    Quote Locked
                  </span>
                )}
              </div>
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
              {!isAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditModalOpen(true)}
                  data-testid="edit-client-btn"
                >
                  <Edit2 className="w-4 h-4 mr-2" />
                  Edit
                </Button>
              )}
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
                {client.production_approval && (
                  <span className="ml-2 text-xs bg-red-100 px-2 py-0.5 rounded">
                    Production Approval: {client.production_approval}
                  </span>
                )}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Status Workflow Actions - Sales Agent Only */}
      {!isAdmin && statusActions.length > 0 && (
        <Card className="border-gray-100 bg-gradient-to-r from-gray-50 to-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <ArrowRight className="w-5 h-5 text-gray-400" />
              Status Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              {statusActions.map((action, idx) => (
                <Button
                  key={idx}
                  variant={action.variant}
                  onClick={() => openStatusModal(action.status)}
                  className={action.variant === "destructive" ? "bg-red-500 hover:bg-red-600" : ""}
                  data-testid={`status-action-${action.status.toLowerCase().replace(/\s/g, '-')}`}
                >
                  {action.status === "Closed" && <CheckCircle className="w-4 h-4 mr-2" />}
                  {action.status === "Lost" && <XCircle className="w-4 h-4 mr-2" />}
                  {action.label}
                </Button>
              ))}
              
              {client.status === "Awaiting Advance" && !payments.some(p => p.payment_stage === "Advance") && (
                <p className="text-sm text-amber-600 flex items-center gap-1 ml-2">
                  <AlertCircle className="w-4 h-4" />
                  Add Advance payment to move to Closed
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Financial Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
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
              <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center">
                <Plus className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Add-ons Total</p>
                <p className="text-lg font-semibold text-gray-800">
                  {formatCurrency(client.total_addons)}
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

      {/* Tabs for Quote, Payments, Deliverables, Production Handoff */}
      <Tabs defaultValue={client.status === "Potential" ? "quote" : "payments"} className="w-full">
        <TabsList className="grid w-full grid-cols-4 lg:grid-cols-4">
          <TabsTrigger value="quote" className="flex items-center gap-1">
            <FileText className="w-4 h-4" />
            <span className="hidden sm:inline">Quote</span>
          </TabsTrigger>
          <TabsTrigger value="payments" className="flex items-center gap-1">
            <CreditCard className="w-4 h-4" />
            <span className="hidden sm:inline">Payments</span>
          </TabsTrigger>
          <TabsTrigger value="deliverables" className="flex items-center gap-1">
            <Package className="w-4 h-4" />
            <span className="hidden sm:inline">Deliverables</span>
          </TabsTrigger>
          <TabsTrigger value="production" className="flex items-center gap-1">
            <ClipboardList className="w-4 h-4" />
            <span className="hidden sm:inline">Production</span>
          </TabsTrigger>
        </TabsList>

        {/* Quote Tab */}
        <TabsContent value="quote" className="mt-6">
          <QuoteBuilder 
            clientId={id} 
            clientData={client} 
            isLocked={client.quote_locked}
            onUpdate={fetchData}
          />
        </TabsContent>

        {/* Payments & Add-ons Tab */}
        <TabsContent value="payments" className="mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Payments */}
            <Card className="border-gray-100">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold">Payments</CardTitle>
                  {!isAdmin && availablePaymentStages.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => setIsPaymentModalOpen(true)}
                      className="bg-[#7C9082] hover:bg-[#6B7F70]"
                      data-testid="add-payment-btn"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add {availablePaymentStages[0]}
                    </Button>
                  )}
                </div>
                {!isAdmin && client.status === "Potential" && (
                  <p className="text-xs text-amber-600 mt-1">
                    Close quote first to enable payments
                  </p>
                )}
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
                        <span className="font-semibold text-green-600">
                          {formatCurrency(payment.amount_received)}
                        </span>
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
                  {!isAdmin && (
                    <Button
                      size="sm"
                      onClick={() => setIsAddonModalOpen(true)}
                      className="bg-[#E09F7D] hover:bg-[#d08d6b]"
                      data-testid="add-addon-btn"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  )}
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
                        <span className="font-semibold text-[#E09F7D]">
                          {formatCurrency(addon.total_cost)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Deliverables Tab */}
        <TabsContent value="deliverables" className="mt-6">
          <DeliverableTracker 
            clientId={id} 
            clientStatus={client.status}
          />
        </TabsContent>

        {/* Production Handoff Tab */}
        <TabsContent value="production" className="mt-6">
          <ProductionHandoff 
            clientId={id}
            clientStatus={client.status}
            isAdmin={isAdmin}
          />
        </TabsContent>
      </Tabs>

      {/* Edit Client Modal - Sales Agent Only */}
      {!isAdmin && (
        <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-playfair text-2xl">Edit Client</DialogTitle>
              {client.quote_locked && (
                <DialogDescription className="text-amber-600">
                  Quote fields (Quoted Amount, GST Applicable Amount) are locked after status moves to Awaiting Advance.
                </DialogDescription>
              )}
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
                  <Label>
                    Quoted Amount (Pre-GST)
                    {client.quote_locked && <Lock className="w-3 h-3 inline ml-1 text-amber-500" />}
                  </Label>
                  <Input
                    type="number"
                    value={editData.quoted_amount || ""}
                    onChange={(e) =>
                      setEditData({ ...editData, quoted_amount: e.target.value })
                    }
                    disabled={client.quote_locked}
                    className={client.quote_locked ? "bg-gray-100" : ""}
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    GST Applicable Amount
                    {client.quote_locked && <Lock className="w-3 h-3 inline ml-1 text-amber-500" />}
                  </Label>
                  <Input
                    type="number"
                    value={editData.gst_applicable_amount || ""}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        gst_applicable_amount: e.target.value,
                      })
                    }
                    disabled={client.quote_locked}
                    className={client.quote_locked ? "bg-gray-100" : ""}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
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
      )}

      {/* Status Change Modal - Sales Agent Only */}
      {!isAdmin && (
        <Dialog open={isStatusModalOpen} onOpenChange={setIsStatusModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-playfair text-xl">
                Change Status to: {statusData.status}
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleChangeStatus} className="space-y-4 mt-4">
              {statusData.status === "Lost" && (
                <>
                  <div className="space-y-2">
                    <Label>Lost Reason *</Label>
                    <Select
                      value={statusData.lost_reason}
                      onValueChange={(value) =>
                        setStatusData({ ...statusData, lost_reason: value, production_approval: "" })
                      }
                    >
                      <SelectTrigger data-testid="select-lost-reason">
                        <SelectValue placeholder="Select reason" />
                      </SelectTrigger>
                      <SelectContent>
                        {VALID_LOST_REASONS.map((reason) => (
                          <SelectItem key={reason} value={reason}>
                            {reason}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {statusData.lost_reason === "We are super busy – no bandwidth" && (
                    <div className="space-y-2">
                      <Label>Production Manager Approval *</Label>
                      <Select
                        value={statusData.production_approval}
                        onValueChange={(value) =>
                          setStatusData({ ...statusData, production_approval: value })
                        }
                      >
                        <SelectTrigger data-testid="select-production-approval">
                          <SelectValue placeholder="Select approval" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Yes">Yes - Approved</SelectItem>
                          <SelectItem value="No">No - Not Approved</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-amber-600">
                        This reason requires Production Manager approval before proceeding.
                      </p>
                    </div>
                  )}
                </>
              )}

              {statusData.status === "Awaiting Advance" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>GST Applicable Amount *</Label>
                    <Input
                      type="number"
                      value={statusData.gst_applicable_amount}
                      onChange={(e) =>
                        setStatusData({ ...statusData, gst_applicable_amount: e.target.value })
                      }
                      placeholder="Enter amount on which GST (18%) will apply"
                      data-testid="input-gst-applicable"
                    />
                    <p className="text-xs text-gray-500">
                      GST @18% will be calculated: ₹{((parseFloat(statusData.gst_applicable_amount) || 0) * 0.18).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="p-4 bg-amber-50 rounded-lg border border-amber-100">
                    <p className="text-sm text-amber-700">
                      <strong>Important:</strong> Moving to "Awaiting Advance" will lock the quote fields.
                      You won't be able to modify Quoted Amount or GST Applicable Amount after this.
                    </p>
                  </div>
                </div>
              )}

              {statusData.status === "Closed" && (
                <div className="p-4 bg-green-50 rounded-lg border border-green-100">
                  <p className="text-sm text-green-700">
                    <strong>Confirmed:</strong> Advance payment has been received.
                    Client will be marked as Closed and remaining payments (2nd, Final) will be enabled.
                  </p>
                </div>
              )}

              {statusData.status === "Potential" && (
                <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
                  <p className="text-sm text-blue-700">
                    <strong>Reopening:</strong> Client will be moved back to Potential status.
                    You can restart the sales process.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsStatusModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={formLoading}
                  className={statusData.status === "Lost" ? "bg-red-500 hover:bg-red-600" : "bg-[#7C9082] hover:bg-[#6B7F70]"}
                  data-testid="confirm-status-btn"
                >
                  {formLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : `Confirm ${statusData.status}`}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Add Payment Modal - Sales Agent Only */}
      {!isAdmin && (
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
                    {availablePaymentStages.map((stage) => (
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
      )}

      {/* Add Add-on Modal - Sales Agent Only */}
      {!isAdmin && (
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
      )}
    </div>
  );
};

export default ClientDetail;
