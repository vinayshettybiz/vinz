import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { toast } from "sonner";
import {
  Plus,
  Users,
  Trash2,
  Loader2,
  Shield,
  UserCircle,
  Percent,
  Edit2,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const formatCurrency = (amount) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

const UserManagement = () => {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [agentPerformance, setAgentPerformance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [deleteUserId, setDeleteUserId] = useState(null);
  const [editingUser, setEditingUser] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    username: "",
    password: "",
    role: "sales_agent",
    commission_type: "",
    commission_percentage: "",
  });

  const [editData, setEditData] = useState({
    name: "",
    commission_type: "",
    commission_percentage: "",
  });

  useEffect(() => {
    if (currentUser?.role !== "admin") {
      toast.error("Access denied - Admin only");
      navigate("/");
      return;
    }
    fetchData();
  }, [currentUser, navigate]);

  const fetchData = async () => {
    try {
      const [usersRes, performanceRes] = await Promise.all([
        axios.get(`${API}/users`),
        axios.get(`${API}/reports/agent-performance`),
      ]);
      setUsers(usersRes.data);
      setAgentPerformance(performanceRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.username || !formData.password) {
      toast.error("Please fill all required fields");
      return;
    }

    if (formData.role === "sales_agent" && !formData.commission_type) {
      toast.error("Commission type is required for sales agents");
      return;
    }

    if (formData.commission_type === "percentage" && !formData.commission_percentage) {
      toast.error("Please enter commission percentage");
      return;
    }

    setFormLoading(true);
    try {
      await axios.post(`${API}/users`, {
        ...formData,
        commission_percentage: formData.commission_type === "percentage" 
          ? parseFloat(formData.commission_percentage) 
          : null,
      });
      toast.success("Sales agent created successfully");
      setIsCreateModalOpen(false);
      resetForm();
      fetchData();
    } catch (error) {
      console.error("Error creating user:", error);
      toast.error(error.response?.data?.detail || "Failed to create user");
    } finally {
      setFormLoading(false);
    }
  };

  const handleEditUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;

    if (editData.commission_type === "percentage" && !editData.commission_percentage) {
      toast.error("Please enter commission percentage");
      return;
    }

    setFormLoading(true);
    try {
      await axios.put(`${API}/users/${editingUser.id}`, {
        name: editData.name,
        commission_type: editData.commission_type,
        commission_percentage: editData.commission_type === "percentage"
          ? parseFloat(editData.commission_percentage)
          : null,
      });
      toast.success("User updated successfully");
      setIsEditModalOpen(false);
      setEditingUser(null);
      fetchData();
    } catch (error) {
      console.error("Error updating user:", error);
      toast.error(error.response?.data?.detail || "Failed to update user");
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUserId) return;

    try {
      await axios.delete(`${API}/users/${deleteUserId}`);
      toast.success("User deleted successfully");
      fetchData();
    } catch (error) {
      console.error("Error deleting user:", error);
      toast.error("Failed to delete user");
    } finally {
      setDeleteUserId(null);
    }
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setEditData({
      name: user.name,
      commission_type: user.commission_type || "none",
      commission_percentage: user.commission_percentage || "",
    });
    setIsEditModalOpen(true);
  };

  const resetForm = () => {
    setFormData({
      name: "",
      username: "",
      password: "",
      role: "sales_agent",
      commission_type: "",
      commission_percentage: "",
    });
  };

  const getAgentStats = (agentId) => {
    return agentPerformance.find((a) => a.agent_id === agentId) || null;
  };

  if (currentUser?.role !== "admin") {
    return null;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#7C9082]" />
      </div>
    );
  }

  const admins = users.filter((u) => u.role === "admin");
  const agents = users.filter((u) => u.role === "sales_agent");

  return (
    <div className="space-y-6" data-testid="user-management">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-playfair text-3xl font-semibold text-gray-800">
            User Management
          </h1>
          <p className="text-gray-500 mt-1">
            Manage sales agents and their commission settings
          </p>
        </div>
        <Button
          onClick={() => setIsCreateModalOpen(true)}
          className="bg-[#7C9082] hover:bg-[#6B7F70] text-white rounded-xl"
          data-testid="add-user-btn"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Sales Agent
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="border-gray-100">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center">
                <Shield className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Admins</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {admins.length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Sales Agents</p>
                <p className="text-2xl font-semibold text-gray-800">
                  {agents.length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sales Agents List */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg">Sales Agents</CardTitle>
        </CardHeader>
        <CardContent>
          {agents.length === 0 ? (
            <p className="text-center text-gray-500 py-6">
              No sales agents yet. Click "Add Sales Agent" to create one.
            </p>
          ) : (
            <div className="space-y-4">
              {agents.map((user) => {
                const stats = getAgentStats(user.id);
                return (
                  <div
                    key={user.id}
                    className="p-4 bg-gray-50 rounded-xl"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-[#7C9082]/10 flex items-center justify-center">
                          <UserCircle className="w-6 h-6 text-[#7C9082]" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-800">{user.name}</p>
                          <p className="text-sm text-gray-500">@{user.username}</p>
                        </div>
                      </div>
                      
                      <div className="flex flex-wrap items-center gap-3">
                        {/* Commission Badge */}
                        <Badge
                          variant="outline"
                          className={
                            user.commission_type === "percentage"
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                          }
                        >
                          <Percent className="w-3 h-3 mr-1" />
                          {user.commission_type === "percentage"
                            ? `${user.commission_percentage}% Commission`
                            : "No Commission"}
                        </Badge>
                        
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(user)}
                          data-testid={`edit-user-${user.id}`}
                        >
                          <Edit2 className="w-4 h-4 mr-1" />
                          Edit
                        </Button>
                        
                        {user.id !== currentUser.id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteUserId(user.id)}
                            className="text-red-500 hover:text-red-700 hover:bg-red-50"
                            data-testid={`delete-user-${user.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Agent Stats */}
                    {stats && (
                      <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-4 pt-4 border-t border-gray-200">
                        <div>
                          <p className="text-xs text-gray-500">Leads</p>
                          <p className="font-semibold text-gray-800">{stats.leads_generated}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Closed</p>
                          <p className="font-semibold text-green-600">{stats.deals_closed}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Conversion</p>
                          <p className="font-semibold text-gray-800">{stats.conversion_rate}%</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Revenue</p>
                          <p className="font-semibold text-gray-800">{formatCurrency(stats.net_revenue)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Commission Earned</p>
                          <p className="font-semibold text-purple-600">{formatCurrency(stats.commission_earned)}</p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Admins List */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg">Administrators</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {admins.map((user) => (
              <div
                key={user.id}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-xl"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
                    <Shield className="w-6 h-6 text-purple-600" />
                  </div>
                  <div>
                    <p className="font-medium text-gray-800">{user.name}</p>
                    <p className="text-sm text-gray-500">@{user.username}</p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="bg-purple-50 text-purple-700 border-purple-200"
                >
                  Admin
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Create User Modal */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-playfair text-2xl">
              Add Sales Agent
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateUser} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Full Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="Enter full name"
                data-testid="input-user-name"
              />
            </div>

            <div className="space-y-2">
              <Label>Username *</Label>
              <Input
                value={formData.username}
                onChange={(e) =>
                  setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/\s/g, '') })
                }
                placeholder="Enter username (no spaces)"
                data-testid="input-user-username"
              />
              <p className="text-xs text-gray-500">
                This will be used to login. No spaces allowed.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Password *</Label>
              <Input
                type="password"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                placeholder="Create a password"
                data-testid="input-user-password"
              />
            </div>

            <div className="space-y-2">
              <Label>Commission Type *</Label>
              <Select
                value={formData.commission_type}
                onValueChange={(value) =>
                  setFormData({ ...formData, commission_type: value, commission_percentage: "" })
                }
              >
                <SelectTrigger data-testid="select-commission-type">
                  <SelectValue placeholder="Select commission type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Percentage-based</SelectItem>
                  <SelectItem value="none">No Commission</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formData.commission_type === "percentage" && (
              <div className="space-y-2">
                <Label>Commission Percentage *</Label>
                <div className="relative">
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={formData.commission_percentage}
                    onChange={(e) =>
                      setFormData({ ...formData, commission_percentage: e.target.value })
                    }
                    placeholder="e.g., 2"
                    className="pr-8"
                    data-testid="input-commission-percentage"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">%</span>
                </div>
                <p className="text-xs text-gray-500">
                  Commission will be calculated on Net Revenue (excluding GST) for closed deals only.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsCreateModalOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="bg-[#7C9082] hover:bg-[#6B7F70]"
                data-testid="submit-user-btn"
              >
                {formLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Create Agent"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-playfair text-2xl">
              Edit Sales Agent
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleEditUser} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Full Name</Label>
              <Input
                value={editData.name}
                onChange={(e) =>
                  setEditData({ ...editData, name: e.target.value })
                }
                data-testid="edit-user-name"
              />
            </div>

            <div className="space-y-2">
              <Label>Commission Type</Label>
              <Select
                value={editData.commission_type}
                onValueChange={(value) =>
                  setEditData({ ...editData, commission_type: value, commission_percentage: "" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Percentage-based</SelectItem>
                  <SelectItem value="none">No Commission</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {editData.commission_type === "percentage" && (
              <div className="space-y-2">
                <Label>Commission Percentage</Label>
                <div className="relative">
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={editData.commission_percentage}
                    onChange={(e) =>
                      setEditData({ ...editData, commission_percentage: e.target.value })
                    }
                    placeholder="e.g., 2"
                    className="pr-8"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">%</span>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingUser(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="bg-[#7C9082] hover:bg-[#6B7F70]"
                data-testid="save-user-btn"
              >
                {formLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Save Changes"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteUserId}
        onOpenChange={() => setDeleteUserId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this user? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              className="bg-red-500 hover:bg-red-600"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default UserManagement;
